const { randomUUID } = require("node:crypto");
const { TERMS_VERSION, validRankingUsername } = require("./globalBoard.cjs");

const PRAISE_COINS = 10;
const DAY = 24 * 60 * 60 * 1000;
const MAX_SENDS = 5;
const MAX_MESSAGES = 20;

const pendingGift = message => message.kind === "praise" && message.claimable === true && !message.claimed;
const currentMessages = (state, now) => (state?.messages || []).filter(message => pendingGift(message) ||
  (message.dismissed ? message.kind === "praise" && now - message.sentAt < DAY : now - message.sentAt < 7 * DAY));
const keepMessages = (messages, now) => {
  let history = 0;
  return messages.filter(message => pendingGift(message) ||
    (message.kind === "praise" && now - message.sentAt < DAY) || history++ < MAX_MESSAGES);
};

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
      const messages = currentMessages(recipient, now);
      if (kind === "praise") {
        if (messages.some(message => message.senderUid === uid && pendingGift(message))) {
          throw new HttpsError("failed-precondition", "Your friend still has an unclaimed gift from you.");
        }
        if (messages.some(message => message.senderUid === uid && message.kind === "praise" && now - message.sentAt < DAY)) {
          throw new HttpsError("failed-precondition", "You can send this friend Praise once every 24 hours.");
        }
      } else {
        if (recentSends.length >= MAX_SENDS) {
          throw new HttpsError("failed-precondition", "You’ve reached your Nudge limit for today.");
        }
        if (now - (recipient.lastReceived?.nudge || 0) < DAY) {
          throw new HttpsError("failed-precondition", "This friend has already received a Nudge in the last 24 hours.");
        }
      }

      const message = { id: randomUUID(), sender: username, senderUid: uid, kind, sentAt: now,
        ...(kind === "praise" ? { claimable: true } : {}) };
      tx.set(recipientRef, {
        ...(kind === "nudge" ? { lastReceived: { nudge: now } } : {}),
        messages: keepMessages([message, ...messages], now),
      }, { merge: true });
      if (kind === "nudge") tx.set(senderRef, { recentSends: [...recentSends, now] }, { merge: true });
      return { ok: true, coinsAwarded: 0 };
    }),

    getStudyEncouragement: request => db.runTransaction(async tx => {
      const { uid, username } = await identify(request, true, tx);
      const ref = collection.doc(uid);
      const state = (await tx.get(ref)).data();
      const messages = currentMessages(state, Date.now());
      const visible = await Promise.all(messages.map(message => !message.dismissed &&
        canReach(tx, uid, username, message.senderUid, message.sender)));
      if (messages.length !== (state?.messages || []).length) tx.update(ref, { messages });
      return { ok: true,
        messages: messages.filter((_, index) => visible[index]).map(({ senderUid, ...message }) => message) };
    }),

    updateStudyEncouragement: request => db.runTransaction(async tx => {
      const { uid, username } = await identify(request, true, tx);
      const { dismissId, claimId } = request.data || {};
      const id = claimId ?? dismissId;
      if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id) || (claimId != null && dismissId != null)) {
        throw new HttpsError("invalid-argument", "Choose an inbox message.");
      }
      const ref = collection.doc(uid);
      const state = (await tx.get(ref)).data();
      const now = Date.now();
      const messages = currentMessages(state, now);
      const message = messages.find(item => item.id === id);
      if (claimId != null) {
        if (!message?.claimable || message.kind !== "praise") {
          throw new HttpsError("not-found", "This gift is unavailable.");
        }
        if (message.claimed) return { ok: true, coinsAwarded: 0 };
        if (!(await canReach(tx, uid, username, message.senderUid, message.sender))) {
          throw new HttpsError("permission-denied", "This gift is unavailable.");
        }
        const prefsRef = db.collection("prefs").doc(username);
        const prefs = (await tx.get(prefsRef)).data();
        if (prefs?.ownerUid && prefs.ownerUid !== uid) {
          throw new HttpsError("permission-denied", "This wallet is unavailable.");
        }
        tx.set(prefsRef, { ownerUid: uid, coins: (Number(prefs?.coins) || 0) + PRAISE_COINS }, { merge: true });
        tx.update(ref, { messages: messages.map(item => item === message ? { ...item, claimed: true } : item) });
        return { ok: true, coinsAwarded: PRAISE_COINS };
      }
      if (message && pendingGift(message)) {
        throw new HttpsError("failed-precondition", "Claim your gift before dismissing it.");
      }
      if (message) {
        tx.update(ref, { messages: message.kind === "praise" && now - message.sentAt < DAY
          ? messages.map(item => item === message ? { ...item, dismissed: true } : item)
          : messages.filter(item => item !== message) });
      }
      return { ok: true };
    }),
  };
}

module.exports = { createStudyEncouragement };
