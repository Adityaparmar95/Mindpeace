import {
  enforceCloudRateLimit, getCloudDatabase, getCloudSessionId, sendMethodNotAllowed,
} from '../../server/cloud-store.js';
import { answerGeneralTutorQuestion } from '../../server/tutor-service.js';

function withTimeout(promise, milliseconds) {
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      const error = new Error('Rate-limit service timeout.');
      error.statusCode = 504;
      reject(error);
    }, milliseconds);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timeoutId));
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return sendMethodNotAllowed(res, ['POST']);
  try {
    const input = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const db = getCloudDatabase();
    const sessionId = getCloudSessionId(req, res);
    const allowed = await withTimeout(enforceCloudRateLimit(db, sessionId, 35), 5500);
    if (!allowed) return res.status(429).json({ error: 'You have sent several messages in a short time. Please try again in a moment.' });
    const messages = Array.isArray(input.messages)
      ? input.messages.slice(-50)
      : (Array.isArray(input.history) ? input.history.slice(-50) : []);
    const result = await withTimeout(answerGeneralTutorQuestion({
      subject: input.subject,
      question: input.question || messages.filter(item => item?.role === 'user').at(-1)?.content,
      history: messages,
    }), 22_000);
    return res.status(200).json(result);
  } catch (error) {
    console.error('[mindbridge-api] Legacy tutor endpoint failed:', error?.message || error);
    const status = Number(error?.statusCode) || 500;
    return res.status(status).json({
      error: status === 429
        ? 'You have sent several messages in a short time. Please try again in a moment.'
        : 'Reze could not complete that answer. Please try again.',
    });
  }
}
