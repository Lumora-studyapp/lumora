const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { valid } = require('../journey.js');
const { createLaunchEconomy } = require('../launchEconomy.js');

test('funnel accepts only bounded event batches, without identity or free text', () => {
  const data = {
    id: randomUUID(),
    platform: 'ios',
    build: 'setup-v2',
    events: ['step1', 'step21', 'complete', 'paywall', 'converted', 'saved', 'synced'],
  };
  assert.ok(valid(data));
  for (const patch of [
    { name: 'Alice' },
    { uid: 'abc' },
    { events: ['Alice'] },
    { events: ['step22'] },
    { events: Array(50).fill('saved') },
    { events: [] },
    { platform: 'other' },
    { id: '-'.repeat(36) },
    { build: 'my name' },
  ]) {
    assert.equal(valid({ ...data, ...patch }), false);
  }
});

function wallet({ available = true, plan = true } = {}) {
  const records = {
    'launch_accounts/alice': { eligible: true, welcomeAvailable: available },
    'prefs/learner': { coins: 23, studyPlan: plan ? { version: 1 } : null },
  };
  // Serialize commits as a Firestore transaction would after retries.
  let tail = Promise.resolve();
  const write = (key, patch) => Object.assign(records[key], patch);
  const db = {
    collection: (path) => ({ doc: (id) => path + '/' + id, where: () => ({ limit: () => path }) }),
    runTransaction: (operation) =>
      (tail = tail.then(() =>
        operation({
          get: async (key) =>
            key === 'usernames'
              ? { empty: false, docs: [{ id: 'learner' }] }
              : { exists: !!records[key], data: () => records[key] },
          set: write,
          update: write,
        }),
      )),
  };
  const call = createLaunchEconomy(db).updateLaunchWallet;
  return {
    records,
    claim: () => call.run({ auth: { uid: 'alice' }, data: { action: 'welcome', amount: 100000 } }),
  };
}
test('concurrent welcome claims grant ten coins once and preserve preferences', async () => {
  const { records, claim } = wallet();
  const results = await Promise.all([claim(), claim(), claim()]);
  assert.equal(results.filter((r) => r.reward === 10).length, 1);
  assert.equal(records['prefs/learner'].coins, 33);
  assert.equal(records['prefs/learner'].studyPlan.version, 1);
  assert.equal(records['launch_accounts/alice'].welcomeAvailable, false);
});
test('replay and incomplete setup cannot mint a welcome reward', async () => {
  for (const opts of [{ available: false }, { plan: false }]) {
    const { claim, records } = wallet(opts);
    assert.equal((await claim()).reward, undefined);
    assert.equal(records['prefs/learner'].coins, 23);
  }
});

test('funnel retries are idempotent, resumptions correct abandonment, and raw data expires', async () => {
  const { createJourney } = require('../journey');
  const { FieldValue } = require('firebase-admin/firestore');
  const rows = new Map();
  const snapshot = (ref) => {
    const data = rows.get(ref);
    return {ref, exists: Boolean(data), get: (field) => data?.[field]};
  };
  const tx = {
    get: snapshot,
    getAll: (...refs) => refs.map(snapshot),
    set(ref, patch, options) {
      const row = options?.merge ? { ...rows.get(ref) } : {};
      for (const [key, value] of Object.entries(patch)) {
        if (value?.isEqual?.(FieldValue.increment(1))) row[key] = (rows.get(ref)?.[key] || 0) + 1;
        else if (value?.isEqual?.(FieldValue.increment(-1))) row[key] = (rows.get(ref)?.[key] || 0) - 1;
        else row[key] = value;
      }
      rows.set(ref, row);
    },
    update(ref, patch) {
      this.set(ref, patch, { merge: true });
    },
  };
  const db = {
    runTransaction: (run) => run(tx),
    collection: (name) => ({
      doc: (id) => name + '/' + id,
      where: (field, op, time) => ({
        limit: (limit) => ({
          get: async () => {
            const docs = [...rows.keys()]
              .filter(
                (ref) =>
                  ref.startsWith(name + '/') &&
                  Number.isFinite(rows.get(ref)[field]) &&
                  rows.get(ref)[field] <= time,
              )
              .slice(0, limit)
              .map(snapshot);
            return { docs, size: docs.length, forEach: (fn) => docs.forEach(fn) };
          },
        }),
      }),
    }),
    batch: () => ({ delete: (ref) => rows.delete(ref), commit: async () => {} }),
  };
  const { recordJourney, reviewJourneys } = createJourney(db);
  const id = randomUUID();
  const record = (events) =>
    recordJourney.run({
      data: { id, platform: 'ios', build: 'setup-v2', events },
      rawRequest: { ip: '192.0.2.1' },
    });
  await record(['step1', 'step2']);
  await record(['step1', 'step2']);
  const journey = 'setupJourneys/' + id;
  const aggregate = 'setupTotals/' + rows.get(journey).cohort;
  const expiry = rows.get(journey).expires;
  assert.equal(rows.get(aggregate).step1, 1);
  rows.get(journey).review = Date.now() - 1;
  await reviewJourneys.run({});
  await reviewJourneys.run({});
  assert.equal(rows.get(aggregate).inactiveAt2, 1);
  await record(['step3', 'complete']);
  assert.equal(rows.get(aggregate).inactiveAt2, 0);
  assert.equal(rows.get(aggregate).complete, 1);
  assert.equal(rows.get(journey).expires, expiry);
  rows.get(journey).expires = Date.now() - 1;
  await reviewJourneys.run({});
  assert.equal(rows.has(journey), false);
  assert.equal(rows.get(aggregate).step3, 1);
});
