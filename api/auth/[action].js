import {
  signup, login, logout, getAccountUser, readJson,
  methodNotAllowed, accountFailure,
} from '../../server/account-auth.js';

export default async function handler(req, res) {
  const action = String(req.query?.action || '').toLowerCase();

  try {
    if (action === 'signup') {
      if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
      const user = await signup(req, res, readJson(req));
      return res.status(201).json({ user });
    }

    if (action === 'login') {
      if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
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
      await logout(req, res);
      return res.status(200).json({ loggedOut: true });
    }

    return res.status(404).json({ error: 'Authentication route not found.' });
  } catch (error) {
    return accountFailure(res, error);
  }
}
