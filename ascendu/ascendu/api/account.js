import { AccountError, resolveAccount } from '../server/account.js';
import { accountServices } from '../server/accountIdentity.js';
import { sendLog } from '../server/posthogLogs.js';

async function readBody(req) {
  if (req.body !== undefined && typeof req.body === 'object') return req.body;
  let raw = req.body ?? '';
  if (req.body === undefined) {
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 2048) throw new AccountError(413, 'Request too large.');
    }
  }
  if (raw.length > 2048) throw new AccountError(413, 'Request too large.');
  try { return JSON.parse(raw); } catch { throw new AccountError(400, 'Invalid request.'); }
}

export default async function account(req, res) {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type','application/json');
  try {
    if (req.method !== 'POST') { res.setHeader('Allow','POST'); throw new AccountError(405,'Use POST.'); }
    const token = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1];
    if (!token) throw new AccountError(401,'Sign in to continue.');
    if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) throw new AccountError(415,'Use JSON.');
    const input = await readBody(req);
    const { auth, db } = await accountServices();
    const identity = await auth.verifyIdToken(token, true);
    const result = await resolveAccount(db, identity, input);
    res.statusCode = 200;
    res.end(JSON.stringify(result));
  } catch (error) {
    const invalidSession = ['auth/argument-error','auth/id-token-expired','auth/id-token-revoked','auth/user-disabled','auth/user-not-found','auth/invalid-id-token'].includes(error.code);
    res.statusCode = error instanceof AccountError ? error.status : invalidSession ? 401 : 503;
    if (res.statusCode === 503) console.error('Account service unavailable', error.code || error.name);
    res.end(JSON.stringify({ok:false,...(error instanceof AccountError && error.details ? {details:error.details} : {}),error: error instanceof AccountError ? error.message : invalidSession ? 'Your session expired. Sign in again.' : 'Lumora could not check your account. Please try again.'}));
    if (res.statusCode === 503) await sendLog('error', 'account service unavailable', {error_code: error.code || error.name});
  }
}
