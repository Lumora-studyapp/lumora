const { createHash, timingSafeEqual } = require("node:crypto");
const { onCall, onRequest, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret, defineString } = require("firebase-functions/params");
const { getMessaging } = require("firebase-admin/messaging");
const { assertAccountActive } = require("./accountDeletion");
const { launchIdentity } = require("./launchAccess");

const webhookSecret = defineSecret("LUMORA_REVENUECAT_WEBHOOK_SECRET");
const revenueCatKey = defineSecret("LUMORA_REVENUECAT_API_KEY");
const entitlementId = defineString("LUMORA_REVENUECAT_ENTITLEMENT", {
  description: "RevenueCat entitlement ID for the Lumora membership",
});

const tokenValid = value => typeof value === "string" && /^[A-Za-z0-9:_-]{32,512}$/.test(value);
const tokenId = value => createHash("sha256").update(value).digest("hex");
const firebaseUid = value => typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const validEvent = value => value && firebaseUid(value.app_user_id) && value.environment === "PRODUCTION" &&
  ["APP_STORE", "PLAY_STORE"].includes(value.store) && Number.isSafeInteger(value.event_timestamp_ms) &&
  value.event_timestamp_ms > 0 && value.event_timestamp_ms <= Date.now() + 300_000;

function secureMatch(value, expected) {
  if (!value || !expected) return false;
  const digest = input => createHash("sha256").update(input).digest();
  return timingSafeEqual(digest(value), digest(expected));
}

function membershipState(subscriber, entitlement, now = Date.now()) {
  const item = subscriber?.entitlements?.[entitlement];
  const subscription = item && subscriber.subscriptions?.[item.product_identifier];
  if (!subscription || subscription.is_sandbox !== false) return { active: false, expiresAt: null };
  const expiresAt = Math.max(Date.parse(item.expires_date) || 0, Date.parse(subscription.grace_period_expires_date) || 0);
  return { active: expiresAt > now, expiresAt: expiresAt || null };
}

function createMobileRelease(db, auth) {
  const devices = db.collection("mobile_push_devices");
  return {
    registerMobilePushDevice: onCall(async request => {
      const { token, platform, previousToken } = request.data ?? {};
      if (!tokenValid(token) || !["ios", "android"].includes(platform) ||
        (previousToken !== undefined && !tokenValid(previousToken))) {
        throw new HttpsError("invalid-argument", "Invalid device registration.");
      }
      return db.runTransaction(async tx => {
        const { uid } = await launchIdentity(db, request, false, tx);
        if (previousToken && previousToken !== token) {
          const prior = await tx.get(devices.doc(tokenId(previousToken)));
          if (prior.data()?.uid === uid) tx.delete(prior.ref);
        }
        tx.set(devices.doc(tokenId(token)), { uid, token, platform, updatedAt: Date.now() });
        return { ok: true };
      });
    }),
    removeMobilePushDevice: onCall(async request => {
      const uid = request.auth?.uid;
      if (!uid) throw new HttpsError("unauthenticated", "Sign in to continue.");
      if (!tokenValid(request.data?.token)) throw new HttpsError("invalid-argument", "Invalid device token.");
      return db.runTransaction(async tx => {
        const device = await tx.get(devices.doc(tokenId(request.data.token)));
        if (device.data()?.uid === uid) tx.delete(device.ref);
        return { ok: true };
      });
    }),
    sendMobilePushTest: onCall({ maxInstances: 2 }, async request => {
      const token = request.data?.token;
      if (!tokenValid(token)) throw new HttpsError("invalid-argument", "Invalid device token.");
      const ref = devices.doc(tokenId(token));
      const uid = await db.runTransaction(async tx => {
        const { uid } = await launchIdentity(db, request, false, tx);
        const device = await tx.get(ref);
        if (device.data()?.uid !== uid) throw new HttpsError("permission-denied", "Enable push notifications on this device first.");
        const rate = db.collection("mobile_push_test_limits").doc(uid);
        const previous = await tx.get(rate);
        const now = Date.now();
        if (previous.data()?.availableAt > now) throw new HttpsError("resource-exhausted", "Try again in 15 minutes.");
        tx.set(rate, { availableAt: now + 15 * 60 * 1000 });
        return uid;
      });
      try {
        await getMessaging().send({ token, notification: { title: "Lumora", body: "Push notifications are working." } });
      } catch (error) {
        if (error.code === "messaging/registration-token-not-registered") {
          await db.runTransaction(async tx => {
            if ((await tx.get(ref)).data()?.uid === uid) tx.delete(ref);
          });
        }
        throw new HttpsError("unavailable", "Lumora could not deliver the test notification.");
      }
      return { ok: true };
    }),
    getMobileMembershipStatus: onCall(async request => {
      const { uid } = await launchIdentity(db, request);
      const snapshot = await db.collection("mobile_memberships").doc(uid).get();
      const state = snapshot.data();
      return { ok: true, active: state?.active === true && state.expiresAt > Date.now() };
    }),
    revenueCatMembershipWebhook: onRequest({ secrets: [webhookSecret, revenueCatKey], maxInstances: 2, timeoutSeconds: 20 }, async (request, response) => {
      if (request.method !== "POST") return response.sendStatus(405);
      if (!secureMatch(request.get("Authorization"), "Bearer " + webhookSecret.value())) return response.sendStatus(401);
      const event = request.body?.event;
      if (!validEvent(event)) return response.sendStatus(204);
      const uid = event.app_user_id;
      const ref = db.collection("mobile_memberships").doc(uid);
      try {
        const user = await auth.getUser(uid);
        if (user.disabled) return response.sendStatus(204);
        if ((await ref.get()).data()?.checkedEventAt >= event.event_timestamp_ms) return response.sendStatus(204);
        const result = await fetch("https://api.revenuecat.com/v1/subscribers/" + encodeURIComponent(uid), {
          headers: { Authorization: "Bearer " + revenueCatKey.value() },
          signal: AbortSignal.timeout(8000),
        });
        if (!result.ok) return response.sendStatus(503);
        const { subscriber } = await result.json();
        const state = membershipState(subscriber, entitlementId.value());
        await db.runTransaction(async tx => {
          await assertAccountActive(db, uid, tx);
          const account = await tx.get(db.collection("launch_accounts").doc(uid));
          const previous = await tx.get(ref);
          if (!account.data()?.eligible || previous.data()?.checkedEventAt >= event.event_timestamp_ms) return;
          tx.set(ref, { ...state, checkedEventAt: event.event_timestamp_ms });
        });
        return response.sendStatus(204);
      } catch (error) {
        return response.sendStatus(["auth/user-not-found", "failed-precondition"].includes(error.code) ? 204 : 503);
      }
    }),
  };
}

module.exports = { createMobileRelease, membershipState, secureMatch, tokenValid };
