import { AccountError } from '../server/account.js';
import { accountServices } from '../server/accountIdentity.js';
import { creditVerifiedReward, verifyAdMobCallback } from '../server/monetization.js';

export default async function admobServerSideVerification(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method !== 'GET') throw new AccountError(405, 'Use GET.');
    const event = await verifyAdMobCallback(req.url || '');
    const {db} = await accountServices();
    await creditVerifiedReward(db, event);
    res.statusCode = 200;
    res.end('OK');
  } catch (error) {
    res.statusCode = error instanceof AccountError ? error.status : 503;
    if (res.statusCode === 503) console.error('AdMob reward verification unavailable', error.code || error.name);
    res.end('Reward verification could not be completed.');
  }
}
