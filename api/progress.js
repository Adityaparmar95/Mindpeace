import {
  cleanInput, ensureCloudSession, enforceCloudRateLimit, getCloudDatabase,
  getCloudSessionId, sendApiError, sendMethodNotAllowed,
} from '../server/cloud-store.js';
import { getAccountUser } from '../server/account-auth.js';
import { allQuestions } from '../server/curriculum.js';

const clamp = (value, max) => Math.max(0, Math.min(max, Number(value) || 0));

function sanitiseProgress(input) {
  return {
    solvedIds: input.solvedIds.slice(0, 500).map(value => cleanInput(value, 100)),
    revealedIds: input.revealedIds.slice(0, 500).map(value => cleanInput(value, 100)),
    attempts: clamp(input.attempts, 100_000),
    wrongAttempts: clamp(input.wrongAttempts, 100_000),
    hintsUsed: clamp(input.hintsUsed, 100_000),
    xp: clamp(input.xp, 1_000_000),
    streak: clamp(input.streak, 3650),
    lastStudyDate: /^\d{4}-\d{2}-\d{2}$/.test(String(input.lastStudyDate || '')) ? String(input.lastStudyDate) : null,
    recent: Array.isArray(input.recent) ? input.recent.slice(0, 12).map(item => ({
      id: cleanInput(item?.id, 100),
      title: cleanInput(item?.title, 140),
      topic: cleanInput(item?.topic, 80),
      status: item?.status === 'revealed' ? 'revealed' : 'solved',
      when: cleanInput(item?.when, 40),
    })) : [],
  };
}

export default async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return sendMethodNotAllowed(res, ['GET', 'POST']);
  try {
    const db = getCloudDatabase();
    const sessionId = getCloudSessionId(req, res);
    const account = await getAccountUser(req, { required: false });
    if (req.method === 'GET') {
      if (account) {
        const { data: saved, error: savedError } = await db.from('mindbridge_user_progress').select('progress, updated_at').eq('user_id', account.id).maybeSingle();
        if (savedError) { const issue = new Error('Could not load your account progress. Run the account platform migration and retry.'); issue.statusCode = 503; throw issue; }
        if (saved?.progress) return res.status(200).json({ progress: saved.progress, updatedAt: saved.updated_at, storage: 'account-cloud' });
        const { data: guest } = await db.from('mindbridge_sessions').select('progress, updated_at').eq('session_id', sessionId).maybeSingle();
        if (guest?.progress) {
          const { error: importError } = await db.from('mindbridge_user_progress').upsert({ user_id: account.id, progress: guest.progress, updated_at: guest.updated_at || new Date().toISOString() });
          if (importError) { const issue = new Error('Your guest progress could not be imported. Please retry.'); issue.statusCode = 503; throw issue; }
          return res.status(200).json({ progress: guest.progress, updatedAt: guest.updated_at || null, storage: 'account-cloud', importedGuestProgress: true });
        }
        return res.status(200).json({ progress: null, updatedAt: null, storage: 'account-cloud' });
      }
      const { data, error } = await db.from('mindbridge_sessions')
        .select('progress, updated_at')
        .eq('session_id', sessionId)
        .maybeSingle();
      if (error) { const issue = new Error(`Cloud progress lookup failed: ${error.message}`); issue.statusCode = 503; throw issue; }
      return res.status(200).json({ progress: data?.progress || null, updatedAt: data?.updated_at || null, storage: 'supabase-cloud' });
    }

    const input = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    if (!input || !Array.isArray(input.solvedIds) || !Array.isArray(input.revealedIds)) {
      return res.status(400).json({ error: 'Progress payload is not valid.' });
    }
    if (!await enforceCloudRateLimit(db, sessionId, 60)) {
      return res.status(429).json({ error: 'Too many save requests. Please pause briefly and try again.' });
    }
    await ensureCloudSession(db, sessionId);
    const updatedAt = new Date().toISOString();
    const cleanProgress = sanitiseProgress(input);
    if (account) {
      const { data: currentRow, error: currentError } = await db.from('mindbridge_user_progress')
        .select('progress').eq('user_id', account.id).maybeSingle();
      if (currentError) { const issue = new Error('Account progress could not be checked before saving.'); issue.statusCode = 503; throw issue; }
      const current = currentRow?.progress || {};
      const knownQuestionIds = new Set(allQuestions.map(question => question.id));
      const solvedIds = [...new Set(cleanProgress.solvedIds)].filter(id => knownQuestionIds.has(id));
      const previouslySolved = new Set(Array.isArray(current.solvedIds) ? current.solvedIds : []);
      const newlySolvedCount = solvedIds.filter(id => !previouslySolved.has(id)).length;
      const accountProgress = {
        ...cleanProgress,
        solvedIds,
        xp: Math.min(1000000, Math.max(0, Number(current.xp) || 0) + newlySolvedCount * 20),
      };
      const { error } = await db.from('mindbridge_user_progress').upsert({ user_id: account.id, progress: accountProgress, updated_at: updatedAt });
      if (error) { const issue = new Error('Account progress save failed. Run the account platform migration and retry.'); issue.statusCode = 503; throw issue; }
      return res.status(200).json({ saved: true, updatedAt, storage: 'account-cloud' });
    }
    const { error } = await db.from('mindbridge_sessions').update({
      progress: cleanProgress,
      updated_at: updatedAt,
    }).eq('session_id', sessionId);
    if (error) { const issue = new Error(`Cloud progress save failed: ${error.message}`); issue.statusCode = 503; throw issue; }
    return res.status(200).json({ saved: true, updatedAt, storage: 'supabase-cloud' });
  } catch (error) {
    return sendApiError(res, error);
  }
}
