import { getCloudDatabase, getCloudSessionId, sendApiError, sendMethodNotAllowed } from '../server/cloud-store.js';
import { getRezeProviderStatus, hasAnyAIProvider } from '../server/reze-engine.js';
import { getRevealAfter } from '../server/tutor-service.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return sendMethodNotAllowed(res, ['GET']);
  try {
    getCloudSessionId(req, res);
    const db = getCloudDatabase();
    const { error } = await db.from('mindbridge_sessions').select('session_id', { head: true, count: 'exact' }).limit(1);
    if (error) {
      const issue = new Error('Cloud database schema is not ready. Run supabase/schema.sql in the Supabase SQL Editor.');
      issue.statusCode = 503;
      throw issue;
    }
    const providers = getRezeProviderStatus();
    return res.status(200).json({
      ok: true,
      service: 'mindbridge-cloud-api',
      cloudDatabaseConfigured: true,
      aiConfigured: hasAnyAIProvider(),
      providers,
      model: providers.primaryModel,
      revealAfter: getRevealAfter(),
    });
  } catch (error) {
    console.error('[mindbridge-api] Health check failed:', error?.message || error);
    return res.status(Number(error?.statusCode) || 500).json({
      ok: false,
      service: 'mindbridge-cloud-api',
      error: 'Mindbridge services are not ready yet. Please check the server configuration.',
    });
  }
}
