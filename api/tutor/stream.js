import {
  cleanInput, enforceCloudRateLimit, getCloudDatabase, getCloudSessionId, sendMethodNotAllowed,
} from '../../server/cloud-store.js';
import { getAccountUser } from '../../server/account-auth.js';
import { streamRezeResponse } from '../../server/reze-engine.js';

function withTimeout(promise, milliseconds) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => {
        const error = new Error('Rate-limit service timeout.');
        error.statusCode = 504;
        reject(error);
      }, milliseconds);
    }),
  ]).finally(() => clearTimeout(timer));
}

function safeStartError(res, error) {
  console.error('[mindbridge-api] Reze stream could not start:', error?.message || error);
  const status = Number(error?.statusCode) || 500;
  const message = status === 429
    ? 'You have sent several messages in a short time. Take a moment and try again.'
    : status === 401
      ? 'Sign in again to continue this saved conversation.'
      : 'Reze could not start this response. Please try again in a moment.';
  return res.status(status).json({ error: message });
}

function sendEvent(res, type, payload) {
  res.write('event: ' + type + '\\n');
  res.write('data: ' + JSON.stringify(payload) + '\\n\\n');
}

function safeMessages(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(-48).map(item => ({
    role: item?.role === 'assistant' || item?.role === 'model' ? 'assistant' : 'user',
    content: String(item?.content || item?.text || '').replace(/[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F]/g, '').trim().slice(0, 5000),
  })).filter(item => item.content);
}

async function readLatestChat(req, res) {
  const user = await getAccountUser(req, { required: false });
  if (!user) return res.status(200).json({ session: null });
  const db = getCloudDatabase();
  const id = String(req.query?.id || '').slice(0, 80);
  let query = db.from('mindbridge_chat_sessions')
    .select('id,title,messages,updated_at')
    .eq('user_id', user.id);
  if (id) query = query.eq('id', id);
  else query = query.order('updated_at', { ascending: false }).limit(1);
  const { data, error } = await query.maybeSingle();
  if (error) {
    console.error('[mindbridge-chat] Could not load saved conversation:', error.message);
    return res.status(503).json({ error: 'Saved Reze conversations are temporarily unavailable.' });
  }
  return res.status(200).json({ session: data || null });
}

export default async function handler(req, res) {
  if (req.method === 'GET') return readLatestChat(req, res);
  if (req.method !== 'POST') return sendMethodNotAllowed(res, ['GET', 'POST']);

  let input;
  let account = null;
  let db;
  let chatId = '';
  let conversation = [];
  try {
    input = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    conversation = safeMessages(input.messages);
    if (!conversation.length || conversation[conversation.length - 1].role !== 'user') {
      const error = new Error('A conversation message is required.');
      error.statusCode = 400;
      throw error;
    }
    if (conversation.reduce((sum, item) => sum + item.content.length, 0) > 36000) {
      const error = new Error('This conversation is too long. Start a new chat to continue.');
      error.statusCode = 413;
      throw error;
    }

    const origin = String(req.headers.origin || '');
    if (origin) {
      let originHost = '';
      try { originHost = new URL(origin).host.toLowerCase(); } catch {}
      const requestHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
      if (!originHost || originHost !== requestHost) {
        const error = new Error('Cross-site tutor requests are not allowed.');
        error.statusCode = 403;
        throw error;
      }
    } else if (String(req.headers['sec-fetch-site'] || '').toLowerCase() === 'cross-site') {
      const error = new Error('Cross-site tutor requests are not allowed.');
      error.statusCode = 403;
      throw error;
    }

    db = getCloudDatabase();
    const sessionId = getCloudSessionId(req, res);
    account = await getAccountUser(req, { required: false });
    const rateKey = account ? 'reze:' + account.id : sessionId;
    const allowed = await withTimeout(enforceCloudRateLimit(db, rateKey, 35), 5500);
    if (!allowed) {
      const error = new Error('Rate limit reached.');
      error.statusCode = 429;
      throw error;
    }

    if (account) {
      const requestedId = String(input.chatSessionId || '').slice(0, 80);
      if (requestedId) {
        const { data: existing, error } = await db.from('mindbridge_chat_sessions')
          .select('id').eq('id', requestedId).eq('user_id', account.id).maybeSingle();
        if (error) throw Object.assign(new Error('Could not open this saved conversation.'), { statusCode: 503 });
        if (!existing) throw Object.assign(new Error('Saved conversation not found.'), { statusCode: 404 });
        chatId = existing.id;
      } else {
        const firstPrompt = conversation.find(item => item.role === 'user')?.content || 'Reze conversation';
        const title = firstPrompt.replace(/\\s+/g, ' ').slice(0, 72) || 'Reze conversation';
        const { data: created, error } = await db.from('mindbridge_chat_sessions')
          .insert({ user_id: account.id, title, messages: conversation })
          .select('id').single();
        if (error) throw Object.assign(new Error('Could not create a saved Reze conversation.'), { statusCode: 503 });
        chatId = created.id;
      }
    }
  } catch (error) {
    return safeStartError(res, error);
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let clientClosed = false;
  const streamController = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) {
      clientClosed = true;
      streamController.abort(new Error('The client closed the tutor stream.'));
    }
  };
  res.on('close', onClose);
  const maxDuration = setTimeout(() => {
    streamController.abort(new Error('Reze stream duration limit reached.'));
    if (!res.writableEnded && !clientClosed) {
      sendEvent(res, 'error', { message: 'That answer is taking longer than expected. Please send your message again.' });
      res.end();
    }
  }, 22_000);

  let assistantText = '';
  try {
    if (chatId) sendEvent(res, 'session', { id: chatId });
    const stream = streamRezeResponse({
      subject: input.subject,
      language: input.language,
      mode: input.mode,
      messages: conversation,
      signal: streamController.signal,
    });
    for await (const event of stream) {
      if (clientClosed || res.writableEnded) break;
      if (event.type === 'token') {
        assistantText += event.text;
        sendEvent(res, 'token', { text: event.text });
      } else if (event.type === 'status') sendEvent(res, 'status', { message: event.message });
      else if (event.type === 'done') sendEvent(res, 'done', { completed: true });
    }
    if (account && chatId && assistantText) {
      const storedMessages = [...conversation, { role: 'assistant', content: assistantText }].slice(-50);
      const { error } = await db.from('mindbridge_chat_sessions').update({
        messages: storedMessages,
        updated_at: new Date().toISOString(),
      }).eq('id', chatId).eq('user_id', account.id);
      if (error) console.error('[mindbridge-chat] Could not persist completed conversation:', error.message);
    }

    const scoreMatch = assistantText.match(/\\b(?:score|grade)\\b[\\s\\S]{0,80}\\b(\\d{1,3})\\s*\\/\\s*100\\b/i);
    const challengeId = cleanInput(input.bugHuntId, 100);
    if (account && input.mode === 'bug-hunt' && challengeId
      && conversation.filter(item => item.role === 'user').length >= 2 && scoreMatch) {
      const { data: awarded, error: awardError } = await db.rpc('mindbridge_award_bug_hunt_xp', {
        p_user_id: account.id,
        p_challenge_id: challengeId,
        p_score: Math.min(100, Number(scoreMatch[1])),
      });
      if (awardError) console.error('[mindbridge-bug-hunt] XP award failed:', awardError.message);
      else if (awarded === true && !clientClosed && !res.writableEnded) sendEvent(res, 'xp-awarded', { amount: 50 });
    }
    if (!clientClosed && !res.writableEnded) res.end();
  } catch (error) {
    console.error('[mindbridge-api] Reze stream failed:', error?.message || error);
    if (!clientClosed && !res.writableEnded) {
      sendEvent(res, 'error', { message: 'I couldn’t complete that answer. Please try sending it again.' });
      res.end();
    }
  } finally {
    clearTimeout(maxDuration);
    streamController.abort();
    res.off('close', onClose);
  }
}
