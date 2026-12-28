const { eraseAnalytics } = require('./analyticsDeletion.cjs');

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

async function eraseRevenueCatCustomer(project, token, customer, request = fetch) {
  if (!/^proj[a-zA-Z0-9_]+$/.test(project || '') || !token) {
    throw new Error('RevenueCat erasure configuration is unavailable');
  }
  const endpoint = 'https://api.revenuecat.com/v2/projects/' + encodeURIComponent(project) +
    '/customers/' + encodeURIComponent(customer);
  const response = await request(endpoint, {
    method:'DELETE', redirect:'error', signal:AbortSignal.timeout(10000),
    headers:{Authorization:'Bearer ' + token},
  });
  if (!response.ok && response.status !== 404) throw new Error('RevenueCat erasure failed');
}

function hasAnalyticsIds(analytics) {
  return ['production', 'development'].some(environment => !!analytics?.[environment]?.id);
}

async function processVendorErasure(state, uid, providers, checkpoint) {
  const pending = [];
  if (state.revenueCat === 'pending') pending.push((async () => {
    await providers.revenueCat(uid);
    await providers.revenueCat('lumora-test:' + uid);
    await checkpoint('revenueCat');
  })());
  if (state.postHog === 'pending') pending.push((async () => {
    await providers.postHog(state.analytics);
    await checkpoint('postHog');
  })());
  const failures = (await Promise.allSettled(pending)).filter(result => result.status === 'rejected');
  if (failures.length) throw failures[0].reason;
}

function createVendorErasure(db) {
  // The app test suite imports the erasure helpers without installing Functions.
  const { onSchedule } = require('firebase-functions/v2/scheduler');
  const { defineSecret } = require('firebase-functions/params');
  const erasureKey = defineSecret('LUMORA_REVENUECAT_ERASURE_KEY');
  const analyticsProjects = defineSecret('POSTHOG_ERASURE_PROJECTS');
  return onSchedule({
    schedule:'every 5 minutes', timeoutSeconds:300, secrets:[erasureKey, analyticsProjects],
  }, async () => {
    const collection = db.collection('accountDeletionVendorJobs');
    const overdue = await collection.where('requestedAt','<=',Date.now()-6*DAY).limit(1).get();
    if (!overdue.empty) console.error('A Lumora provider erasure needs operator attention');
    const due = await collection.where('retryAfter','<=',Date.now()).limit(5).get();
    await Promise.all(due.docs.map(async ({ref, id}) => {
      const state = await db.runTransaction(async tx => {
        const snapshot = await tx.get(ref);
        if (!snapshot.exists || snapshot.get('retryAfter') > Date.now()) return null;
        tx.update(ref, {retryAfter:Date.now()+6*MINUTE});
        return snapshot.data();
      });
      if (!state) return;
      try {
        const receipt = db.collection('accountDeletionReceipts').doc(state.receiptId);
        await processVendorErasure(state, id, {
          revenueCat:customer => eraseRevenueCatCustomer(process.env.LUMORA_REVENUECAT_PROJECT_ID, erasureKey.value(), customer),
          postHog:choices => eraseAnalytics(choices, JSON.parse(analyticsProjects.value())),
        }, provider => ref.update({
          [provider]:'complete',
          ...(provider === 'postHog' ? {analytics:null} : {}),
        }));
        const batch = db.batch();
        batch.update(receipt, {vendorStatus:'completed', expiresAt:Date.now()+30*DAY});
        batch.delete(ref);
        await batch.commit();
      } catch {
        console.error('Lumora provider erasure will retry');
        await ref.update({retryAfter:Date.now()+15*MINUTE});
      }
    }));
  });
}

module.exports = { createVendorErasure, eraseRevenueCatCustomer, hasAnalyticsIds, processVendorErasure };
