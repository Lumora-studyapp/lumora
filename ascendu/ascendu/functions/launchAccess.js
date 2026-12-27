const { HttpsError, onCall } = require("firebase-functions/v2/https");
const { assertAccountActive } = require("./accountDeletion");
const { readRevenueCatPremium } = require("./revenueCat.cjs");
const { createCommunityBoard } = require("./communityBoard.cjs");
const { TERMS_VERSION, createGlobalBoard } = require("./globalBoard.cjs");
const { isAgeEligible, eligibilityForAgeInput } = require("./accountEligibility.cjs");
const canonical = value => String(value ?? "").trim().normalize("NFC").toLowerCase();

async function launchIdentity(db, request, community = false, reader = db) {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "Sign in to continue.");
  await assertAccountActive(db, uid, reader === db ? undefined : reader);
  const accountRef = db.collection("launch_accounts").doc(uid);
  const mappings = db.collection("usernames").where("uid", "==", uid).limit(1);
  const [snapshot, mapping] = await (reader === db
    ? Promise.all([accountRef.get(), mappings.get()])
    : Promise.all([reader.get(accountRef), reader.get(mappings)]));
  const account = snapshot.data();
  if (!account?.eligible || mapping.empty || (community && account.termsVersion !== TERMS_VERSION)) {
    throw new HttpsError("failed-precondition", community ? "Accept the Lumora community rules first." : "Complete your account setup first.");
  }
  if (community && account.communitySuspended) throw new HttpsError("permission-denied", "Community access is suspended.");
  return { uid, username: mapping.docs[0].id, account };
}

function createLaunchAccess(db, readPremium = readRevenueCatPremium) {
  const accounts = db.collection("launch_accounts");
  const reports = db.collection("launch_reports");
  const identify = (request, community, reader) => launchIdentity(db, request, community, reader);
  const board = createGlobalBoard(db, HttpsError, identify);
  const community = createCommunityBoard(db, HttpsError, identify, readPremium);

  return {
    ...Object.fromEntries(Object.entries(board).map(([name, handler]) => [name, onCall(handler)])),
    ...Object.fromEntries(Object.entries(community).map(([name, handler]) =>
      [name, ["updateLaunchGroup", "respondLaunchFriendRequest"].includes(name) ? onCall({ secrets: ["LUMORA_REVENUECAT_SECRET_KEY"] }, handler) : onCall(handler)])),
    claimLaunchUsername: onCall(async request => {
      const username = canonical(request.data?.username);
      const uid = request.auth?.uid;
      if (!uid) throw new HttpsError("unauthenticated", "Sign in to choose a username.");
      if (!/^[a-z0-9_]{2,20}$/.test(username) || /(?:fuck|shit|bitch|nigg|cunt)/.test(username)) {
        throw new HttpsError("invalid-argument", "Choose a username with 2–20 letters, numbers, or underscores.");
      }
      return db.runTransaction(async tx => {
        await assertAccountActive(db, uid, tx);
        const collection = db.collection("usernames");
        const [account, previous, reserved] = await Promise.all([
          tx.get(accounts.doc(uid)), tx.get(collection.where("uid", "==", uid).limit(1)), tx.get(collection.doc(username)),
        ]);
        if (!account.data()?.eligible) throw new HttpsError("failed-precondition", "Complete the age check first.");
        if (!previous.empty) return { ok: true, username: previous.docs[0].id };
        if (reserved.exists) throw new HttpsError("already-exists", "That username is already taken.");
        tx.create(reserved.ref, { uid, email: request.auth.token.email || null, displayName: username, createdAt: Date.now(), authVersion: 3 });
        return { ok: true, username };
      });
    }),

    confirmLaunchAge: onCall(async request => {
      const uid = request.auth?.uid;
      if (!uid) throw new HttpsError("unauthenticated", "Sign in to continue.");
      const eligibility = eligibilityForAgeInput(request.data);
      if (!eligibility.eligible) throw new HttpsError("failed-precondition", "This account cannot continue. You can still request account deletion or contact support.");
      await db.runTransaction(async tx => {
        await assertAccountActive(db, uid, tx);
        const ref = accounts.doc(uid);
        const previous = await tx.get(ref);
        if (previous.get('eligible') === true) return;
        tx.set(ref, { eligible: true, ...(typeof previous.get('adsAdultEligible') === 'boolean' ? {} : {
          adsAdultEligible:eligibility.adsAdultEligible, adsAgeCheckedAt:Date.now(),
        }) }, { merge: true });
      });
      return { ok: true };
    }),

    reviewLaunchReport: onCall(async request => {
      const { id, action } = request.data || {};
      const uid = request.auth?.uid;
      if (!uid || !/^[\w-]{1,320}$/.test(id || "") || !["dismiss", "suspend"].includes(action)) {
        throw new HttpsError("invalid-argument", "Choose a report and a moderation action.");
      }
      await db.runTransaction(async tx => {
        await assertAccountActive(db, uid, tx);
        if ((await tx.get(db.collection("roles").doc(uid))).data()?.communityModerator !== true) {
          throw new HttpsError("permission-denied", "Community moderation access is required.");
        }
        const ref = reports.doc(id);
        const report = (await tx.get(ref)).data();
        if (!report || report.status !== "open") throw new HttpsError("failed-precondition", "This report has already been resolved.");
        if (action === "suspend") tx.update(accounts.doc(report.targetUid), { communitySuspended: true });
        tx.update(ref, { status: action === "suspend" ? "suspended" : "dismissed", reviewedBy: uid, reviewedAt: Date.now() });
      });
      return { ok: true };
    }),


  };
}

module.exports = { createLaunchAccess, launchIdentity, isAgeEligible };
