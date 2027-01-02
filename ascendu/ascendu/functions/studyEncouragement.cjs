const { randomUUID } = require("node:crypto");
const { TERMS_VERSION, validRankingUsername } = require("./globalBoard.cjs");

const PRAISE_COINS = 150;
const DAY = 24 * 60 * 60 * 1000;
const PRESENCE_TTL = 120_000;
const MAX_SENDS = 5;
const MAX_MESSAGES = 20;

const currentMessages = (state, now) => (state?.messages || []).filter(message => now - message.sentAt < 7 * DAY);

function createStudyEncouragement(db, HttpsError, identify, blocked) {
  const collection = db.collection("study_encouragement");
  const connection = (a, b) => db.collection("friend_connections").doc([a, b].sort().join("__"));
  const activeFriend = (link, uid, username, targetUid, target) => link?.status === "accepted" && (
    (link.requesterUid === uid && link.requesterUsername === username &&
     link.recipientUid === targetUid && link.recipientUsername === target) ||
    (link.recipientUid === uid && link.recipientUsername === username &&
     link.requesterUid === targetUid && link.requesterUsername === target)
  );

  async function canReach(tx, uid, username, targetUid, target) {
    const [link, mapping, account, lock] = await tx.getAll(
      connection(uid, targetUid), db.collection("usernames").doc(target),
      db.collection("launch_accounts").doc(targetUid), db.collection("accountDeletionLocks").doc(targetUid),
    );
    const other = account.data();
    return activeFriend(link.data(), uid, username, targetUid, target) && mapping.data()?.uid === targetUid &&
      other?.eligible === true && other.termsVersion === TERMS_VERSION && !other.communitySuspended && !lock.exists &&
      !(await blocked(db, username, target, tx));
  }

  return {
    sendStudyEncouragement: request => db.runTransaction(async tx => {
      const { kind, username: target } = request.data || {};
      if (!["praise", "nudge"].includes(kind) || (typeof target !== "string" || !validRankingUsername(target))) {
        throw new HttpsError("invalid-argument", "Choose a friend and an action.");
      }
      const { uid, username } = await identify(request, true, tx);
      const targetUid = (await tx.get(db.collection("usernames").doc(target))).data()?.uid;
      if (!targetUid || targetUid === uid || !(await canReach(tx, uid, username, targetUid, target))) {
        throw new HttpsError("permission-denied", "You can only encourage an available friend.");
      }

      const now = Date.now();
      const senderRef = collection.doc(uid);
      const recipientRef = collection.doc(targetUid);
      const [sender, recipient] = (await tx.getAll(senderRef, recipientRef)).map(snapshot => snapshot.data() || {});
      const recentSends = (sender.recentSends || []).filter(time => now - time < DAY);
      if (recentSends.length >= MAX_SENDS) {
        throw new HttpsError("failed-precondition", "You’ve reached your encouragement limit for today.");
      }
      const lastReceived = recipient.lastReceived?.[kind] || 0;
      if (now - lastReceived < DAY) {
        throw new HttpsError("failed-precondition", kind === "praise"
          ? "This friend has already received Praise in the last 24 hours."
          : "This friend has already received a Nudge in the last 24 hours.");
      }

      if (kind === "praise") {
        const prefsRef = db.collection("prefs").doc(target);
        const [prefs, presence] = (await tx.getAll(prefsRef, db.collection("presence").doc(target))).map(snapshot => snapshot.data());
        const started = presence?.studyStartedAt;
        if (!prefs?.privacy?.presenceOptIn || (prefs.ownerUid && prefs.ownerUid !== targetUid) ||
            presence?.username !== target || presence.status !== "studying" || !Number.isSafeInteger(presence.ts) ||
            presence.ts <= now - PRESENCE_TTL || presence.ts > now + 15_000 ||
            !Number.isSafeInteger(started) || started <= 0 || started > presence.ts) {
          throw new HttpsError("failed-precondition", "Praise is available during a live focus session.");
        }
        if (started <= (recipient.lastPraisedSession || 0)) {
          throw new HttpsError("failed-precondition", "This focus session has already received Praise.");
        }
        tx.set(prefsRef, { ownerUid: targetUid, coins: (Number(prefs.coins) || 0) + PRAISE_COINS }, { merge: true });
        recipient.lastPraisedSession = started;
      }

      const message = { id: randomUUID(), sender: username, senderUid: uid, kind, sentAt: now };
      tx.set(recipientRef, {
        ...(kind === "praise" ? { lastPraisedSession: recipient.lastPraisedSession } : {}),
        lastReceived: { ...recipient.lastReceived, [kind]: now },
        messages: [message, ...currentMessages(recipient, now)].slice(0, MAX_MESSAGES),
      }, { merge: true });
      tx.set(senderRef, { recentSends: [...recentSends, now] }, { merge: true });
      return { ok: true, coinsAwarded: kind === "praise" ? PRAISE_COINS : 0 };
    }),

    getStudyEncouragement: request => db.runTransaction(async tx => {
      const { uid, username } = await identify(request, true, tx);
      const ref = collection.doc(uid);
      const state = (await tx.get(ref)).data();
      const messages = currentMessages(state, Date.now());
      const visible = await Promise.all(messages.map(message =>
        canReach(tx, uid, username, message.senderUid, message.sender)));
      if (messages.length !== (state?.messages || []).length) tx.update(ref, { messages });
      return { ok: true,
        messages: messages.filter((_, index) => visible[index]).map(({ senderUid, ...message }) => message) };
    }),

    updateStudyEncouragement: request => db.runTransaction(async tx => {
      const { uid } = await identify(request, true, tx);
      const { dismissId } = request.data || {};
      if (typeof dismissId !== "string" || !/^[a-f0-9-]{36}$/.test(dismissId)) {
        throw new HttpsError("invalid-argument", "Choose a message to dismiss.");
      }
      const ref = collection.doc(uid);
      const state = (await tx.get(ref)).data();
      if (state) tx.update(ref, { messages: currentMessages(state, Date.now()).filter(message => message.id !== dismissId) });
      return { ok: true };
    }),
  };
}

module.exports = { createStudyEncouragement };
