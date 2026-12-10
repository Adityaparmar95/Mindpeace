import { allQuestions as curriculumQuestions } from './curriculum.js';
import { cleanInput, matchesQuestionAnswer } from './cloud-store.js';

const questionBank = new Map(curriculumQuestions.map(question => [question.id, question]));
const GEMINI_API_KEY = () => process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = () => process.env.GEMINI_MODEL || 'gemini-3.8-flash';
const REVEAL_AFTER = () => Math.min(5, Math.max(3, Number(process.env.REVEAL_AFTER_ATTEMPTS || 3)));

async function geminiGenerate(systemPrompt, userPrompt, maxOutputTokens = 512, responseSchema) {
  const apiKey = GEMINI_API_KEY();
  if (!apiKey) return null;
  const model = GEMINI_MODEL();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  let lastError;
  // Retry once for transient overloads and slow responses within the Vercel route budget.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            maxOutputTokens: Math.max(512, maxOutputTokens),
            responseMimeType: 'application/json',
            responseSchema,
            thinkingConfig: { thinkingLevel: 'LOW' },
          },
        }),
        signal: AbortSignal.timeout(8_500),
      });
      if (!response.ok) {
        const detail = await response.text();
        const error = new Error(`Gemini request failed (${response.status}): ${detail.slice(0, 220)}`);
        if (response.status === 503 || response.status === 429) error.statusCode = response.status;
        throw error;
      }
      const payload = await response.json();
      const candidate = payload.candidates?.[0];
      if (!candidate) {
        const reason = payload.promptFeedback?.blockReason;
        throw new Error(reason ? `Gemini blocked the prompt (${reason}).` : 'Gemini returned no response candidate.');
      }
      const text = candidate.content?.parts?.map(part => part.text || '').join('').trim() || '';
      if (!text) throw new Error(`Gemini returned no text (finish reason: ${candidate.finishReason || 'unknown'}).`);
      try {
        return JSON.parse(text);
      } catch {
        const match = text.match(/\{[\s\S]*\}/);
        if (match) {
          try { return JSON.parse(match[0]); } catch {}
        }
        throw new Error('Gemini returned text that did not match the required JSON response.');
      }
    } catch (error) {
      lastError = error;
      const transient = error?.name === 'TimeoutError' || error?.name === 'AbortError'
        || error?.statusCode === 503 || error?.statusCode === 429
        || /no response candidate|returned no text/i.test(String(error?.message || ''));
      if (!transient || attempt === 1) throw error;
      console.warn(`[mindbridge] Gemini attempt ${attempt + 1} failed; retrying once:`, error?.message || error);
      await new Promise(resolve => setTimeout(resolve, 750));
    }
  }
  throw lastError || new Error('Gemini request failed after retry.');
}
export function getRevealAfter() { return REVEAL_AFTER(); }
export function isGeminiConfigured() { return Boolean(GEMINI_API_KEY()); }

export async function evaluateTutorAttempt({ db, sessionId, questionId, submission, subject, topic }) {
  const question = questionBank.get(cleanInput(questionId, 100));
  const answer = cleanInput(submission, 800);
  const revealAfter = REVEAL_AFTER();
  if (!question || !answer) {
    const error = new Error('A valid question and an answer are required.');
    error.statusCode = 400;
    throw error;
  }

  const { data: attempts, error: attemptError } = await db.rpc('mindbridge_increment_attempt', {
    p_session_id: sessionId,
    p_question_id: question.id,
  });
  if (attemptError) throw new Error(`Could not record the cloud attempt: ${attemptError.message}`);
  const attemptNumber = Math.max(1, Math.min(5, Number(attempts) || 1));

  const safeQuestion = {
    prompt: cleanInput(question.prompt, 900),
    options: Array.isArray(question.options) ? question.options.slice(0, 6).map(value => cleanInput(value, 180)) : [],
    hints: Array.isArray(question.hints) ? question.hints.slice(0, 3).map(value => cleanInput(value, 350)) : [],
  };

  let ai = null;
  if (GEMINI_API_KEY()) {
    try {
      const system = `You are Reze, a warm, concise Socratic tutor inside Mindbridge. Give one helpful next-step hint for the learner's latest attempt. Do not reveal the answer, the correct option, or a complete solution. Return ONLY JSON with keys feedback (one supportive sentence) and hint (one concise next-step nudge). Never claim the learner solved the problem. Never reveal chain-of-thought.`;
      const user = JSON.stringify({
        subject: cleanInput(subject, 80),
        topic: cleanInput(topic, 80),
        question: safeQuestion.prompt,
        options: safeQuestion.options,
        studentResponse: answer,
        attempt: attemptNumber,
        priorHint: safeQuestion.hints[Math.min(attemptNumber - 1, 2)] || '',
      });
      ai = await geminiGenerate(system, user, 512, {
        type: 'OBJECT',
        properties: {
          feedback: { type: 'STRING' },
          hint: { type: 'STRING' },
        },
        required: ['feedback', 'hint'],
      });
    } catch (error) {
      console.warn('[mindbridge] Gemini unavailable; using curriculum hint:', error.message);
    }
  }

  // The server-side curriculum remains authoritative for correctness.
  const isCorrect = matchesQuestionAnswer(answer, question);
  const revealSolution = !isCorrect && attemptNumber >= revealAfter;
  const defaultHint = safeQuestion.hints[Math.min(attemptNumber - 1, 2)] || 'Break the problem into smaller steps and check what you already know.';
  return {
    mode: ai ? 'gemini' : 'demo',
    isCorrect,
    revealSolution,
    feedback: isCorrect
      ? 'Yes — that is correct. You worked it out yourself. Nicely done!'
      : revealSolution
        ? 'You gave it a genuine try. Let’s look at the reasoning together.'
        : cleanInput(ai?.feedback, 300) || 'Not quite yet, and that is completely okay. Try the next clue.',
    hint: isCorrect || revealSolution ? '' : (cleanInput(ai?.hint, 260) || defaultHint),
    solution: revealSolution ? cleanInput(question.explanation, 1000) : '',
    attempts: attemptNumber,
    revealAfter,
  };
}

function getBuiltInTutorFallback(subject, question) {
  const prompt = cleanInput(question, 1400);
  const isHelloWorld = /hello\s*world/i.test(prompt);
  if (!isHelloWorld) return null;
  if (/\bjava\b/i.test(prompt) || /\bjava\b/i.test(subject || '')) {
    return {
      mode: 'fallback',
      guidance: [
        '## Java — Hello World',
        '',
        'Here is a complete Java program you can run:',
        '',
        '```java',
        'public class Main {',
        '    public static void main(String[] args) {',
        '        System.out.println("Hello World");',
        '    }',
        '}',
        '```',
        '',
        '**How it works**',
        '- `public class Main` declares a class named `Main`.',
        '- `public static void main(String[] args)` is where the Java program starts.',
        '- `System.out.println("Hello World");` prints the text and moves to a new line.',
        '',
        '**Run it**',
        'Save the file as `Main.java`, then run `javac Main.java` followed by `java Main` in your terminal.',
        '',
        '*Gemini is temporarily unavailable, so this is Reze’s built-in example answer.*'
      ].join('\n'),
    };
  }
  if (/\bpython\b/i.test(prompt) || /\bpython\b/i.test(subject || '')) {
    return { mode: 'fallback', guidance: '## Python — Hello World\n\n```python\nprint("Hello World")\n```\n\nRun it with `python filename.py`.\n\n*Gemini is temporarily unavailable, so this is a built-in example answer.*' };
  }
  if (/javascript|\bjs\b/i.test(prompt) || /javascript/i.test(subject || '')) {
    return { mode: 'fallback', guidance: '## JavaScript — Hello World\n\n```javascript\nconsole.log("Hello World");\n```\n\nRun it with Node.js using `node filename.js`.\n\n*Gemini is temporarily unavailable, so this is a built-in example answer.*' };
  }
  return null;
}

export async function answerGeneralTutorQuestion({ subject, question, history = [] }) {
  const cleanQuestion = cleanInput(question, 1400);
  if (!cleanQuestion) {
    const error = new Error('Please enter a question.');
    error.statusCode = 400;
    throw error;
  }
  const recentHistory = Array.isArray(history)
    ? history.slice(-8).map(message => {
        const role = message?.role === 'assistant' ? 'Reze' : 'Student';
        const content = cleanInput(message?.content, 3000);
        return content ? role + ': ' + content : '';
      }).filter(Boolean).join('\n')
    : '';
  const conversationPrompt = recentHistory
    ? 'Recent conversation:\n' + recentHistory + '\n\nLatest student message:\n' + cleanQuestion
    : 'Student question:\n' + cleanQuestion;
  if (GEMINI_API_KEY()) {
    try {
      const system = [
        'You are Reze, a friendly and capable AI study assistant inside Mindbridge.',
        'Maintain a natural multi-turn conversation and use previous messages to understand follow-up questions, references such as that code, and requests to clarify or modify an earlier answer.',
        'Answer the learner\'s actual question directly and completely; do not withhold the answer or give only a hint.',
        'For programming requests, provide a complete, runnable solution in a fenced Markdown code block with the correct language label, then explain important lines and how to run it.',
        'For Java, include the class and main method and any required filename note.',
        'For debugging, identify the likely cause, show corrected code when enough context is available, and clearly state assumptions when code is missing.',
        'For maths and science, show the answer with clear step-by-step working and units where relevant.',
        'Use concise headings and readable formatting. Keep the tone encouraging and age-appropriate.',
        'You may ask one natural follow-up question when it helps continue the learning conversation, but never make the answer conditional on the learner guessing.',
        'Return JSON with a single key called guidance containing the full answer in Markdown.'
      ].join(' ');
      const output = await geminiGenerate(system, 'Subject: ' + (cleanInput(subject, 80) || 'General') + '\n' + conversationPrompt, 512, {
        type: 'OBJECT',
        properties: { guidance: { type: 'STRING' } },
        required: ['guidance'],
      });
      return { mode: 'gemini', guidance: cleanInput(output?.guidance, 4000) || 'Could you send that question once more? I could not prepare a complete response.' };
    } catch (error) {
      console.error('[mindbridge] Gemini tutor request failed:', error?.message || error);
      const fallback = getBuiltInTutorFallback(subject, cleanQuestion);
      if (fallback) return fallback;
      const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
      const issue = new Error(timedOut ? 'Gemini did not respond after two attempts. Please try again in a moment.' : String(error?.message || 'Gemini request failed.').slice(0, 260));
      issue.statusCode = timedOut ? 504 : (error?.statusCode || 502);
      throw issue;
    }
  }
  const fallback = getBuiltInTutorFallback(subject, cleanQuestion);
  if (fallback) return fallback;
  return {
    mode: 'demo',
    guidance: 'The Gemini connection is not configured, so I cannot give you a reliable question-specific answer right now. Please check the AI connection and try again.',
  };
}
