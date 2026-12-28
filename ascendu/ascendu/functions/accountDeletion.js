const { createHash, randomBytes } = require("node:crypto");
const { FieldPath, FieldValue } = require("firebase-admin/firestore");
const { HttpsError, onCall } = require("firebase-functions/v2/https");
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { defineString } = require("firebase-functions/params");
const { cleanupPage } = require("./accountDeletionCleanup");
const { hasAnalyticsIds } = require("./accountDeletionVendors.cjs");

const storageBucketName = defineString("LUMORA_DELETION_STORAGE_BUCKET", {
  description: "Storage bucket configured as VITE_FIREBASE_STORAGE_BUCKET for this Lumora environment",
});
const DAY = 86_400_000;
const PAGE_SIZE = 30;
const WORKER_TIMEOUT = 540;
const RECEIPT = /^[a-f0-9]{64}$/;
const receiptKey = receipt => createHash("sha256").update(receipt).digest("hex");
const authMissing = error => error.code === "auth/user-not-found";

function deletionLock(db, uid) {
  return db.collection("accountDeletionLocks").doc(uid);
}

async function assertAccountActive(db, uid, transaction) {
  if (typeof uid !== "string" || !uid || uid.includes("/")) {
    throw new HttpsError("failed-precondition", "This Lumora account is unavailable.");
  }
  const ref = deletionLock(db, uid);
  if ((await (transaction ? transaction.get(ref) : ref.get())).exists) {
    throw new HttpsError("failed-precondition", "This Lumora account is being deleted.");
  }
}

function authenticatedRecently(request) {
  const identity = request.auth;
  if (!identity) throw new HttpsError("unauthenticated", "Sign in to verify your account.");
  const now = Math.floor(Date.now() / 1000);
  const authTime = identity.token.auth_time;
  if (!Number.isInteger(authTime) || authTime < now - 300 || authTime > now + 30) {
    throw new HttpsError("failed-precondition", "Verify your sign-in again to continue.");
  }
  return identity.uid;
}

async function acceptRequest(db, auth, uid, receipt) {
  const job = db.collection("accountDeletionJobs").doc(uid);
  const existing = (await job.get()).data();
  if (existing) return existing.receipt;
  await auth.getUser(uid).catch(error => {
    if (authMissing(error)) throw new HttpsError("not-found", "This Lumora account is unavailable.");
    throw error;
  });
  return db.runTransaction(async tx => {
    const [current, lock, account] = await tx.getAll(job, deletionLock(db, uid), db.collection("launch_accounts").doc(uid));
    if (current.exists) return current.data().receipt;
    if (lock.exists) throw new HttpsError("failed-precondition", "This account already has a deletion request.");
    const requestedAt = Date.now();
    const analytics = account.get("analytics");
    tx.create(deletionLock(db, uid), { requestedAt, vendorErasureTracked:hasAnalyticsIds(analytics) });
    tx.create(job, { receipt, requestedAt, retryAfter: requestedAt,
      ...(hasAnalyticsIds(analytics) ? {analytics} : {}),
    });
    tx.create(db.collection("accountDeletionReceipts").doc(receiptKey(receipt)), { status: "requested" });
    return receipt;
  });
}

async function suspendAccount(auth, uid) {
  try {
    await auth.updateUser(uid, { disabled: true });
    await auth.revokeRefreshTokens(uid);
  } catch (error) {
    if (!authMissing(error)) throw error;
  }
}

function createAccountDeletion(db, auth, storage) {
  async function runJob(job) {
    const now = Date.now();
    const lease = await db.runTransaction(async tx => {
      const current = (await tx.get(job)).data();
      if (!current || current.retryAfter > now) return null;
      const retryAfter = now + (WORKER_TIMEOUT + 30) * 1000;
      tx.update(job, { retryAfter });
      return { ...current, retryAfter };
    });
    if (!lease) return;
    const uid = job.id;
    try {
      await suspendAccount(auth, uid);
      const name = storageBucketName.value();
      if (!name || !/^[a-z0-9][a-z0-9._-]+$/.test(name)) throw new Error("Missing deletion Storage bucket");
      const bucket = storage.bucket(name);
      let state = lease;
      const deadline = now + 180_000;
      while (Date.now() < deadline) {
        const progress = await cleanupPage({ db, bucket, uid, state, pageSize: PAGE_SIZE });
        if (progress.done) {
          state = { ...state, done: true };
          break;
        }
        await job.update(progress);
        state = { ...state, ...progress };
      }
      if (!state.done) {
        await job.update({ retryAfter: Date.now() });
        return;
      }

      // Keep aliases reserved until all shared and personal data has been removed.
      // Auth deletion and this final transaction can each be retried after interruption.
      await auth.deleteUser(uid).catch(error => { if (!authMissing(error)) throw error; });
      const mappings = await db.collection("usernames").where("uid", "==", uid).get();
      const writer = db.bulkWriter();
      const removals = mappings.docs.map(mapping => writer.delete(mapping.ref, { lastUpdateTime: mapping.updateTime }));
      await Promise.all([writer.close(), ...removals]);
      if (!(await db.collection("usernames").where("uid", "==", uid).limit(1).get()).empty) {
        throw new Error("Username mappings are still present");
      }
      const batch = db.batch();
      const receiptId = receiptKey(lease.receipt);
      const postHog = hasAnalyticsIds(lease.analytics);
      const revenueCat = process.env.FUNCTIONS_EMULATOR !== "true" || Boolean(process.env.LUMORA_REVENUECAT_PROJECT_ID);
      const vendorPending = postHog || revenueCat;
      batch.set(db.collection("accountDeletionReceipts").doc(receiptId), {
        status: "completed", vendorStatus:vendorPending ? "pending" : "completed",
        ...(!vendorPending ? {expiresAt:Date.now()+30*DAY} : {}),
      });
      if (vendorPending) {
        batch.create(db.collection("accountDeletionVendorJobs").doc(uid), {
          receiptId, requestedAt:lease.requestedAt, retryAfter:Date.now(),
          revenueCat:revenueCat ? "pending" : "complete",
          postHog:postHog ? "pending" : "complete",
          ...(postHog ? {analytics:lease.analytics} : {}),
        });
      }
      // Existing ID tokens can remain valid until expiry even after Auth deletion.
      batch.set(deletionLock(db, uid), { expiresAt: Date.now() + DAY }, {merge:true});
      batch.delete(job);
      await batch.commit();
    } catch (error) {
      // Logs are deliberately limited to a job phase and an error code.
      console.error("Lumora deletion cleanup will retry", { code: error.code || "cleanup-failed" });
      await job.update({ retryAfter: Date.now() + 5 * 60_000 });
    }
  }

  return {
    requestAccountDeletion: onCall(async request => {
      const uid = authenticatedRecently(request);
      const receipt = request.data?.receipt;
      if (request.data?.confirmed !== true || typeof receipt !== "string" || !RECEIPT.test(receipt)) {
        throw new HttpsError("invalid-argument", "Confirm account deletion to continue.");
      }
      return { receipt: await acceptRequest(db, auth, uid, receipt) };
    }),
    requestVerifiedAccountDeletion: onCall(async request => {
      const agent = authenticatedRecently(request);
      await assertAccountActive(db, agent);
      if ((await db.collection("roles").doc(agent).get()).data()?.privacyAdmin !== true) {
        throw new HttpsError("permission-denied", "This action requires the Lumora privacy role.");
      }
      const uid = request.data?.uid;
      if (request.data?.ownershipVerified !== true || typeof uid !== "string" || !uid || uid.length > 128 || uid.includes("/")) {
        throw new HttpsError("invalid-argument", "Verify the account owner's identity before submitting.");
      }
      return { receipt: await acceptRequest(db, auth, uid, randomBytes(32).toString("hex")) };
    }),
    accountDeletionStatus: onCall(async request => {
      const receipt = request.data?.receipt;
      if (typeof receipt !== "string" || !RECEIPT.test(receipt)) return { status: "unavailable" };
      const entry = (await db.collection("accountDeletionReceipts").doc(receiptKey(receipt)).get()).data();
      if (!entry || (entry.expiresAt && entry.expiresAt <= Date.now())) return {status:"unavailable"};
      return {status:entry.status, ...(entry.vendorStatus ? {vendorStatus:entry.vendorStatus} : {})};
    }),
    startAccountDeletion: onDocumentCreated({
      document: "accountDeletionJobs/{uid}", retry: true, timeoutSeconds: WORKER_TIMEOUT,
    }, event => runJob(event.data.ref)),
    resumeAccountDeletions: onSchedule({
      schedule: "every 5 minutes", timeoutSeconds: WORKER_TIMEOUT,
    }, async () => {
      const now = Date.now();
      const overdue = await db.collection("accountDeletionJobs").where("requestedAt", "<=", now - 6 * DAY).limit(1).get();
      if (!overdue.empty) console.error("At least one Lumora deletion request needs operator attention");
      const jobs = await db.collection("accountDeletionJobs").where("retryAfter", "<=", now).limit(5).get();
      await Promise.all(jobs.docs.map(job => runJob(job.ref)));
      for (const name of ["accountDeletionLocks", "accountDeletionReceipts"]) {
        const expired = await db.collection(name).where("expiresAt", "<=", Date.now())
          .orderBy("expiresAt").orderBy(FieldPath.documentId()).limit(200).get();
        const batch = db.batch();
        for (const doc of expired.docs) batch.delete(doc.ref, { lastUpdateTime: doc.updateTime });
        await batch.commit();
      }
    }),
  };
}

module.exports = { createAccountDeletion, deletionLock, assertAccountActive, authenticatedRecently, receiptKey };
