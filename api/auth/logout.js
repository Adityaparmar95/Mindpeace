import { logout, methodNotAllowed, accountFailure } from '../../server/account-auth.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
  try { await logout(req, res); return res.status(200).json({ loggedOut: true }); }
  catch (error) { return accountFailure(res, error); }
}
