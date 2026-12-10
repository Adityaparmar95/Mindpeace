import { createHmac } from 'node:crypto';
import {
  signup, login, logout, getAccountUser, readJson,
  methodNotAllowed, accountFailure, getCloudDatabase,
} from '../../server/account-auth.js';
import { enforceCloudRateLimit } from '../../server/cloud-store.js';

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
