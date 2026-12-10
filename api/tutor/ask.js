import {
  enforceCloudRateLimit, getCloudDatabase, getCloudSessionId,
  sendApiError, sendMethodNotAllowed,
} from '../../server/cloud-store.js';
import { answerGeneralTutorQuestion } from '../../server/tutor-service.js';

function withTimeout(promise, milliseconds) {
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      const error = new Error('Tutor request exceeded the server time limit. Please try again.');
      error.statusCode = 504;
      reject(error);
    }, milliseconds);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timeoutId));
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return sendMethodNotAllowed(res, ['POST']);
  try {
    const db = getCloudDatabase();
    const sessionId = getCloudSessionId(req, res);
    if (!await withTimeout(enforceCloudRateLimit(db, sessionId, 35), 8_000)) {
      return res.status(429).json({ error: 'Too many tutor requests. Take a short pause and try again.' });
    }
    const input = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const result = await withTimeout(answerGeneralTutorQuestion({ subject: input.subject, question: input.question, history: Array.isArray(input.history) ? input.history.slice(-8) : [] }), 22_000);
    return res.status(200).json(result);
  } catch (error) {
    return sendApiError(res, error);
  }
}
