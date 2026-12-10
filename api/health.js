import { getCloudDatabase, getCloudSessionId, sendApiError, sendMethodNotAllowed } from '../server/cloud-store.js';
import { getRevealAfter, isGeminiConfigured } from '../server/tutor-service.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return sendMethodNotAllowed(res, ['GET']);
  try {
    getCloudSessionId(req, res);
    const db = getCloudDatabase();
    const { error } = await db.from('mindbridge_sessions').select('session_id', { head: true, count: 'exact' }).limit(1);
    if (error) { const issue = new Error(`Cloud database schema is not ready. Run supabase/schema.sql in the Supabase SQL Editor: ${error.message}`); issue.statusCode = 503; throw issue; }
    return res.status(200).json({
      ok: true,
      service: 'mindbridge-cloud-api',
      cloudDatabaseConfigured: true,
      aiConfigured: isGeminiConfigured(),
      model: isGeminiConfigured() ? (process.env.GEMINI_MODEL || 'gemini-3.8-flash') : null,
      revealAfter: getRevealAfter(),
    });
  } catch (error) {
    return sendApiError(res, error);
  }
}
