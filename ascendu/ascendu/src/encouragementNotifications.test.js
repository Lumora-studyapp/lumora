import assert from "node:assert/strict";
import test from "node:test";
import { createEncouragementNotifications } from "./encouragementNotifications.js";

const now = 1_800_000_000_000;
const both = [
  { kind: "praise", sentAt: now - 10, sender: "test-friend" },
  { kind: "nudge", sentAt: now - 20, sender: "test-friend" },
];

function fixture(display = "granted") {
  const posted = [];
  const cleared = [];
  const channels = [];
  const data = new Map();
  return { posted, cleared, channels,
    storage: { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) },
    plugin: {
      checkPermissions: async () => ({ display }),
      schedule: async ({ notifications }) => posted.push(...notifications),
      cancel: async () => {},
      removeDeliveredNotifications: async ({ notifications }) => cleared.push(...notifications),
      createChannel: async channel => channels.push(channel),
    },
  };
}

test("both events generate separate private device alerts once across reloads", async () => {
  const { plugin, storage, posted, channels } = fixture();
  const make = () => createEncouragementNotifications(plugin, { storage, now: () => now, android: true });
  await make().deliver("owner", both, () => true);
  await make().deliver("owner", both, () => true);
  assert.deepEqual(posted.map(item => item.title), ["You received Praise", "You received a study Nudge"]);
  assert.ok(posted.every(item => item.foreground && item.extra.owner === "owner"));
  assert.ok(!JSON.stringify(posted).includes("test-friend"));
  assert.notEqual(posted[0].id, posted[1].id);
  assert.equal(channels.length, 1);
});

test("platform permission and account guard prevent scheduling", async () => {
  const denied = fixture("denied");
  await createEncouragementNotifications(denied.plugin, { now: () => now }).deliver("owner", both, () => true);
  assert.deepEqual(denied.posted, []);
  const allowed = fixture();
  const queue = createEncouragementNotifications(allowed.plugin, { now: () => now });
  const delivery = queue.deliver("owner", both, () => true);
  await queue.clear();
  await delivery;
  assert.deepEqual(allowed.posted, []);
  assert.equal(allowed.cleared.length, 2);
});
