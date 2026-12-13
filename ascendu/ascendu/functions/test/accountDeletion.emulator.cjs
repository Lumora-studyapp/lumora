const assert = require("node:assert/strict");
const { createHash, randomBytes } = require("node:crypto");
const { setTimeout: delay } = require("node:timers/promises");
const { test } = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");

const projectId = "demo-lumora-deletion";
const storageBucket = projectId + ".appspot.com";
const endpoint = process.env.LUMORA_TEST_FUNCTIONS_HOST;
for (const name of ["FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST", "FIREBASE_STORAGE_EMULATOR_HOST", "LUMORA_TEST_FUNCTIONS_HOST"]) {
  assert.match(process.env[name] || "", /^(?:127\.0\.0\.1|localhost):[0-9]+$/, name + " must target the local emulator");
}

// The scheduled retry is also invoked in this test process, outside the Functions worker.
process.env.LUMORA_DELETION_STORAGE_BUCKET = storageBucket;
const app = initializeApp({ projectId, storageBucket });
const auth = getAuth(app);
const db = getFirestore(app);
const bucket = getStorage(app).bucket();
const password = "local-fixture-password";
const doc = path => db.doc(path);
const receipt = () => randomBytes(32).toString("hex");

async function call(name, data, token) {
  const response = await fetch(`http://${endpoint}/${projectId}/us-central1/${name}`, {
    method: "POST",
    signal: AbortSignal.timeout(25000),
    headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) },
    body: JSON.stringify({ data }),
  });
  const body = await response.text();
  try { return JSON.parse(body); } catch { throw new Error(`${name} returned HTTP ${response.status}: ${body.slice(0, 120)}`); }
}

async function tokenFor(email) {
  const host = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const response = await fetch(`http://${host}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const result = await response.json();
  assert.ok(result.idToken, JSON.stringify(result.error));
  return result.idToken;
}

async function waitForStatus(key, expected) {
  let status;
  for (let attempt = 0; attempt < 90; attempt++) {
    status = (await call("accountDeletionStatus", { receipt: key })).result;
    if (status?.status === expected) return status;
    await delay(350);
  }
  assert.equal(status?.status, expected, JSON.stringify(status));
}

async function fixtureUser(username, uid) {
  const email = username + "@users.lumora.invalid";
  await auth.createUser({ uid, email, password });
  await doc(`usernames/${username}`).set({ uid, email, displayName: username });
  await doc(`username_directory/${username}`).set({ uid, username, displayName: username });
  return { uid, token: await tokenFor(email) };
}

test("deletion receipts, stale sessions and shared data are correct after duplicate requests", { timeout: 100_000 }, async () => {
  const [owner, alpha, zeta] = await Promise.all([
    fixtureUser("owner", "delete-owner"), fixtureUser("alpha", "keep-alpha"), fixtureUser("zeta", "keep-zeta"),
  ]);
  const posts = "announcements/fixture";
  const seeded = {
    "launch_accounts/delete-owner": { eligible: true, friendCode: "LOCALCODE" },
    "launch_friend_codes/LOCALCODE": { uid: owner.uid },
    "mobile_memberships/delete-owner": { active: true, expiresAt: Date.now() + 60_000 },
    "mobile_push_test_limits/delete-owner": { availableAt: Date.now() + 60_000 },
    "mobile_push_devices/other-device": { uid: alpha.uid },
    "launch_blocks/owner/blocked/alpha": { target: "alpha" },
    "launch_reports/fixture": { reporterUid: alpha.uid, targetUid: owner.uid, status: "open" },
    "prefs/owner": { ownerUid: owner.uid, exams: [{ name: "private assessment" }] },
    "history/owner": { sessions: [{ secs: 700 }] },
    "tasks/owner/items/task": { title: "private task" },
    "presence/owner": { username: "owner", ts: 1 },
    "study_profiles/owner": { ownerUid: owner.uid, photo: true },
    "accountRecovery/owner": { uid: owner.uid, question: "fixture" },
    "friend_connections/fixture": { requesterUid: owner.uid, recipientUid: alpha.uid, userUids: [owner.uid, alpha.uid] },
    "friend_access/alpha/viewers/delete-owner": { viewerUid: owner.uid },
    "group_presence_access/owner/viewers/keep-alpha": { viewerUid: alpha.uid },
    "leaderboard_groups/team": { owner: "owner", members: ["zeta", "owner", "alpha"], inviteCode: "OLDCODE" },
    "leaderboard_groups/empty": { owner: "owner", members: ["owner"] },
    "leaderboard_group_memberships/alpha": { groupIds: ["team"] },
    "leaderboard_group_invites/OLDCODE": { groupId: "team", createdBy: "owner" },
    "leaderboard_group_invites/TARGET": { groupId: "team", createdBy: "owner", invitedUser: "zeta" },
    "leaderboard_group_invite_inboxes/zeta": { inviteIds: ["TARGET", "keep"] },
    "leaderboard_weekly/fixture": { owner: { totalSecs: 700 }, alpha: { totalSecs: 900 } },
    "leaderboard_reward_claims/fixture": { claimed: { owner: true, alpha: true } },
    "class_boards/class_week": { owner: { totalSecs: 700 }, alpha: { totalSecs: 900 } },
    "rooms/fixture": { owner: "owner", members: ["alpha", "owner"], name: "keep me" },
    [posts]: { replyCount: 2, reactionCounts: { heart: 2 }, authorUsername: "alpha" },
    [posts + "/replies/delete"]: { username: "owner", message: "private reply" },
    [posts + "/replies/delete/reactions/alpha"]: { username: "alpha", reactions: { heart: true } },
    [posts + "/replies/keep"]: { username: "alpha", message: "keep this" },
    [posts + "/reactions/owner"]: { username: "owner", reactions: { heart: true } },
    [posts + "/reactions/alpha"]: { username: "alpha", reactions: { heart: true } },
  };
  await Promise.all(Object.entries(seeded).map(([path, value]) => doc(path).set(value)));
  const deviceToken = "local-fixture:" + "x".repeat(40);
  const devicePath = "mobile_push_devices/" + createHash("sha256").update(deviceToken).digest("hex");
  assert.equal((await call("registerMobilePushDevice", { token: deviceToken, platform: "ios" }, owner.token)).result?.ok, true);
  assert.equal((await call("removeMobilePushDevice", { token: deviceToken }, alpha.token)).result?.ok, true);
  const device = await doc(devicePath).get();
  assert.equal(device.data().uid, owner.uid);
  const clientRead = await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${projectId}/databases/(default)/documents/${devicePath}`, {
    headers: { authorization: `Bearer ${owner.token}` },
  });
  assert.equal(clientRead.status, 403, await clientRead.text());
  const media = bucket.file("study_profiles/owner/photo.webp");
  await media.save(Buffer.from("fixture"));

  const key = receipt();
  assert.equal((await call("requestAccountDeletion", { confirmed: true, receipt: key })).error.status, "UNAUTHENTICATED");
  assert.equal((await call("requestVerifiedAccountDeletion", {
    ownershipVerified: true, uid: alpha.uid,
  }, zeta.token)).error.status, "PERMISSION_DENIED");

  const [first, second] = await Promise.all([
    call("requestAccountDeletion", { confirmed: true, uid: alpha.uid, receipt: key }, owner.token),
    call("requestAccountDeletion", { confirmed: true, receipt: key }, owner.token),
  ]);
  assert.equal(first.result?.receipt || second.result?.receipt, key, JSON.stringify([first, second]));
  if (first.result && second.result) assert.equal(first.result.receipt, second.result.receipt);
  assert.equal((await call("accountDeletionStatus", { receipt: receipt() })).result.status, "unavailable");

  // A token issued before deletion must be unable to restore shared data.
  const staleWrite = await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${projectId}/databases/(default)/documents/leaderboard_weekly/fixture`, {
    method: "PATCH", headers: { "content-type": "application/json", authorization: `Bearer ${owner.token}` },
    body: JSON.stringify({ fields: { recreated: { booleanValue: true } } }),
  });
  assert.equal(staleWrite.status, 403, await staleWrite.text());

  assert.deepEqual(await waitForStatus(key, "completed"), { status: "completed" });
  await assert.rejects(auth.getUser(owner.uid), { code: "auth/user-not-found" });
  assert.equal((await media.exists())[0], false);
  for (const path of ["launch_accounts/delete-owner", "launch_friend_codes/LOCALCODE", "launch_blocks/owner/blocked/alpha", "launch_reports/fixture", "usernames/owner", "username_directory/owner", "prefs/owner", "history/owner",
    "tasks/owner/items/task", "presence/owner", "study_profiles/owner", "accountRecovery/owner",
    "friend_connections/fixture", "friend_access/alpha/viewers/delete-owner", "group_presence_access/owner/viewers/keep-alpha",
    "leaderboard_group_invites/OLDCODE", "leaderboard_group_invites/TARGET", "leaderboard_groups/empty",
    posts + "/replies/delete", posts + "/replies/delete/reactions/alpha", posts + "/reactions/owner",
    devicePath, "mobile_memberships/delete-owner", "mobile_push_test_limits/delete-owner",
    `accountDeletionJobs/${owner.uid}`]) {
    assert.equal((await doc(path).get()).exists, false, path);
  }
  assert.equal((await doc("mobile_push_devices/other-device").get()).data().uid, alpha.uid);
  assert.deepEqual((await doc("leaderboard_groups/team").get()).data().members, ["zeta", "alpha"]);
  assert.equal((await doc("leaderboard_groups/team").get()).data().owner, "alpha");
  assert.deepEqual((await doc("leaderboard_group_memberships/alpha").get()).data().groupIds, ["team"]);
  assert.deepEqual((await doc("leaderboard_group_invite_inboxes/zeta").get()).data().inviteIds, ["keep"]);
  assert.deepEqual((await doc("leaderboard_weekly/fixture").get()).data(), { alpha: { totalSecs: 900 } });
  assert.deepEqual((await doc("leaderboard_reward_claims/fixture").get()).data().claimed, { alpha: true });
  assert.deepEqual((await doc("class_boards/class_week").get()).data(), { alpha: { totalSecs: 900 } });
  assert.deepEqual((await doc("rooms/fixture").get()).data(), { members: ["alpha"], name: "keep me" });
  assert.equal((await doc(posts).get()).data().replyCount, 1);
  assert.deepEqual((await doc(posts).get()).data().reactionCounts, { heart: 1 });
  assert.equal((await doc(posts + "/replies/keep").get()).data().message, "keep this");

  const fresh = await fixtureUser("owner", "fresh-owner");
  assert.equal(fresh.uid === owner.uid, false);
  assert.equal((await doc("history/owner").get()).exists, false);
  assert.equal((await doc("prefs/owner").get()).exists, false);
});

test("a verified support request resumes after a group cleanup failure", { timeout: 85000 }, async () => {
  const agent = await fixtureUser("privacy_agent", "privacy-agent");
  const owner = await fixtureUser("retry_owner", "retry-owner");
  await doc("roles/privacy-agent").set({ privacyAdmin: true });
  await doc("leaderboard_groups/retry-team").set({ owner: "retry_owner", members: ["retry_owner", "imported_peer"] });
  await doc("history/retry_owner").set({ sessions: [{ secs: 100 }] });
  const result = await call("requestVerifiedAccountDeletion", { uid: owner.uid, ownershipVerified: true }, agent.token);
  const key = result.result?.receipt;
  assert.match(key || "", /^[a-f0-9]{64}$/, JSON.stringify(result));
  const job = doc("accountDeletionJobs/retry-owner");
  let saved;
  for (let attempt = 0; attempt < 75; attempt++) {
    saved = (await job.get()).data();
    if (saved?.phase === 2 && saved.retryAfter < saved.requestedAt + 450000) break;
    await delay(350);
  }
  assert.equal(saved?.phase, 2, JSON.stringify(saved));
  assert.ok(saved.retryAfter > Date.now() && saved.retryAfter < saved.requestedAt + 450000);
  assert.deepEqual((await call("accountDeletionStatus", { receipt: key })).result, { status: "requested" });
  assert.equal((await auth.getUser(owner.uid)).disabled, true);
  await fixtureUser("imported_peer", "imported-peer");
  await job.update({ retryAfter: 0 });
  const { createAccountDeletion } = require("../accountDeletion");
  await createAccountDeletion(db, auth, getStorage(app)).resumeAccountDeletions.run();
  assert.deepEqual(await waitForStatus(key, "completed"), { status: "completed" });
  assert.equal((await doc("leaderboard_groups/retry-team").get()).data().owner, "imported_peer");
  assert.equal((await doc("history/retry_owner").get()).exists, false);
});

test("launch age, private groups, moderation and idempotent sessions", { timeout: 200000 }, async () => {
  const { createLaunchAccess } = require("../launchAccess");
  const { createLaunchSessions } = require("../launchSessions");
  const { createLaunchEconomy } = require("../launchEconomy");
  const handlers = { ...createLaunchAccess(db), ...createLaunchSessions(db), ...createLaunchEconomy(db) };
  async function launch(name, data, token) {
    const identity = await auth.verifyIdToken(token);
    try {
      return { result: await handlers[name].run({ data, auth: { uid: identity.uid, token: identity } }) };
    } catch (error) {
      if (!error.code) throw error;
      return { error: { status: error.code.replaceAll("-", "_").toUpperCase(), message: error.message } };
    }
  }
  const [owner, friend, outsider] = await Promise.all([
    fixtureUser("launch_owner", "launch-owner"),
    fixtureUser("launch_friend", "launch-friend"),
    fixtureUser("launch_outsider", "launch-outsider"),
  ]);
  assert.equal((await launch("confirmLaunchAge", { birthDate: "2020-01-01" }, owner.token)).error.status, "FAILED_PRECONDITION");
  assert.equal((await doc("launch_accounts/launch-owner").get()).exists, false);
  for (const user of [owner, friend, outsider]) {
    assert.equal((await launch("confirmLaunchAge", { birthDate: "2000-01-01" }, user.token)).result.ok, true);
    assert.deepEqual((await doc("launch_accounts/" + user.uid).get()).data(), { eligible: true });
    assert.equal((await launch("acceptCommunityTerms", { version: 1 }, user.token)).result.ok, true);
  }
  const created = await launch("updateLaunchGroup", { action: "create", label: "Focus Club" }, owner.token);
  const groupId = created.result.group.id;
  const group = (await launch("getLaunchGroups", {}, owner.token)).result.groups[0];
  const board = { groupId, view: "allTime" };
  assert.equal((await launch("getLaunchGroupBoard", board, outsider.token)).error.status, "PERMISSION_DENIED");
  assert.equal((await launch("updateLaunchGroup", { action: "join", code: group.inviteCode }, friend.token)).result.ok, true);
  assert.equal((await launch("updateLaunchGroup", { action: "delete", groupId }, friend.token)).error.status, "PERMISSION_DENIED");

  const endTs = Date.now() - 15000;
  const entry = { sessionId: "test-focus-session", subject: "math", secs: 120, startTs: endTs - 125000, endTs };
  const writes = await Promise.all([launch("saveLaunchSession", { entry }, owner.token), launch("saveLaunchSession", { entry }, owner.token)]);
  assert.equal(writes.filter(write => write.result?.alreadySaved === true).length, 1, JSON.stringify(writes));
  let rows = (await launch("getLaunchGroupBoard", board, friend.token)).result.rows;
  assert.equal(rows.find(row => row.username === "launch_owner").totalSecs, 120);
  assert.equal((await doc("prefs/launch_owner").get()).data().coins, 2);
  assert.equal((await launch("editLaunchSession", { ts: entry.startTs, secs: 60 }, owner.token)).result.ok, true);
  assert.equal((await doc("prefs/launch_owner").get()).data().coins, 1);
  const badgeClaim = await launch("updateLaunchWallet", { action: "badges", timeZone: "UTC" }, owner.token);
  assert.ok(badgeClaim.result?.newlyEarned.includes("first_tree"));
  const duplicateClaim = await launch("updateLaunchWallet", { action: "badges", timeZone: "UTC" }, owner.token);
  assert.equal(duplicateClaim.result?.reward, 0);

  const friendCode = (await doc("launch_accounts/launch-friend").get()).data().friendCode;
  assert.equal((await launch("sendLaunchFriendRequest", { code: friendCode }, owner.token)).result.ok, true);
  assert.equal((await launch("launchUserSafety", { action: "report", username: "launch_friend", reason: "harassment", groupId }, owner.token)).result.ok, true);
  assert.equal((await launch("launchUserSafety", { action: "block", username: "launch_friend", groupId }, owner.token)).result.ok, true);
  rows = (await launch("getLaunchGroupBoard", board, friend.token)).result.rows;
  assert.deepEqual(rows.map(row => row.username), ["launch_friend"]);
  assert.equal((await launch("sendLaunchFriendRequest", { code: friendCode }, owner.token)).error.status, "NOT_FOUND");
  assert.equal((await doc("friend_connections/launch-friend__launch-owner").get()).exists, false);

  const firestoreUrl = "http://" + process.env.FIRESTORE_EMULATOR_HOST +
    "/v1/projects/" + projectId + "/databases/(default)/documents/";
  assert.equal((await fetch(firestoreUrl + "usernames/launch_owner")).status, 403);
  const coinWrite = await fetch(firestoreUrl + "prefs/launch_owner?updateMask.fieldPaths=coins", {
    method: "PATCH", headers: { authorization: "Bearer " + owner.token, "content-type": "application/json" },
    body: JSON.stringify({ fields: { coins: { integerValue: "999999" } } }),
  });
  assert.equal(coinWrite.status, 403);
  for (const path of ["leaderboard_alltime/data", "leaderboard_groups/" + groupId, "usernames/launch_owner"]) {
    assert.equal((await fetch(firestoreUrl + path, { headers: { authorization: "Bearer " + outsider.token } })).status, 403, path);
  }
  const report = (await db.collection("launch_reports").where("reporterUid", "==", owner.uid).get()).docs[0];
  assert.equal((await launch("reviewLaunchReport", { id: report.id, action: "suspend" }, outsider.token)).error.status, "PERMISSION_DENIED");
  await doc("roles/launch-outsider").set({ communityModerator: true });
  assert.equal((await launch("reviewLaunchReport", { id: report.id, action: "suspend" }, outsider.token)).result.ok, true);
  assert.equal((await launch("getLaunchGroups", {}, friend.token)).error.status, "PERMISSION_DENIED");
});

test.after(() => deleteApp(app));
