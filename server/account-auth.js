import { createHash, createHmac, randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { getCloudDatabase, cleanInput } from './cloud-store.js';

const scrypt = promisify(scryptCallback);
const COOKIE = 'mb_auth';
const SESSION_DAYS = 30;

export function accountError(message, statusCode = 400) {
  const error = new Error(message); error.statusCode = statusCode; return error;
}
function sessionSecret() {
  const secret = String(process.env.SESSION_SECRET || '');
  if (secret.length < 32) throw accountError('Secure account sessions are not configured. Please contact the site owner.', 503);
  return secret;
}
function cookieValue(req, name) {
  const part = String(req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith(name + '='));
  if (!part) return '';
  try { return decodeURIComponent(part.slice(name.length + 1)); } catch { return ''; }
}
function setCookie(res, value, maxAge) {
  const secure = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1' ? '; Secure' : '';
  res.setHeader('Set-Cookie', COOKIE + '=' + encodeURIComponent(value) + '; HttpOnly; SameSite=Lax; Path=/; Max-Age=' + maxAge + secure);
}
function clearCookie(res) { setCookie(res, '', 0); }
function hashToken(value) { return createHash('sha256').update(value).digest('hex'); }
function signSessionJwt(userId, expiresAtSeconds) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({
    sub: userId,
    jti: randomUUID(),
    iat: Math.floor(Date.now() / 1000),
    exp: expiresAtSeconds,
    iss: 'mindbridge',
    aud: 'mindbridge-web',
  })).toString('base64url');
  const unsigned = header + '.' + payload;
  const signature = createHmac('sha256', sessionSecret()).update(unsigned).digest('base64url');
  return unsigned + '.' + signature;
}
function verifySessionJwt(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  try {
    const expected = createHmac('sha256', sessionSecret()).update(parts[0] + '.' + parts[1]).digest();
    const supplied = Buffer.from(parts[2], 'base64url');
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (header.alg !== 'HS256' || header.typ !== 'JWT') return null;
    if (payload.iss !== 'mindbridge' || payload.aud !== 'mindbridge-web') return null;
    if (!payload.sub || !payload.jti || !Number.isFinite(payload.exp) || payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch { return null; }
}
function safeUser(row) {
  return { id: row.id, username: row.username, displayName: row.display_name, gmail: row.gmail_email || null, gmailVerified: Boolean(row.gmail_verified), createdAt: row.created_at };
}
async function hashPassword(password) {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return 'scrypt$' + salt.toString('hex') + '$' + Buffer.from(derived).toString('hex');
}
async function verifyPassword(password, stored) {
  const [scheme, saltHex, hashHex] = String(stored || '').split('$');
  if (scheme !== 'scrypt' || !/^[a-f0-9]{32}$/i.test(saltHex || '') || !/^[a-f0-9]{128}$/i.test(hashHex || '')) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = Buffer.from(await scrypt(password, Buffer.from(saltHex, 'hex'), expected.length, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export async function createAccountSession(db, userId, req, res) {
  const expiresAtSeconds = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
  const token = signSessionJwt(userId, expiresAtSeconds);
  const expires = new Date(expiresAtSeconds * 1000).toISOString();
  const { error } = await db.from('mindbridge_auth_sessions').insert({ user_id: userId, token_hash: hashToken(token), expires_at: expires });
  if (error) throw accountError('Could not create your secure session. Please try again.', 503);
  setCookie(res, token, SESSION_DAYS * 86400);
}
function assertSameOriginForMutation(req) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(String(req.method || '').toUpperCase())) return;
  const origin = String(req.headers.origin || '');
  if (origin) {
    let originHost = '';
    try { originHost = new URL(origin).host.toLowerCase(); } catch {}
    const requestHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
    if (!originHost || !requestHost || originHost !== requestHost) {
      throw accountError('Cross-site account requests are not allowed.', 403);
    }
  } else if (String(req.headers['sec-fetch-site'] || '').toLowerCase() === 'cross-site') {
    throw accountError('Cross-site account requests are not allowed.', 403);
  }
}
export async function getAccountUser(req, { required = true } = {}) {\n  assertSameOriginForMutation(req);
  const token = cookieValue(req, COOKIE);
  const claims = verifySessionJwt(token);
  if (!claims) { if (required) throw accountError('Please log in to continue.', 401); return null; }
  const db = getCloudDatabase();
  const { data: session, error } = await db.from('mindbridge_auth_sessions')
    .select('user_id, expires_at').eq('token_hash', hashToken(token)).eq('user_id', claims.sub)
    .gt('expires_at', new Date().toISOString()).maybeSingle();
  if (error) throw accountError('Account session could not be checked. Please retry.', 503);
  if (!session) { if (required) throw accountError('Your session expired. Please log in again.', 401); return null; }
  const { data: user, error: userError } = await db.from('mindbridge_users')
    .select('id, username, display_name, gmail_email, gmail_verified, created_at')
    .eq('id', session.user_id).maybeSingle();
  if (userError) throw accountError('Account could not be loaded. Please retry.', 503);
  if (!user) { if (required) throw accountError('Account not found. Please log in again.', 401); return null; }
  return safeUser(user);
}
export async function signup(req, res, input) {
  const username = cleanInput(input.username, 24).toLowerCase();
  const displayName = cleanInput(input.displayName, 60);
  const password = String(input.password || '');
  if (!/^[a-z0-9_]{3,24}$/.test(username)) throw accountError('Username must be 3–24 characters and use only letters, numbers, or underscores.');
  if (displayName.length < 2) throw accountError('Please enter a display name with at least 2 characters.');
  if (password.length < 10 || password.length > 128) throw accountError('Password must be between 10 and 128 characters.');
  const db = getCloudDatabase();
  const passwordHash = await hashPassword(password);
  const { data: user, error } = await db.from('mindbridge_users').insert({
    username, display_name: displayName, password_hash: passwordHash,
  }).select('id').single();
  if (error) {
    if (error.code === '23505') throw accountError('That username is already taken. Try another one.', 409);
    throw accountError('Account creation is temporarily unavailable. Please try again.', 503);
  }
  await createAccountSession(db, user.id, req, res);
  const { data: profile, error: profileError } = await db.from('mindbridge_users')
    .select('id, username, display_name, gmail_email, gmail_verified, created_at')
    .eq('id', user.id).single();
  if (profileError || !profile) throw accountError('Your account was created, but the profile could not be loaded. Please sign in.', 503);
  return safeUser(profile);
}
export async function login(req, res, input) {
  const username = cleanInput(input.username, 24).toLowerCase();
  const password = String(input.password || '');
  if (!username || !password || password.length > 128) throw accountError('Enter your username and password.');
  const db = getCloudDatabase();
  const { data: user, error } = await db.from('mindbridge_users')
    .select('id, password_hash').eq('username', username).maybeSingle();
  if (error) throw accountError('Login is temporarily unavailable. Please try again.', 503);
  if (!user) {
    await hashPassword(password);
    throw accountError('Username or password is incorrect.', 401);
  }
  if (!(await verifyPassword(password, user.password_hash))) throw accountError('Username or password is incorrect.', 401);
  await createAccountSession(db, user.id, req, res);
  const { data: profile, error: profileError } = await db.from('mindbridge_users').select('id, username, display_name, gmail_email, gmail_verified, created_at').eq('id', user.id).single();
  if (profileError || !profile) throw accountError('Your account could not be loaded. Please try again.', 503);
  return safeUser(profile);
}
export async function logout(req, res) {
  const token = cookieValue(req, COOKIE);
  if (token) {
    const { error } = await getCloudDatabase().from('mindbridge_auth_sessions').delete().eq('token_hash', hashToken(token));
    if (error) throw accountError('Could not end the session. Please retry.', 503);
  }
  clearCookie(res);
}
export function readJson(req) {
  try { return typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {}); }
  catch { throw accountError('Request body must contain valid JSON.', 400); }
}
export function methodNotAllowed(res, methods) { res.setHeader('Allow', methods.join(', ')); return res.status(405).json({ error: 'Method not allowed.' }); }
export function accountFailure(res, error) {
  console.error('[mindbridge-account]', error?.message || error);
  return res.status(Number(error?.statusCode) || 500).json({ error: error?.statusCode ? error.message : 'Something went wrong. Please try again.' });
}
export { getCloudDatabase };
