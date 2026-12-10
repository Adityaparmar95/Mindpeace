import {
  enforceCloudRateLimit, getCloudDatabase, getCloudSessionId, sendMethodNotAllowed,
} from '../../server/cloud-store.js';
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
    : 'Reze could not start this response. Please try again in a moment.';
  return res.status(status).json({ error: message });
}

function sendEvent(res, type, payload) {
  res.write('event: ' + type + '\n');
  res.write('data: ' + JSON.stringify(payload) + '\n\n');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return sendMethodNotAllowed(res, ['POST']);

  let input;
  try {
    input = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    if (!Array.isArray(input.messages) || input.messages.length === 0) {
      const error = new Error('A conversation message is required.');
      error.statusCode = 400;
      throw error;
    }

    const db = getCloudDatabase();
    const sessionId = getCloudSessionId(req, res);
    const allowed = await withTimeout(enforceCloudRateLimit(db, sessionId, 35), 5500);
    if (!allowed) {
      const error = new Error('Rate limit reached.');
      error.statusCode = 429;
      throw error;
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
  const onClose = () => {
    if (!res.writableEnded) {
      clientClosed = true;
      streamController.abort(new Error('The client closed the tutor stream.'));
    }
  };
  res.on('close', onClose);

  const streamController = new AbortController();
  const maxDuration = setTimeout(() => {
    streamController.abort(new Error('Reze stream duration limit reached.'));
    if (!res.writableEnded && !clientClosed) {
      sendEvent(res, 'error', { message: 'That answer is taking longer than expected. Please send your message again.' });
      res.end();
    }
  }, 22_000);

  try {
    const stream = streamRezeResponse({
      subject: input.subject,
      language: input.language,
      mode: input.mode,
      messages: input.messages,
      signal: streamController.signal,
    });
    for await (const event of stream) {
      if (clientClosed || res.writableEnded) break;
      if (event.type === 'token') sendEvent(res, 'token', { text: event.text });
      else if (event.type === 'status') sendEvent(res, 'status', { message: event.message });
      else if (event.type === 'done') sendEvent(res, 'done', { completed: true });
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
