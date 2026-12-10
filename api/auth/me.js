import { getAccountUser, methodNotAllowed, accountFailure } from '../../server/account-auth.js';
export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
  try { const user = await getAccountUser(req, { required: false }); return res.status(200).json({ user }); }
  catch (error) { return accountFailure(res, error); }
}
