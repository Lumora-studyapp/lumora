const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createLaunchAccess } = require("../launchAccess");

function fixture() {
  const rows = new Map();
  const tiers = new Map();
  let revision = 0;
  let nextId = 0;
  const ref = path => ({
    path, id: path.split("/").at(-1),
    collection: name => collection(path + "/" + name),
  });
  const collection = path => ({
    doc: (id = "group-" + ++nextId) => ref(path + "/" + id),
    where: (field, operator, value) => ({ limit: () => ({ path, field, value }) }),
  });
  const snapshot = target => ({ id: target.id, exists: rows.has(target.path), data: () => rows.get(target.path) });
  const db = {
    collection,
    async runTransaction(operation) {
      for (;;) {
        const version = revision;
        const writes = [];
        const result = await operation({
          async get(target) {
            if (!target.field) return snapshot(target);
            const docs = [...rows.keys()].filter(path => path.startsWith(target.path + "/") &&
              rows.get(path)[target.field] === target.value).map(path => snapshot(ref(path)));
            return { docs, empty: docs.length === 0 };
          },
          async getAll(...targets) { return targets.map(snapshot); },
          create: (target, data) => writes.push(() => {
            assert.equal(rows.has(target.path), false);
            rows.set(target.path, data);
          }),
          set: (target, data) => writes.push(() => rows.set(target.path, data)),
          update: (target, data) => writes.push(() => rows.set(target.path, {...rows.get(target.path), ...data})),
        });
        if (version !== revision) continue;
        for (const write of writes) write();
        if (writes.length) revision++;
        return result;
      }
    },
  };
  function user(name, active = false, count = 0) {
    tiers.set(name, active === null ? null : { active });
    rows.set("usernames/" + name, { uid: name });
    rows.set("launch_accounts/" + name, { eligible: true, termsVersion: 1 });
    rows.set("leaderboard_group_memberships/" + name, {
      groupIds: Array.from({length:count}, (_, index) => "seed-" + index),
    });
  }
  function group(size) {
    rows.set("leaderboard_groups/fixture", { owner:"owner", inviteCode:"ABCDEFGH",
      members:["owner", ...Array.from({length:size-1}, (_, index) => "member-" + index)] });
    rows.set("leaderboard_group_invites/ABCDEFGH", { kind:"code", groupId:"fixture" });
  }
  const callable = createLaunchAccess(db, async uid => tiers.get(uid) ?? null).updateLaunchGroup;
  const call = (uid, action, data) => callable.run({auth:{uid}, data:{action, ...data}});
  return {
    user, group, tiers, rows,
    create: (uid, name = "Study Circle") => call(uid, "create", {name}),
    rename: (uid, groupId, name) => call(uid, "rename", {groupId, name}),
    join: uid => call(uid, "join", {code:"ABCDEFGH"}),
    leave: uid => call(uid, "leave", {groupId:"fixture"}),
    transfer: uid => call("owner", "transfer", {groupId:"fixture", username:uid}),
  };
}

test("Free can own one group and join others while Premium can create another", async () => {
  const f = fixture();
  f.user("owner");
  f.user("free", false, 2);
  f.group(1);
  const results = await Promise.allSettled([f.create("free"), f.create("free")]);
  assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
  assert.equal(results.find(result => result.status === "rejected").reason.details.reason, "group-limit");
  assert.equal((await f.join("free")).ok, true);
  await assert.rejects(f.transfer("free"), { code: "failed-precondition" });
  f.tiers.set("free", {active:true});
  assert.equal((await f.create("free")).ok, true);
  f.tiers.set("free", {active:false});
  await assert.rejects(f.create("free"), {code:"failed-precondition"});
  assert.equal(f.rows.get("leaderboard_group_memberships/free").groupIds.length, 5);
});

test("both tiers can name and rename their groups while members cannot rename", async () => {
  for (const premium of [true, false]) {
    const f = fixture();
    f.user("owner", premium);
    f.user("guest");
    await assert.rejects(f.create("owner", "https://bad.example"), {code:"invalid-argument"});
    await assert.rejects(f.create("owner", "Shït club"), {code:"invalid-argument"});
    const {group} = await f.create("owner", " Révision  Team ");
    const saved = f.rows.get("leaderboard_groups/" + group.id);
    assert.equal(saved.name, "Révision Team");
    f.rows.get("leaderboard_groups/" + group.id).members.push("guest");
    await assert.rejects(f.rename("guest", group.id, "Other Team"), {code:"permission-denied"});
    assert.equal((await f.rename("owner", group.id, "Exam Crew")).group.name, "Exam Crew");
    assert.equal(f.rows.get("leaderboard_groups/" + group.id).name, "Exam Crew");
  }
});

test("capacity uses the owner's tier and concurrent joins cannot take the same final place", async () => {
  for (const [premium, cap] of [[false,20],[true,100]]) {
    const f = fixture();
    f.user("owner", premium);
    f.user("guestA", true);
    f.user("guestB");
    f.group(cap - 1);
    const results = await Promise.allSettled([f.join("guestA"), f.join("guestB")]);
    assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
    assert.equal(results.filter(result => result.reason?.message === "This group is full.").length, 1);
    assert.equal(f.rows.get("leaderboard_groups/fixture").members.length, cap);
  }
});

test("large groups keep their members after transfer and unknown entitlement only blocks Premium operations", async () => {
  const f = fixture();
  f.user("owner", true);
  f.user("member-0");
  f.user("guest", null);
  f.group(21);
  await f.transfer("member-0");
  await assert.rejects(f.join("guest"), {message:"This group is full."});
  assert.equal(f.rows.get("leaderboard_groups/fixture").members.length, 21);
  f.tiers.set("member-0", null);
  await assert.rejects(f.join("guest"), {code:"unavailable"});
  assert.equal((await f.create("guest")).ok, true);
});
