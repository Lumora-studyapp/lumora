const assert = require("node:assert/strict");
const test = require("node:test");
const { createLaunchAccess } = require("../launchAccess");
const { getStudyWeekKey } = require("../studyWeek");

function fixture(readPremium) {
  const accounts = ["viewer", "optin", "private", "blocked", "suspended", "deleting", "stale"];
  const documents = new Map(accounts.flatMap(name => [
    [`launch_accounts/${name}`, { eligible: true, termsVersion: 1 }],
    [`usernames/${name}`, { uid: name }],
  ]));
  for (const name of accounts.slice(1).filter(name => name !== "private")) {
    documents.get(`launch_accounts/${name}`).globalRankingUsername = name;
  }
  documents.get("launch_accounts/suspended").communitySuspended = true;
  documents.get("usernames/stale").uid = "another-owner";
  documents.set("accountDeletionLocks/deleting", {});
  documents.set("launch_blocks/blocked/blocked/viewer", {});
  documents.set(`leaderboard_weekly/${getStudyWeekKey()}`, {
    optin: { totalSecs: 500, sessions: 1, subjects: { privateSubject: 500 } },
    OptIn: { totalSecs: 250, sessions: 1 },
    viewer: { totalSecs: 250, sessions: 1 },
    private: { totalSecs: 950, sessions: 3 },
    blocked: { totalSecs: 950, sessions: 3 },
    suspended: { totalSecs: 950, sessions: 3 },
    deleting: { totalSecs: 950, sessions: 3 },
    stale: { totalSecs: 950, sessions: 3 },
  });
  documents.set("leaderboard_alltime/data", { optin: { totalSecs: 1000, sessions: 3 } });
  documents.set("leaderboard_weekly/2000-W01", { optin: { totalSecs: 400, sessions: 1 } });
  documents.set("leaderboard_groups/test-group", { members: ["viewer", "optin", "blocked"] });
  const snapshot = path => ({ id: path.split("/").at(-1), exists: documents.has(path), data: () => documents.get(path) });
  const collection = path => ({
    doc: id => ({ get: async () => snapshot(`${path}/${id}`), collection: name => collection(`${path}/${id}/${name}`), path: `${path}/${id}` }),
    where: (field, operator, value) => ({
      limit() { return this; },
      get: async () => {
        const docs = [...documents.keys()].filter(key => key.slice(0, key.lastIndexOf("/")) === path)
          .map(snapshot).filter(doc => operator === "in" ? value.includes(doc.data()[field]) : value === doc.data()[field]);
        return { empty: docs.length === 0, size: docs.length, docs };
      },
    }),
  });
  const db = {
    collection,
    getAll: async (...refs) => Promise.all(refs.filter(ref => typeof ref.get === "function").map(ref => ref.get())),
    runTransaction: async action => action({
      get: ref => ref.get(),
      getAll: (...refs) => db.getAll(...refs),
      create: (ref, data) => { assert.ok(!documents.has(ref.path)); documents.set(ref.path, data); },
      set: (ref, data, options) => documents.set(ref.path, options?.merge ? {...documents.get(ref.path), ...data} : data),
      update: (ref, changes) => Object.assign(documents.get(ref.path), changes),
      delete: ref => documents.delete(ref.path),
    }),
  };
  return { ...createLaunchAccess(db, readPremium), db, documents };
}

const request = data => ({ auth: { uid: "viewer" }, data });

test("the global leaderboard rejects legacy reads and enrolment through both transports", async () => {
  const service = fixture();
  const { resolveAccount } = await import("../../server/account.js");
  for (const action of ["getLaunchGlobalBoard", "setLaunchGlobalRanking"]) {
    await assert.rejects(service[action].run(request({ enabled: true, view: "weekly" })), { code: "not-found" });
    await assert.rejects(resolveAccount(service.db, { uid: "viewer" }, { action }), { status: 404 });
  }
});

test("group ranks share only character fields with permitted viewers", async () => {
  const service = fixture();
  service.documents.set("prefs/optin", {
    activeSkin: "lumora-scholar-woman",
    characterAvatar: { model: "woman", skin: "#B97752", hairColor: "#573626", privateNote: "omit" },
    subjects: [{ label: "Private" }],
    avatarStudio: { look: { extra: "omit" } },
  });
  service.documents.set("prefs/blocked", { activeSkin: "einstein" });
  const expected = {
    username: "optin", totalSecs: 750, sessions: 2,
    portrait: { skinId: "lumora-scholar-woman", character: { model: "woman", skin: "#B97752", hairColor: "#573626" } },
  };
  const group = await service.getLaunchGroupBoard.run(request({ groupId: "test-group", view: "weekly", weekKey: getStudyWeekKey() }));
  assert.deepEqual(group.rows.map(row => row.username), ["optin", "viewer"]);
  assert.deepEqual(group.rows[0], { ...expected, subjects: {} });
});

test("friend board batches visibility reads and excludes accounts the viewer cannot see", async () => {
  const service = fixture();
  const {db, documents} = service;
  const batches = [];
  const getAll = db.getAll;
  db.getAll = (...refs) => {
    batches.push(refs.map(ref => ref.path).filter(Boolean));
    return getAll(...refs);
  };
  for (const name of ["optin", "blocked", "suspended", "deleting", "stale"]) {
    documents.set("friend_connections/viewer-" + name, {
      requesterUid: "viewer", recipientUid: name, requesterUsername: "viewer",
      recipientUsername: name, status: "accepted",
    });
  }
  const result = await service.getLaunchFriendBoard.run(request({}));
  assert.deepEqual(result.rows.map(({username,totalSecs}) => [username,totalSecs]), [["optin",750],["viewer",250]]);
  const visibilityBatches = batches.filter(refs => refs.some(path => path.startsWith("launch_blocks/")));
  assert.equal(visibilityBatches.length, 1);
  assert.equal(visibilityBatches[0].filter(path => path.startsWith("launch_blocks/")).length, 10);
});

test("the account API accepts terms idempotently and rejects suspended accounts", async () => {
  const { resolveAccount } = await import("../../server/account.js");
  const { db, documents } = fixture();
  const call = (action, data = {}) => resolveAccount(db, { uid: "viewer" }, { action, ...data });
  documents.get("launch_accounts/viewer").termsVersion = 0;
  await assert.rejects(call("acceptCommunityTerms", { version: 0 }), { status: 400 });
  await call("acceptCommunityTerms", { version: 1 });
  const firstCode = documents.get("launch_accounts/viewer").friendCode;
  await call("acceptCommunityTerms", { version: 1 });
  assert.match(firstCode, /^[A-F0-9]{20}$/);
  assert.equal(documents.get("launch_accounts/viewer").friendCode, firstCode);
  documents.get("launch_accounts/viewer").communitySuspended = true;
  await assert.rejects(call("acceptCommunityTerms", { version: 1 }), { status: 403 });
  documents.set("accountDeletionLocks/viewer", {});
});

test("the account API lists groups, enforces private ranks, and preserves old friend codes", async () => {
  const { resolveAccount } = await import("../../server/account.js");
  const { db, documents } = fixture();
  const call = (uid, action, data = {}) => resolveAccount(db, { uid }, { action, ...data });
  documents.set("leaderboard_group_memberships/viewer", { groupIds: ["test-group"] });
  assert.equal((await call("viewer", "getLaunchGroups")).groups[0].id, "test-group");
  const period = { groupId: "test-group", view: "weekly", weekKey: getStudyWeekKey() };
  assert.deepEqual((await call("viewer", "getLaunchGroupBoard", period)).rows.map(row => row.username), ["optin", "viewer"]);
  await assert.rejects(call("private", "getLaunchGroupBoard", period), { status: 403 });
  const joinCode = "R3LEASE7";
  Object.assign(documents.get("leaderboard_groups/test-group"), {owner:"viewer",inviteCode:joinCode});
  documents.set("leaderboard_group_invites/" + joinCode, {kind:"code",groupId:"test-group"});
  assert.equal((await call("private","updateLaunchGroup",{operation:"join",code:joinCode})).ok,true);
  assert.equal((await call("private","getLaunchGroups")).groups[0].id,"test-group");

  const legacyCode = "0123456789ABCDEF0123";
  documents.get("launch_accounts/viewer").friendCode = legacyCode;
  documents.set("launch_friend_codes/" + legacyCode, { uid: "viewer" });
  const { friendCode } = await call("viewer", "getLaunchFriends");
  assert.match(friendCode, /^[A-HJ-NP-Z2-9]{8}$/);
  assert.equal((await call("viewer", "getLaunchFriends")).friendCode, friendCode);
  await call("optin", "sendLaunchFriendRequest", { code: friendCode.toLowerCase() });
  await call("private", "sendLaunchFriendRequest", { code: legacyCode });
  assert.equal((await call("viewer", "getLaunchFriends")).connections.length, 2);
  await call("viewer", "respondLaunchFriendRequest", { connectionId:"optin__viewer", accept:true });
  assert.ok(documents.has("friend_access/optin/viewers/viewer"));
  assert.deepEqual((await call("viewer", "getLaunchFriendBoard")).rows.map(row => row.username), ["optin", "viewer"]);
});

test("acceptance checks the Free cap for both participants and allows Premium beyond it", async () => {
  for (const full of ["viewer","optin"]) {
    let premium = false;
    const service = fixture(async uid=>({active:premium && uid===full}));
    await service.acceptCommunityTerms.run(request({version:1}));
    const code = service.documents.get("launch_accounts/viewer").friendCode;
    for (let i=0;i<10;i++) service.documents.set("friend_connections/existing"+i,
      {requesterUid:full,recipientUid:"existing"+i,status:"accepted"});
    await service.sendLaunchFriendRequest.run({auth:{uid:"optin"},data:{code}});
    const respond = ()=>service.respondLaunchFriendRequest.run(request({connectionId:"optin__viewer",accept:true}));
    await assert.rejects(respond(),{code:"failed-precondition"});
    assert.equal(service.documents.get("friend_connections/optin__viewer").status,"pending");
    premium=true;
    assert.equal((await respond()).ok,true);
  }
});

test("group profile safety checks membership, while blocking removes an existing friend connection", async () => {
  const service = fixture();
  const {resolveAccount} = await import("../../server/account.js");
  const pairId = "optin__viewer";
  const {db, documents} = service;
  const call = (uid, {action:operation,...data}) => resolveAccount(db, {uid}, {action:"launchUserSafety", operation, ...data});
  await assert.rejects(call("viewer", {username:"private", groupId:"test-group", action:"report",reason:"other"}),
    error => error.status === 403);
  await assert.rejects(call("private", {username:"optin", groupId:"test-group", action:"report",reason:"other"}),
    error => error.status === 403);
  await call("viewer", {username:"optin", groupId:"test-group", action:"report",reason:"inappropriate"});
  assert.ok([...documents.keys()].some(key => key.startsWith("launch_reports/")));
  documents.set("friend_connections/" + pairId, {status:"accepted"});
  await call("viewer", {username:"optin", groupId:"test-group", action:"block"});
  assert.equal(documents.has("friend_connections/" + pairId),false);
  assert.equal(documents.has("launch_blocks/viewer/blocked/optin"),true);
});

test("legacy global reports cannot bypass group or friend membership", async () => {
  const {resolveAccount} = await import("../../server/account.js");
  const {db} = fixture();
  const report = username => resolveAccount(db,{uid:"viewer"},
    {action:"launchUserSafety",operation:"report",source:"global",reason:"other",username});
  await assert.rejects(report("optin"),error=>error.status===403);
  await assert.rejects(report("private"),error=>error.status===403);
  await assert.rejects(report("deleting"),error=>error.status===403);
});

function encouragementFixture() {
  const service = fixture();
  service.documents.set("friend_connections/optin__viewer", {
    requesterUid: "viewer", requesterUsername: "viewer",
    recipientUid: "optin", recipientUsername: "optin", status: "accepted",
  });
  service.documents.set("prefs/viewer", { ownerUid: "viewer", coins: 40 });
  service.documents.set("prefs/optin", { ownerUid: "optin", coins: 10, privacy: { presenceOptIn: true } });
  return service;
}

test("an offline friend can claim 10 coins once per gift, from several senders", async () => {
  const service = encouragementFixture();
  const { resolveAccount } = await import("../../server/account.js");
  const praise = { action: "sendStudyEncouragement", username: "optin", kind: "praise", amount: 999 };
  const receiver = data => ({ auth: { uid: "optin" }, data });
  await resolveAccount(service.db, { uid: "viewer" }, praise);
  service.documents.set("friend_connections/optin__private", {
    requesterUid: "private", requesterUsername: "private",
    recipientUid: "optin", recipientUsername: "optin", status: "accepted",
  });
  await service.sendStudyEncouragement.run({ auth: { uid: "private" }, data: praise });
  const { messages } = await service.getStudyEncouragement.run(receiver({}));
  assert.equal(messages.length, 2);
  assert.ok(messages.every(message => message.claimable && !message.senderUid));
  assert.deepEqual((await service.getStudyEncouragement.run(request({ username: "optin" }))).messages, []);
  assert.equal(service.documents.get("prefs/optin").coins, 10);
  for (const message of messages) {
    await assert.rejects(service.updateStudyEncouragement.run(request({ claimId: message.id })), { code: "not-found" });
    await assert.rejects(service.updateStudyEncouragement.run(receiver({ dismissId: message.id })), /Claim your gift/);
    assert.equal((await service.updateStudyEncouragement.run(receiver({ claimId: message.id }))).coinsAwarded, 10);
    assert.equal((await service.updateStudyEncouragement.run(receiver({ claimId: message.id }))).coinsAwarded, 0);
  }
  assert.equal(service.documents.get("prefs/optin").coins, 30);
  assert.equal(service.documents.get("prefs/viewer").coins, 40);
});

test("same sender waits for both claim and 24 hours, even if the message is dismissed", async () => {
  const service = encouragementFixture();
  const praise = request({ username: "optin", kind: "praise" });
  const receiver = data => ({ auth: { uid: "optin" }, data });
  await service.sendStudyEncouragement.run(praise);
  await assert.rejects(service.sendStudyEncouragement.run(praise), /unclaimed gift/);
  const old = service.documents.get("study_encouragement/optin").messages[0];
  old.sentAt -= 8 * 86400000;
  await assert.rejects(service.sendStudyEncouragement.run(praise), /unclaimed gift/);
  await service.updateStudyEncouragement.run(receiver({ claimId: old.id }));
  await service.sendStudyEncouragement.run(praise);
  const fresh = service.documents.get("study_encouragement/optin").messages[0];
  await service.updateStudyEncouragement.run(receiver({ claimId: fresh.id }));
  await service.updateStudyEncouragement.run(receiver({ dismissId: fresh.id }));
  await assert.rejects(service.sendStudyEncouragement.run(praise), /once every 24 hours/);
});

test("both actions require an active eligible friendship", async () => {
  const praise = request({ username: "optin", kind: "praise" });
  const nudge = request({ username: "optin", kind: "nudge" });
  for (const changes of [
    docs => { docs.get("friend_connections/optin__viewer").status = "pending"; },
    docs => docs.set("launch_blocks/optin/blocked/viewer", {}),
    docs => docs.set("launch_blocks/viewer/blocked/optin", {}),
    docs => docs.set("accountDeletionLocks/optin", {}),
    docs => { docs.get("launch_accounts/optin").termsVersion = 0; },
  ]) {
    const service = encouragementFixture();
    changes(service.documents);
    for (const action of [praise, nudge]) {
      await assert.rejects(service.sendStudyEncouragement.run(action), { code: "permission-denied" });
    }
  }
});

test("Nudges notify privately, support dismissal, and ignore the old opt-out without changing wallets", async () => {
  const service = encouragementFixture();
  const owner = data => ({ auth: { uid: "optin" }, data });
  const nudge = request({ username: "optin", kind: "nudge" });
  service.documents.set("study_encouragement/optin", { nudgesEnabled: false });
  await assert.rejects(service.updateStudyEncouragement.run(owner({ nudgesEnabled: false })), { code: "invalid-argument" });
  assert.deepEqual(await service.sendStudyEncouragement.run(nudge), { ok: true, coinsAwarded: 0 });
  const { messages } = await service.getStudyEncouragement.run(owner({}));
  assert.equal(messages[0].kind, "nudge");
  await service.updateStudyEncouragement.run(owner({ dismissId: messages[0].id }));
  assert.deepEqual((await service.getStudyEncouragement.run(owner({}))).messages, []);
  await assert.rejects(service.sendStudyEncouragement.run(nudge), /already received a Nudge/);
  assert.equal(service.documents.get("prefs/optin").coins, 10);
  assert.equal(service.documents.get("prefs/viewer").coins, 40);
});

test("blocking a sender hides their existing message", async () => {
  const service = encouragementFixture();
  await service.sendStudyEncouragement.run(request({ username: "optin", kind: "nudge" }));
  service.documents.set("launch_blocks/optin/blocked/viewer", {});
  assert.deepEqual((await service.getStudyEncouragement.run({ auth: { uid: "optin" } })).messages, []);
});
