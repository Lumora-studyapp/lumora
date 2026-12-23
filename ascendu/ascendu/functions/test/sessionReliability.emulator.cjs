const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { setTimeout: delay } = require("node:timers/promises");
const { test } = require("node:test");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");

const projectId = "demo-lumora-preview";
const functionsHost = process.env.LUMORA_TEST_FUNCTIONS_HOST;
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const storeHost = process.env.FIRESTORE_EMULATOR_HOST;
assert.equal(process.env.GCLOUD_PROJECT, projectId, "Use the local preview project");
for (const host of [functionsHost, authHost, storeHost, process.env.FIREBASE_STORAGE_EMULATOR_HOST]) {
  assert.match(host || "", /^(?:127\.0\.0\.1|localhost):\d+$/, "All services must target local emulators");
}

const app = initializeApp({ projectId, storageBucket: projectId + ".appspot.com" });
const auth = getAuth(app);
const db = getFirestore(app);
const username = "phase1_" + randomBytes(5).toString("hex");
const password = "local-test-only-123!";
const email = username + "@lumora.test";
const history = db.doc("history/" + username);
const prefs = db.doc("prefs/" + username);
const allTime = db.doc("leaderboard_alltime/data");
let token;

async function call(name, data, idToken = token) {
  const response = await fetch("http://" + functionsHost + "/" + projectId + "/us-central1/" + name, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(idToken ? { authorization: "Bearer " + idToken } : {}),
    },
    body: JSON.stringify({ data }),
    signal: AbortSignal.timeout(30000),
  });
  const result = await response.json();
  return { httpStatus: response.status, ...result };
}

// Use a controlled RevenueCat response with the real Firestore transaction.
const {saveLaunchSession: premiumSave} = require("../launchSessions").createLaunchSessions(db, async () => ({active:true}));
async function savePremium(entry) {
  const decoded=await auth.verifyIdToken(token);
  try {
    return {result:await premiumSave.run({auth:{uid:decoded.uid,token:decoded},data:{entry}})};
  } catch (error) {
    return {error:{status:String(error.code).toUpperCase().replaceAll("-","_"),message:error.message}};
  }
}

async function fixture() {
  const user = await auth.createUser({ email, password });
  await Promise.all([
    db.doc("usernames/" + username).set({ uid: user.uid, email, displayName: username }),
    db.doc("launch_accounts/" + user.uid).set({ eligible: true, termsVersion: 1 }),
  ]);
  const response = await fetch("http://" + authHost + "/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const result = await response.json();
  assert.equal(response.status, 200);
  token = result.idToken;
  assert.ok(token);
}

const partRows = async () => (await history.collection("sessionParts").get()).docs.map(row => row.data()).sort((a, b) => a.startTs - b.startTs);
const savedRows = async () => (await history.get()).data()?.sessions || [];
const balance = async () => (await prefs.get()).data()?.coins || 0;
const board = async () => (await allTime.get()).data()?.[username];

test("long Pomodoro saves atomically, preserves its one-second tail and reconciles a duplicate request", { timeout: 120000 }, async () => {
  await fixture();
  const total = 6 * 3600 + 1;
  const endTs = Date.now() - 60000;
  const entry = {
    sessionId: "phase1-long-" + randomBytes(5).toString("hex"),
    subject: "math",
    secs: total,
    startTs: endTs - (total + 1200) * 1000,
    endTs,
    mode: "timer",
    timerMode: "pomodoro",
    plannedRounds: 4,
    completedRounds: 3,
    focusLengthMinutes: 120,
    breakLengthMinutes: 5,
    taskId: "phase1-task",
    taskTitle: "Practice mathematics",
    subjectSegments: [{ subject: "math", secs: 21600 }, { subject: "english", secs: 1 }],
  };
  assert.equal((await call("saveLaunchSession", { entry }, null)).error.status, "UNAUTHENTICATED");
  const invalidStandard = await call("saveLaunchSession", { entry: { ...entry, timerMode: "standard" } });
  assert.match(invalidStandard.error.status, /^(UNAVAILABLE|FAILED_PRECONDITION)$/);
  const invalidShort = await call("saveLaunchSession", { entry: { ...entry, secs: 299, subjectSegments: [] } });
  assert.equal(invalidShort.error.status, "INVALID_ARGUMENT");
  const writes = await Promise.all([savePremium(entry), savePremium(entry)]);
  assert.ok(writes.every(write => write.result?.ok), JSON.stringify(writes));
  assert.equal(writes.filter(write => write.result.alreadySaved === true).length, 1);
  assert.equal(await balance(), Math.floor(total / 60));
  const rows = await savedRows();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].sessionId, entry.sessionId);
  assert.equal(rows[0].secs, total);
  assert.equal(rows[0].taskId, entry.taskId);
  const parts = await partRows();
  assert.equal(parts.length, 2);
  assert.deepEqual(parts.map(part => part.secs), [21600, 1]);
  assert.ok(parts.every(part => part.logicalSessionId === entry.sessionId));
  assert.equal(parts[0].startTs, entry.startTs);
  assert.equal(parts[0].endTs, parts[1].startTs);
  assert.equal(parts[1].endTs, entry.endTs);
  assert.equal(parts.flatMap(part => part.subjectSegments).reduce((sum, part) => sum + part.secs, 0), total);
  const all = await board();
  assert.equal(all.totalSecs, total);
  assert.equal(all.sessions, 1);
  assert.equal(all.subjects.math, 21600);
  assert.equal(all.subjects.english, 1);

  // A duplicated or changed payload must never credit a second overlapping session.
  const overlap = await savePremium({ ...entry, sessionId: entry.sessionId + "-overlap" });
  assert.equal(overlap.error.status, "FAILED_PRECONDITION");
  const receipt = await call("saveLaunchSession", { entry });
  assert.equal(receipt.result.alreadySaved, true);
  assert.equal(await balance(), Math.floor(total / 60));

  // Physical part records are server-controlled even for their owner.
  const partUrl = "http://" + storeHost + "/v1/projects/" + projectId + "/databases/(default)/documents/history/" + username +
    "/sessionParts/" + parts[0].sessionId;
  const blocked = await fetch(partUrl, {
    method: "PATCH",
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ fields: { secs: { integerValue: "999999" } } }),
  });
  assert.equal(blocked.status, 403);

  // Edits change the canonical projection, coins and board together. The
  // server-only parts retain the original credited record as a receipt.
  const reduced = await call("editLaunchSession", { ts: entry.startTs, secs: 21599 });
  assert.ok(reduced.result?.ok, JSON.stringify(reduced));
  assert.equal((await savedRows())[0].secs, 21599);
  assert.equal((await partRows()).length, 2);
  assert.equal(await balance(), Math.floor(21599 / 60));
  assert.equal((await board()).totalSecs, 21599);
  assert.equal((await board()).sessions, 1);
  assert.equal((await call("saveLaunchSession", { entry })).result.alreadySaved, true);
  assert.equal(await balance(), Math.floor(21599 / 60));

  const removed = await call("editLaunchSession", { ts: entry.startTs, secs: 0 });
  assert.ok(removed.result?.removed);
  assert.equal((await savedRows()).length, 0);
  assert.equal(await balance(), 0);
  assert.equal((await board()).totalSecs, 0);
  assert.equal((await board()).sessions, 0);
  assert.equal((await call("saveLaunchSession", { entry })).result.alreadySaved, true);
  assert.equal((await savedRows()).length, 0);
  assert.equal(await balance(), 0);

  // Exercise the actual weekly leaderboard transaction near the last Sunday/
  // Monday boundary whenever the full interval fits the seven-day sync window.
  const { getStudyWeek, getStudyWeekKey } = require("../studyWeek");
  const now = Date.now();
  const boundary = getStudyWeek(now).start.getTime();
  if (boundary + 600000 < now && boundary - 600000 >= now - 7 * 86400000) {
    const cross = {
      sessionId: entry.sessionId + "-weekly", subject: "math", secs: 1200,
      startTs: boundary - 600000, endTs: boundary + 600000,
      mode: "timer", timerMode: "standard",
    };
    assert.ok((await call("saveLaunchSession", { entry: cross })).result?.ok);
    const oldKey = getStudyWeekKey(cross.startTs);
    const newKey = getStudyWeekKey(cross.endTs);
    assert.notEqual(oldKey, newKey);
    const weekRow = async key => (await db.doc("leaderboard_weekly/" + key).get()).data()[username];
    assert.deepEqual(await weekRow(oldKey), { totalSecs: 600, sessions: 1, subjects: { math: 600 } });
    assert.deepEqual(await weekRow(newKey), { totalSecs: 600, sessions: 0, subjects: { math: 600 } });
    assert.equal(await balance(), 20);
    assert.ok((await call("editLaunchSession", { ts: cross.startTs, secs: 0 })).result?.removed);
    assert.equal(await balance(), 0);
    assert.equal((await weekRow(oldKey)).totalSecs, 0);
    assert.equal((await weekRow(newKey)).totalSecs, 0);
  }
  // Re-create a real segmented record, then verify account deletion also
  // deletes its server-only physical records and prevents stale replays.
  const next = {
    ...entry, sessionId: entry.sessionId + "-second", secs: 86400,
    startTs: endTs - (86400 + 7 * 300) * 1000, plannedRounds: 8,
    completedRounds: 8, focusLengthMinutes: 180, subjectSegments: [],
  };
  assert.ok((await savePremium(next)).result?.ok);
  const finalParts = (await partRows()).filter(part => part.logicalSessionId === next.sessionId);
  assert.deepEqual(finalParts.map(part => part.secs), [21600, 21600, 21600, 21600]);
  assert.equal((await savedRows()).length, 1);
  assert.equal(await balance(), 1440);
  assert.equal((await board()).totalSecs, 86400);
  assert.equal((await board()).sessions, 1);
  const deletionReceipt = randomBytes(32).toString("hex");
  const deletion = await call("requestAccountDeletion", { confirmed: true, receipt: deletionReceipt });
  assert.equal(deletion.result?.receipt, deletionReceipt, JSON.stringify(deletion));
  let status;
  for (let attempt = 0; attempt < 90; attempt++) {
    status = (await call("accountDeletionStatus", { receipt: deletionReceipt }, null)).result?.status;
    if (status === "completed") break;
    await delay(350);
  }
  assert.equal(status, "completed");
  assert.equal((await history.get()).exists, false);
  assert.equal((await partRows()).length, 0);
  assert.equal((await history.collection("sessionReceipts").get()).size, 0);
  assert.equal((await prefs.get()).exists, false);
  assert.ok((await call("saveLaunchSession", { entry: next })).error);
});

test.after(() => deleteApp(app));
