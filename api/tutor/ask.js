import {
  enforceCloudRateLimit, getCloudDatabase, getCloudSessionId,
  sendApiError, sendMethodNotAllowed,
} from '../../server/cloud-store.js';
import { answerGeneralTutorQuestion } from '../../server/tutor-service.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return sendMethodNotAllowed(res, ['POST']);
  try {
    const db = getCloudDatabase();
    const sessionId = getCloudSessionId(req, res);
    if (!await enforceCloudRateLimit(db, sessionId, 35)) {
      return res.status(429).json({ error: 'Too many tutor requests. Take a short pause and try again.' });
    }
    const input = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const result = await answerGeneralTutorQuestion({ subject: input.subject, question: input.question });
    return res.status(200).json(result);
  } catch (error) {
    return sendApiError(res, error);
  }
}
