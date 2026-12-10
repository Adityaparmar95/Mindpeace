import { createHash, createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import {
  signup, login, logout, getAccountUser, readJson,
  methodNotAllowed, accountFailure, getCloudDatabase,
} from '../../server/account-auth.js';
import { enforceCloudRateLimit, cleanInput } from '../../server/cloud-store.js';

function assertSameOrigin(req) {
  const origin = String(req.headers.origin || '');
  if (!origin) {
    if (String(req.headers['sec-fetch-site'] || '').toLowerCase() === 'cross-site') {
      const error = new Error('Cross-site account requests are not allowed.');
      error.statusCode = 403;
      throw error;
    }
    return;
  }
  let originHost = '';
  try { originHost = new URL(origin).host.toLowerCase(); } catch {}
  const requestHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
  if (!originHost || !requestHost || originHost !== requestHost) {
    const error = new Error('This account request did not come from the Mindbridge website.');
    error.statusCode = 403;
    throw error;
  }
}

function authRateKey(req) {
  const secret = String(process.env.SESSION_SECRET || '');
  if (secret.length < 32) {
    const error = new Error('Secure account sessions are not configured.');
    error.statusCode = 503;
    throw error;
  }
  const forwarded = String(req.headers['x-forwarded-for'] || req.headers['x-vercel-forwarded-for'] || 'unknown').split(',')[0].trim();
  return 'auth:' + createHmac('sha256', secret).update(forwarded || 'unknown').digest('hex');
}

async function protectMutation(req) {
  assertSameOrigin(req);
  const allowed = await enforceCloudRateLimit(getCloudDatabase(), authRateKey(req), 12);
  if (!allowed) {
    const error = new Error('Too many account attempts. Please wait a minute and try again.');
    error.statusCode = 429;
    throw error;
  }
}


async function startGmailVerification(req) {
  const user = await getAccountUser(req);
  const input = readJson(req);
  const email = cleanInput(input.email, 160).toLowerCase();
  if (!/^[a-z0-9._+]+@gmail\.com$/i.test(email)) {
    const error = new Error('Enter a valid Gmail address ending in @gmail.com.');
    error.statusCode = 400;
    throw error;
  }
  const secret = String(process.env.SESSION_SECRET || '');
  if (secret.length < 32 || !process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL) {
    const error = new Error('Email verification is not configured yet. The site owner must add the Resend email settings in Vercel.');
    error.statusCode = 503;
    throw error;
  }
  const db = getCloudDatabase();
  const { data: existing, error: lookupError } = await db.from('mindbridge_users')
    .select('id').ilike('gmail_email', email).eq('gmail_verified', true).neq('id', user.id).maybeSingle();
  if (lookupError) throw Object.assign(new Error('Could not check this Gmail address.'), { statusCode: 503 });
  if (existing) throw Object.assign(new Error('That Gmail address is already linked to another Mindbridge account.'), { statusCode: 409 });

  const code = String(randomInt(100000, 1000000));
  const verificationHash = createHash('sha256').update([user.id, email, code, secret].join(':')).digest('hex');
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const { error: saveError } = await db.from('mindbridge_users').update({
    gmail_pending_email: email,
    gmail_verification_hash: verificationHash,
    gmail_verification_expires_at: expiresAt,
  }).eq('id', user.id);
  if (saveError) throw Object.assign(new Error('Could not start Gmail verification.'), { statusCode: 503 });

  let sent = false;
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.RESEND_FROM_EMAIL,
        to: [email],
        subject: 'Your Mindbridge verification code',
        text: 'Your Mindbridge verification code is ' + code + '. It expires in 10 minutes. If you did not request this, you can ignore this email.',
      }),
      signal: AbortSignal.timeout(10000),
    });
    sent = response.ok;
  } catch {}
  if (!sent) {
    await db.from('mindbridge_users').update({
      gmail_pending_email: null, gmail_verification_hash: null, gmail_verification_expires_at: null,
    }).eq('id', user.id);
    throw Object.assign(new Error('The verification email could not be sent. Please try again later.'), { statusCode: 503 });
  }
  return { sent: true, email, expiresInSeconds: 600 };
}

async function verifyGmailCode(req) {
  const user = await getAccountUser(req);
  const input = readJson(req);
  const email = cleanInput(input.email, 160).toLowerCase();
  const code = cleanInput(input.code, 6);
  if (!/^[a-z0-9._+]+@gmail\.com$/i.test(email) || !/^\d{6}$/.test(code)) {
    const error = new Error('Enter the Gmail address and its 6-digit verification code.');
    error.statusCode = 400;
    throw error;
  }
  const secret = String(process.env.SESSION_SECRET || '');
  const db = getCloudDatabase();
  const { data: record, error: lookupError } = await db.from('mindbridge_users')
    .select('gmail_pending_email,gmail_verification_hash,gmail_verification_expires_at')
    .eq('id', user.id).maybeSingle();
  if (lookupError) throw Object.assign(new Error('Could not verify this Gmail address.'), { statusCode: 503 });
  if (!record || record.gmail_pending_email !== email || !record.gmail_verification_hash
    || !record.gmail_verification_expires_at || new Date(record.gmail_verification_expires_at).getTime() <= Date.now()) {
    const error = new Error('That verification code is invalid or expired. Request a new one.');
    error.statusCode = 400;
    throw error;
  }
  const expected = Buffer.from(record.gmail_verification_hash, 'hex');
  const supplied = Buffer.from(createHash('sha256').update([user.id, email, code, secret].join(':')).digest('hex'), 'hex');
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    const error = new Error('That verification code is incorrect.');
    error.statusCode = 400;
    throw error;
  }
  const { data: conflict, error: conflictError } = await db.from('mindbridge_users')
    .select('id').ilike('gmail_email', email).eq('gmail_verified', true).neq('id', user.id).maybeSingle();
  if (conflictError) throw Object.assign(new Error('Could not finish Gmail verification.'), { statusCode: 503 });
  if (conflict) throw Object.assign(new Error('That Gmail address is already linked to another account.'), { statusCode: 409 });
  const { error: updateError } = await db.from('mindbridge_users').update({
    gmail_email: email, gmail_verified: true, gmail_pending_email: null, gmail_verification_hash: null, gmail_verification_expires_at: null,
  }).eq('id', user.id);
  if (updateError) throw Object.assign(new Error('Gmail verification could not be saved.'), { statusCode: 503 });
  return { email, verified: true };
}

export default async function handler(req, res) {
  const action = String(req.query?.action || '').toLowerCase();

  try {
    if (action === 'signup') {
      if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
      await protectMutation(req);
      const user = await signup(req, res, readJson(req));
      return res.status(201).json({ user });
    }

    if (action === 'login') {
      if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
      await protectMutation(req);
      const user = await login(req, res, readJson(req));
      return res.status(200).json({ user });
    }

    if (action === 'gmail-start') {
      if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
      await protectMutation(req);
      const user = await getAccountUser(req);
      if (!await enforceCloudRateLimit(getCloudDatabase(), 'gmail:' + user.id, 5)) {
        const error = new Error('Too many verification requests. Wait a minute before trying again.');
        error.statusCode = 429;
        throw error;
      }
      const result = await startGmailVerification(req);
      return res.status(200).json(result);
    }

    if (action === 'gmail-verify') {
      if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
      await protectMutation(req);
      const user = await getAccountUser(req);
      if (!await enforceCloudRateLimit(getCloudDatabase(), 'gmail:' + user.id, 8)) {
        const error = new Error('Too many verification attempts. Wait a minute before trying again.');
        error.statusCode = 429;
        throw error;
      }
      const result = await verifyGmailCode(req);
      return res.status(200).json(result);
    }

    if (action === 'me') {
      if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
      const user = await getAccountUser(req, { required: false });
      return res.status(200).json({ user });
    }

    if (action === 'logout') {
      if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
      await protectMutation(req);
      await logout(req, res);
      return res.status(200).json({ loggedOut: true });
    }

    return res.status(404).json({ error: 'Authentication route not found.' });
  } catch (error) {
    return accountFailure(res, error);
  }
}
