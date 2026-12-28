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

test("global ranks show only authorized opt-in totals and merge legacy name variants", async () => {
  const service = fixture();
  const { rows } = await service.getLaunchGlobalBoard.run(request({ view: "weekly" }));
  assert.deepEqual(rows, [{ username: "optin", totalSecs: 750, sessions: 2 }]);
  const allTime = await service.getLaunchGlobalBoard.run(request({ view: "allTime" }));
  assert.equal(allTime.rows[0].totalSecs, 1000);
  const past = await service.getLaunchGlobalBoard.run(request({ view: "past", weekKey: "2000-W01" }));
  assert.equal(past.rows[0].totalSecs, 400);
});

test("participation is reversible without deleting study totals", async () => {
  const service = fixture();
  await service.setLaunchGlobalRanking.run(request({ enabled: true }));
  const joined = await service.getLaunchGlobalBoard.run(request({ view: "weekly" }));
  assert.deepEqual(joined.rows.map(row => row.username), ["optin", "viewer"]);
  await service.setLaunchGlobalRanking.run(request({ enabled: false }));
  const left = await service.getLaunchGlobalBoard.run(request({ view: "weekly" }));
  assert.deepEqual(left.rows.map(row => row.username), ["optin"]);
});

test("global and group ranks share only character fields with permitted viewers", async () => {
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
  const global = await service.getLaunchGlobalBoard.run(request({ view: "weekly" }));
  assert.deepEqual(global.rows, [expected]);
  const group = await service.getLaunchGroupBoard.run(request({ groupId: "test-group", view: "weekly", weekKey: getStudyWeekKey() }));
  assert.deepEqual(group.rows.map(row => row.username), ["optin", "viewer"]);
  assert.deepEqual(group.rows[0], { ...expected, subjects: {} });
});

test("global ranks require community access and a valid period", async () => {
  const service = fixture();
  await assert.rejects(service.getLaunchGlobalBoard.run({ data: { view: "weekly" } }), { code: "unauthenticated" });
  await assert.rejects(service.getLaunchGlobalBoard.run(request({ view: "past", weekKey: getStudyWeekKey() })), { code: "invalid-argument" });
  delete service.documents.get("launch_accounts/viewer").termsVersion;
  await assert.rejects(service.getLaunchGlobalBoard.run(request({ view: "weekly" })), { code: "failed-precondition" });
});

test("the account API accepts terms and loads rankings through the same privacy checks", async () => {
  const { resolveAccount } = await import("../../server/account.js");
  const { db, documents } = fixture();
  const call = (action, data = {}) => resolveAccount(db, { uid: "viewer" }, { action, ...data });
  documents.get("launch_accounts/viewer").termsVersion = 0;
  await assert.rejects(call("getLaunchGlobalBoard", { view: "weekly" }), { status: 409 });
  await assert.rejects(call("acceptCommunityTerms", { version: 0 }), { status: 400 });
  await call("acceptCommunityTerms", { version: 1 });
  const firstCode = documents.get("launch_accounts/viewer").friendCode;
  await call("acceptCommunityTerms", { version: 1 });
  assert.match(firstCode, /^[A-F0-9]{20}$/);
  assert.equal(documents.get("launch_accounts/viewer").friendCode, firstCode);
  assert.deepEqual((await call("getLaunchGlobalBoard", { view: "weekly" })).rows.map(row => row.username), ["optin"]);
  await call("setLaunchGlobalRanking", { enabled: true });
  assert.deepEqual((await call("getLaunchGlobalBoard", { view: "weekly" })).rows.map(row => row.username), ["optin", "viewer"]);
  documents.get("launch_accounts/viewer").communitySuspended = true;
  await assert.rejects(call("getLaunchGlobalBoard", { view: "weekly" }), { status: 403 });
  await assert.rejects(call("acceptCommunityTerms", { version: 1 }), { status: 403 });
  await call("setLaunchGlobalRanking", { enabled: false });
  documents.set("accountDeletionLocks/viewer", {});
  await assert.rejects(call("getLaunchGlobalBoard", { view: "weekly" }), { status: 403 });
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
  const {rows} = await service.getLaunchGlobalBoard.run(request({view:"weekly"}));
  assert.deepEqual(rows, []);
});

test("global report checks opt-in and deletion even without a friendship", async () => {
  const {resolveAccount} = await import("../../server/account.js");
  const {db, documents} = fixture();
  const report = username => resolveAccount(db,{uid:"viewer"},
    {action:"launchUserSafety",operation:"report",source:"global",reason:"other",username});
  assert.equal((await report("optin")).ok,true);
  await assert.rejects(report("private"),error=>error.status===403);
  await assert.rejects(report("deleting"),error=>error.status===404);
  assert.equal([...documents.keys()].filter(key=>key.startsWith("launch_reports/")).length,1);
});
