import test from "node:test";
import assert from "node:assert/strict";
import { activeStudyKey, createActiveStudyStorage, LEGACY_ACTIVE_STUDY_KEY } from "./activeStudyStorage.js";

function fixture() {
  const values = new Map();
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key) };
  let pending = Promise.resolve();
  const serialize = operation => {
    const result = pending.then(operation);
    pending = result.catch(() => {});
    return result;
  };
  return { storage, values, active: createActiveStudyStorage(storage, serialize) };
}
const row = (uid, id, tabId, hb = 10000) => ({ ownerUid: uid, username: uid, sessionId: id, tabId, hb, base: 300 });

test("concurrent start claims cannot overwrite an existing account session", async () => {
  const { active } = fixture();
  const first = row("a", "one", "tab1");
  const second = row("a", "two", "tab2");
  const results = await Promise.all([active.claimNew(first), active.claimNew(second)]);
  assert.equal(results.filter(result => result.ok).length, 1);
  assert.deepEqual(active.read("a", "a"), first);
  assert.equal(await active.persist(second), false);
  assert.equal(await active.clear("a", "a", "two", "tab2"), false);
  assert.deepEqual(active.read("a", "a"), first);
});

test("different accounts retain independent active sessions", async () => {
  const { active } = fixture();
  const first = row("a", "one", "tab1");
  const second = row("b", "two", "tab2");
  assert.ok((await active.claimNew(first)).ok);
  assert.ok((await active.claimNew(second)).ok);
  assert.equal(await active.clear("b", "b", "two", "tab2"), true);
  assert.deepEqual(active.read("a", "a"), first);
});

test("stale recovery claims one owner and protects the slot from a resumed old tab", async () => {
  const { active } = fixture();
  const first = row("a", "one", "tab1");
  await active.claimNew(first);
  assert.equal((await active.claimRecovery("a", "a", "tab2", "unused", 11000)).status, "busy");
  const claims = await Promise.all([
    active.claimRecovery("a", "a", "tab2", "unused", 30000),
    active.claimRecovery("a", "a", "tab3", "unused", 30000),
  ]);
  assert.deepEqual(claims.map(claim => claim.status), ["claimed", "busy"]);
  assert.equal(claims[0].active.sessionId, "one");
  assert.equal(await active.persist({...first, base: 600}), false);
  assert.equal(await active.clear("a", "a", "one", "tab1"), false);
  assert.ok(await active.persist({...claims[0].active, finalizing: true}));
  assert.equal(active.read("a", "a").finalizing, true);
  assert.equal(await active.persist({...claims[0].active, base: 600}), false);
  assert.equal(active.read("a", "a").finalizing, true);
});

test("legacy snapshot is migrated only by its verified account", async () => {
  const { active, storage, values } = fixture();
  storage.setItem(LEGACY_ACTIVE_STUDY_KEY, JSON.stringify({ username: "a", base: 370, hb: 1, paused: true }));
  assert.ok((await active.claimNew(row("b", "two", "tab2"))).ok);
  assert.ok(values.has(LEGACY_ACTIVE_STUDY_KEY));
  const claim = await active.claimRecovery("a", "a", "tab1", "migrated", 30000);
  assert.equal(claim.status, "claimed");
  assert.equal(claim.active.base, 370);
  assert.equal(claim.active.sessionId, "migrated");
  assert.equal(claim.active.ownerUid, "a");
  assert.ok(values.has(activeStudyKey("a")));
  assert.equal(values.has(LEGACY_ACTIVE_STUDY_KEY), false);
});
