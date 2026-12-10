import { signup, readJson, methodNotAllowed, accountFailure } from '../../server/account-auth.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
  try { const user = await signup(req, res, readJson(req)); return res.status(201).json({ user }); }
  catch (error) { return accountFailure(res, error); }
}
