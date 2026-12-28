import { accountServices } from '../server/accountIdentity.js';
import { authorized,recordSubscription } from '../server/subscriptionAnalytics.js';

export default async function webhook(req,res) {
  res.setHeader('Cache-Control','no-store');
  if (req.method!=='POST') return res.status(405).end();
  if (!authorized(req.headers.authorization,process.env.REVENUECAT_WEBHOOK_SECRET)) return res.status(401).end();
  if (!req.body?.event) return res.status(400).end();
  try {
    const {db}=await accountServices();
    await recordSubscription(req.body.event,db);
    return res.status(200).end();
  } catch {
    // Non-2xx asks RevenueCat to redeliver. No receipts, tokens or UIDs in logs.
    return res.status(503).end();
  }
}
