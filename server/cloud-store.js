import { createClient } from '@supabase/supabase-js';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

let cachedClient;

export function getCloudDatabase() {
  if (cachedClient) return cachedClient;
  const url = process.env.SUPABASE_URL;
  // Supabase's newer secret key is preferred; the legacy service_role key is
  // accepted for existing projects. Neither variable is exposed to Vite.
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    const error = new Error('Cloud database is not configured. Add SUPABASE_URL and SUPABASE_SECRET_KEY in Vercel.');
    error.statusCode = 503;
    throw error;
  }
  cachedClient = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return cachedClient;
}

function sessionSignature(sessionId) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    const error = new Error('SESSION_SECRET must be configured as a random value of at least 32 characters.');
    error.statusCode = 503;
    throw error;
  }
  return createHmac('sha256', secret).update(sessionId).digest('hex');
}

export function getCloudSessionId(req, res) {
  const cookieHeader = req.headers.cookie || '';
  const rawCookie = cookieHeader.split(';').map(part => part.trim()).find(part => part.startsWith('mb_session='));
  const token = rawCookie ? decodeURIComponent(rawCookie.slice('mb_session='.length)) : '';
  const separator = token.lastIndexOf('.');
  if (separator > 0) {
    const sessionId = token.slice(0, separator);
    const suppliedSignature = token.slice(separator + 1);
    try {
      const expected = Buffer.from(sessionSignature(sessionId), 'hex');
      const supplied = Buffer.from(suppliedSignature, 'hex');
      if (supplied.length === expected.length && timingSafeEqual(supplied, expected)) return sessionId;
    } catch {
      // An invalid or stale cookie is replaced with a fresh signed session.
    }
  }

  const sessionId = randomUUID();
  const signedToken = `${sessionId}.${sessionSignature(sessionId)}`;
  const forwardedProtocol = String(req.headers['x-forwarded-proto'] || '');
  const secure = process.env.VERCEL === '1' || forwardedProtocol.includes('https') || process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `mb_session=${encodeURIComponent(signedToken)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000${secure}`);
  return sessionId;
}

export async function ensureCloudSession(db, sessionId) {
  const { error } = await db.from('mindbridge_sessions').upsert(
    { session_id: sessionId },
    { onConflict: 'session_id', ignoreDuplicates: true },
  );
  if (error) { const issue = new Error(`Could not initialise the cloud session. Check that supabase/schema.sql has been run: ${error.message}`); issue.statusCode = 503; throw issue; }
}

export async function enforceCloudRateLimit(db, sessionId, limit = 35) {
  const { data, error } = await db.rpc('mindbridge_allow_request', {
    p_session_id: sessionId,
    p_limit: limit,
  });
  if (error) { const issue = new Error(`Cloud rate-limit function is unavailable. Run the latest supabase/schema.sql: ${error.message}`); issue.statusCode = 503; throw issue; }
  return data === true;
}

export function cleanInput(value, limit = 1200) {
  return String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, limit);
}

export function normaliseAnswer(value) {
  return cleanInput(value, 500).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function matchesQuestionAnswer(submission, question) {
  const submitted = normaliseAnswer(submission);
  if (!submitted) return false;
  const accepted = Array.isArray(question.acceptedAnswers) ? question.acceptedAnswers : [];
  return accepted.some(answer => {
    const candidate = normaliseAnswer(answer);
    return submitted === candidate || submitted === `i choose ${candidate}` || submitted === `option ${candidate}` || submitted === `answer ${candidate}`;
  });
}

export async function consumeQuestionAttempt(db, sessionId, questionId) {
  const { data, error } = await db.rpc('mindbridge_increment_attempt', {
    p_session_id: sessionId,
    p_question_id: questionId,
  });
  if (error) { const issue = new Error(`Could not record the cloud attempt. Check the Supabase schema and functions: ${error.message}`); issue.statusCode = 503; throw issue; }
  return Math.max(1, Math.min(5, Number(data) || 1));
}

export function sendMethodNotAllowed(res, allowed) {
  res.setHeader('Allow', allowed.join(', '));
  return res.status(405).json({ error: `Method not allowed. Use ${allowed.join(' or ')}.` });
}

export function sendApiError(res, error) {
  console.error('[mindbridge-api]', error?.message || error);
  const status = Number(error?.statusCode) || 500;
  // Never expose provider response bodies, SQL diagnostics, tokens, or infrastructure details.
  const safeClientMessage = status === 400 || status === 401 || status === 403 || status === 404 || status === 409 || status === 413 || status === 422
    ? String(error?.message || 'The request could not be processed.').slice(0, 240)
    : status === 429
      ? 'You are sending requests too quickly. Please wait a moment and try again.'
      : status === 503 || status === 502 || status === 504
        ? 'Mindbridge is temporarily unable to complete that request. Please try again shortly.'
        : 'Something went wrong. Please try again.';
  return res.status(status).json({ error: safeClientMessage });
}
