/**
 * AscendU Cloud Functions — server-side session recording.
 *
 * Why this exists: the client must not be trusted to write its own leaderboard
 * totals. This callable function is the *only* path that updates leaderboards
 * and history. It verifies the caller is authenticated, that the username they
 * claim actually belongs to their uid, and that the reported session length is
 * physically plausible (no 9-hour sessions logged in 4 seconds).
 *
 * Deploy:  firebase deploy --only functions
 * Requires: Firebase Blaze (pay-as-you-go) plan for callable functions.
 */

const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");
const { createAccountDeletion, assertAccountActive } = require("./accountDeletion");
const { createLaunchAccess, launchIdentity } = require("./launchAccess");
const { createLaunchSessions } = require("./launchSessions");
const { createLaunchEconomy } = require("./launchEconomy");
const crypto = require("node:crypto");

initializeApp();
const db = getFirestore();
Object.assign(exports, createAccountDeletion(db, getAuth(), getStorage()));
Object.assign(exports, createLaunchAccess(db));
Object.assign(exports, createLaunchSessions(db));
Object.assign(exports, createLaunchEconomy(db));

const RECOVERY_QUESTIONS = new Set([
  "What was the name of your first pet?",
  "What primary school did you go to?",
  "What's your favourite subject?",
  "What city were you born in?",
  "What's your mother's maiden name?",
]);

function normalizeUsername(value) {
  return String(value || "").trim().normalize("NFC").toLowerCase();
}

function validateUsername(value) {
  const username = normalizeUsername(value);
  if (username.length < 2 || username.length > 20 || !/^[a-z0-9_]+$/.test(username)) {
    throw new HttpsError("invalid-argument", "Usernames use 2-20 letters, numbers, or underscores.");
  }
  return username;
}

function validatePassword(value) {
  const password = String(value || "");
  if (password.length < 6 || password.length > 128) {
    throw new HttpsError("invalid-argument", "Password must be 6-128 characters.");
  }
  return password;
}

function recoveryHash(uid, username, answer) {
  return crypto.scryptSync(
    String(answer || "").trim().normalize("NFC").toLowerCase(),
    `lumora:${uid}:${username}`,
    32,
  ).toString("hex");
}

function safeHashEqual(left, right) {
  const a = Buffer.from(String(left || ""), "hex");
  const b = Buffer.from(String(right || ""), "hex");
  return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
}

async function verifyFirebasePassword(email, password, apiKey) {
  if (!apiKey || typeof apiKey !== "string" || apiKey.length > 256) {
    throw new HttpsError("failed-precondition", "Lumora's Firebase API key is not configured.");
  }
  const emulator = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const base = /^(127\.0\.0\.1|localhost):\d+$/.test(emulator || "")
    ? `http://${emulator}/identitytoolkit.googleapis.com` : "https://identitytoolkit.googleapis.com";
  const response = await fetch(`${base}/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.localId) {
    throw new HttpsError("unauthenticated", "Wrong username or password.");
  }
  return result.localId;
}

/**
 * Username-first authentication bridge.
 *
 * StudyGrove's screen doubles as sign-in and account creation. Lumora keeps
 * that UX for existing accounts. New accounts start with email or a provider.
 */
exports.authenticateUsername = onCall(async (request) => {
  const username = validateUsername(request.data?.username);
  const password = validatePassword(request.data?.password);
  const usernameRef = db.collection("usernames").doc(username);
  const usernameSnap = await usernameRef.get();

  if (usernameSnap.exists) {
    const account = usernameSnap.data() || {};
    if (!account.uid) {
      throw new HttpsError("failed-precondition", "This Lumora account needs an administrator to repair its login mapping.");
    }
    await assertAccountActive(db, account.uid);
    const email = account.email || (await getAuth().getUser(account.uid)).email;
    if (!email) throw new HttpsError("unauthenticated", "Wrong username or password.");
    const verifiedUid = await verifyFirebasePassword(email, password, request.data?.firebaseApiKey);
    if (verifiedUid !== account.uid) {
      throw new HttpsError("permission-denied", "The username mapping does not match this account.");
    }
    await assertAccountActive(db, account.uid);
    return { ok: true, username, customToken: await getAuth().createCustomToken(account.uid) };
  }

  throw new HttpsError("unauthenticated", "Wrong username or password.");
});

exports.getRecoveryQuestion = onCall(async (request) => {
  const username = validateUsername(request.data?.username);
  const usernameSnap = await db.collection("usernames").doc(username).get();
  if (!usernameSnap.exists) throw new HttpsError("not-found", "No account with that username.");
  await assertAccountActive(db, usernameSnap.data()?.uid);
  const recoverySnap = await db.collection("accountRecovery").doc(username).get();
  const question = recoverySnap.data()?.question;
  if (!question) {
    throw new HttpsError("failed-precondition", "This account has no recovery question set. Existing email-based accounts should use Firebase's email reset flow.");
  }
  return { ok: true, question };
});

exports.resetUsernamePassword = onCall(async (request) => {
  const username = validateUsername(request.data?.username);
  const newPassword = validatePassword(request.data?.newPassword);
  const answer = String(request.data?.answer || "").trim();
  if (answer.length < 2 || answer.length > 120) throw new HttpsError("invalid-argument", "Enter your recovery answer.");
  const [usernameSnap, recoverySnap] = await Promise.all([
    db.collection("usernames").doc(username).get(),
    db.collection("accountRecovery").doc(username).get(),
  ]);
  if (!usernameSnap.exists) throw new HttpsError("not-found", "No account with that username.");
  const account = usernameSnap.data() || {};
  const recovery = recoverySnap.data() || {};
  const suppliedHash = recoveryHash(account.uid, username, answer);
  if (!safeHashEqual(recovery.answerHash, suppliedHash) || recovery.uid !== account.uid) {
    throw new HttpsError("permission-denied", "That answer doesn't match.");
  }
  await assertAccountActive(db, account.uid);
  await getAuth().updateUser(account.uid, { password: newPassword });
  await assertAccountActive(db, account.uid);
  return { ok: true, customToken: await getAuth().createCustomToken(account.uid) };
});

exports.setRecoveryQuestion = onCall(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "Sign in to update recovery settings.");
  const username = validateUsername(request.data?.username);
  const question = String(request.data?.question || "");
  const answer = String(request.data?.answer || "").trim();
  if (!RECOVERY_QUESTIONS.has(question) || answer.length < 2 || answer.length > 120) {
    throw new HttpsError("invalid-argument", "Choose a recovery question and provide an answer.");
  }
  const ref = db.collection("usernames").doc(username);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.uid !== uid) {
    throw new HttpsError("permission-denied", "The signed-in account does not own this username.");
  }
  const answerHash = recoveryHash(uid, username, answer);
  await db.runTransaction(async tx => {
    await assertAccountActive(db, uid, tx);
    if ((await tx.get(ref)).data()?.uid !== uid) throw new HttpsError("permission-denied", "Account mismatch.");
    tx.set(db.collection("accountRecovery").doc(username), { uid, question, answerHash, updatedAt: Date.now() }, { merge: true });
  });
  return { ok: true };
});

// Tracks how much focus time a session of a given start could plausibly contain.
// We store the session start when it begins (startSession) and check elapsed here.
const wardrobePrices = require("./wardrobe.json");

async function wardrobeOwner(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in to use the wardrobe.");
  await assertAccountActive(db, request.auth.uid);
  const username = normalizeUsername(request.data?.username);
  if (!username || username.includes("/")) throw new HttpsError("invalid-argument", "Invalid account.");
  const owner = await db.collection("usernames").doc(username).get();
  if (owner.data()?.uid !== request.auth.uid) throw new HttpsError("permission-denied", "Account mismatch.");
  return username;
}

exports.purchaseWardrobe = onCall(async request => {
  const username = await wardrobeOwner(request);
  const item = request.data.item;
  if (typeof item !== "string" || !Object.hasOwn(wardrobePrices,item)) throw new HttpsError("invalid-argument","Unknown item.");
  const ref = db.collection("prefs").doc(username);
  return db.runTransaction(async tx => {
    await assertAccountActive(db, request.auth.uid, tx);
    const prefs = (await tx.get(ref)).data() || {};
    const wardrobe = Array.isArray(prefs.wardrobe) ? prefs.wardrobe : [];
    const coins = Number.isSafeInteger(prefs.coins) ? prefs.coins : 0;
    if (wardrobe.includes(item)) return {wardrobe,coinBalance:coins};
    const coinBalance = coins - wardrobePrices[item];
    if (coinBalance < 0) throw new HttpsError("failed-precondition","You need more coins for this item.");
    const updated = [...wardrobe,item];
    tx.set(ref,{wardrobe:updated,coins:coinBalance},{merge:true});
    return {wardrobe:updated,coinBalance};
  });
});

exports.submitFeedback = onCall(require("./feedback.cjs").createSubmitFeedback({db, ErrorType: HttpsError, authorize: (request, tx) => launchIdentity(db, request, false, tx)}));

Object.assign(exports, require("./journey").createJourney(db));

exports.resumeAccountVendorErasure = require('./accountDeletionVendors.cjs').createVendorErasure(db);

// Handle legacy deletion jobs and removals outside the current deletion flow.
const { onDocumentDeleted } = require('firebase-functions/v2/firestore');
const { defineSecret } = require('firebase-functions/params');
const analyticsProjects = defineSecret('POSTHOG_ERASURE_PROJECTS');
exports.erasePostHogAccount = onDocumentDeleted({
  document:'launch_accounts/{uid}', retry:true, secrets:[analyticsProjects],
}, async event => {
  const choices=event.data?.get('analytics');
  if (!choices) return;
  const lock = await db.collection('accountDeletionLocks').doc(event.params.uid).get();
  if (lock.get('vendorErasureTracked')) return;
  await require('./analyticsDeletion.cjs').eraseAnalytics(choices,JSON.parse(analyticsProjects.value()));
});
