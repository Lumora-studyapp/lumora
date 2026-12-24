const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { FieldValue } = require('firebase-admin/firestore');
const crypto = require('node:crypto');
const names = new Set([
  ...Array.from({ length: 21 }, (_, i) => 'step' + (i + 1)),
  'complete',
  'paywall',
  'converted',
  'saved',
  'synced',
]);
const day = 86400000;
function valid(data) {
  return (
    typeof data?.id === 'string' &&
    Object.keys(data).length === 4 &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(data.id) &&
    ['ios', 'android', 'web'].includes(data.platform) &&
    data.build === 'setup-v2' &&
    Array.isArray(data.events) &&
    data.events.length > 0 &&
    data.events.length <= names.size &&
    data.events.every((e) => names.has(e))
  );
}
function createJourney(db) {
  const raw = db.collection('setupJourneys');
  const totals = db.collection('setupTotals');
  return {
    recordJourney: onCall({ maxInstances: 3 }, async (request) => {
      if (!valid(request.data)) throw new HttpsError('invalid-argument', 'Invalid setup events');
      const { id, platform, events, build } = request.data;
      const now = Date.now(),
        bucket = Math.floor(now / day);
      const source = crypto
        .createHash('sha256')
        .update(bucket + '-' + request.rawRequest.ip)
        .digest('hex');
      const rate = db.collection('setupRates').doc(source);
      await db.runTransaction(async (tx) => {
        const ref = raw.doc(id);
        const [current, quota] = await tx.getAll(ref, rate);
        if ((quota.get('count') || 0) >= 1200)
          throw new HttpsError('resource-exhausted', 'Daily request limit');
        const seen = current.get('seen') || [];
        const fresh = [...new Set(events)].filter((name) => !seen.includes(name));
        if (!fresh.length || current.get('expires') <= now) return;
        const cohort = current.get('cohort') || [bucket, platform, build].join('-');
        tx.set(rate, { count: FieldValue.increment(1), expires: now + day });
        tx.set(ref, {
          seen: seen.concat(fresh),
          cohort,
          last: now,
          expires: current.get('expires') || now + 30 * day,
          review: seen.includes('complete') || fresh.includes('complete') ? null : now + 7 * day,
        });
        const counts = Object.fromEntries(fresh.map((name) => [name, FieldValue.increment(1)]));
        const previous = current.get('inactiveStage');
        if (previous) counts['inactiveAt' + previous] = FieldValue.increment(-1);
        tx.set(totals.doc(cohort), counts, { merge: true });
      });
      return { ok: true };
    }),
    reviewJourneys: onSchedule('every 24 hours', async () => {
      const now = Date.now();
      const due = await raw.where('review', '<=', now).limit(500).get();
      for (const row of due.docs)
        await db.runTransaction(async (tx) => {
          const latest = await tx.get(row.ref);
          if (!latest.exists || !latest.get('review') || latest.get('review') > now) return;
          const stage = Math.max(
            0,
            ...latest
              .get('seen')
              .filter((s) => s.startsWith('step'))
              .map((s) => Number(s.slice(4))),
          );
          tx.set(
            totals.doc(latest.get('cohort')),
            { ['inactiveAt' + stage]: FieldValue.increment(1) },
            { merge: true },
          );
          tx.update(row.ref, { review: null, inactiveStage: stage });
        });
      for (const collection of [raw, db.collection('setupRates')]) {
        let batch;
        do {
          batch = await collection.where('expires', '<=', now).limit(400).get();
          if (batch.size) {
            const writes = db.batch();
            batch.forEach((doc) => writes.delete(doc.ref));
            await writes.commit();
          }
        } while (batch.size === 400);
      }
    }),
  };
}
module.exports = { valid, createJourney };
