import { AccountError } from '../server/account.js';
import { accountServices } from '../server/accountIdentity.js';
import { resolveMonetization } from '../server/monetization.js';
import { sendLog } from '../server/posthogLogs.js';

export default async function monetization(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');
  try {
    if (req.method !== 'POST') throw new AccountError(405, 'Use POST.');
    const token = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1];
    if (!token) throw new AccountError(401, 'Sign in to continue.');
    if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) throw new AccountError(415, 'Use JSON.');
    let raw = req.body;
    if (raw === undefined) {
      raw = '';
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 4096) throw new AccountError(413, 'Request too large.');
      }
    }
    let body;
    try { body = typeof raw === 'string' ? JSON.parse(raw) : raw; }
    catch { throw new AccountError(400, 'Invalid request.'); }
    if (!body || Array.isArray(body) || typeof body !== 'object' || JSON.stringify(body).length > 4096) throw new AccountError(400, 'Invalid request.');
    const {auth, db} = await accountServices();
    const identity = await auth.verifyIdToken(token, true);
    res.statusCode = 200;
    res.end(JSON.stringify(await resolveMonetization(db, identity, body)));
    // Status reads are polled, so only new reward claims are logged.
    if (body.action === 'beginReward') await sendLog('info', 'rewarded ad claim issued');
  } catch (error) {
    res.statusCode = error instanceof AccountError ? error.status : error.code?.startsWith('auth/') ? 401 : 503;
    if (res.statusCode === 503) console.error('Monetization service unavailable', error.code || error.name);
    res.end(JSON.stringify({ok:false, error:error instanceof AccountError ? error.message : 'Lumora could not check subscriptions or rewards. Please try again.'}));
    if (res.statusCode === 503) await sendLog('error', 'monetization service unavailable', {error_code: error.code || error.name});
  }
}
