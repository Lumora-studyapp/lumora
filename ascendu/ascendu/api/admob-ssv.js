import { AccountError } from '../server/account.js';
import { accountServices } from '../server/accountIdentity.js';
import { creditVerifiedReward, verifyAdMobCallback } from '../server/monetization.js';
import { sendLog } from '../server/posthogLogs.js';

export default async function admobServerSideVerification(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method !== 'GET') throw new AccountError(405, 'Use GET.');
    const event = await verifyAdMobCallback(req.url || '');
    const {db} = await accountServices();
    const reward = await creditVerifiedReward(db, event);
    res.statusCode = 200;
    res.end('OK');
    await sendLog('info', 'admob reward callback processed', {
      credited: reward.credited, duplicate: Boolean(reward.duplicate), setup_probe: Boolean(reward.verification),
    });
  } catch (error) {
    res.statusCode = error instanceof AccountError ? error.status : 503;
    if (res.statusCode === 503) console.error('AdMob reward verification unavailable', error.code || error.name);
    res.end('Reward verification could not be completed.');
    await sendLog(res.statusCode >= 500 ? 'error' : 'warn', 'admob reward callback rejected', {
      status_code: res.statusCode, error_code: error.code || error.name,
    });
  }
}
