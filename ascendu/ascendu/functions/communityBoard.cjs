const { createStudyEncouragement } = require("./studyEncouragement.cjs");
const { randomBytes } = require("node:crypto");
const { readRevenueCatPremium } = require("./revenueCat.cjs");
const { getStudyWeekKey } = require("./studyWeek");
const { TERMS_VERSION, validRankingUsername, rankingPortraits, globalRankingCandidates } = require("./globalBoard.cjs");

const FREE_FRIEND_LIMIT = 10;
const FREE_MEMBER_LIMIT = 20;
const PREMIUM_MEMBER_LIMIT = 100;
const DEFAULT_GROUP_NAME = "Study Circle";
function groupName(value) {
  if (typeof value !== "string") return null;
  const name = value.normalize("NFKC").trim().replace(/ +/g, " ");
  if (!/^[\p{L}\p{N}][\p{L}\p{N}\p{M} ’'-]{1,31}$/u.test(name)) return null;
  const folded = name.normalize("NFKD").toLowerCase().replace(/[^a-z]/g, "");
  return /(?:fuck|shit|bitch|nigg|cunt)/.test(folded) ? null : name;
}
const canonical = value => String(value ?? "").trim().normalize("NFC").toLowerCase();
const membersOf = group => Array.isArray(group?.members) ? [...new Set(group.members.map(canonical).filter(Boolean))] : [];
const pairId = (a, b) => [a, b].sort().join("__");
const codeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function blockRef(db, owner, target) {
  return db.collection("launch_blocks").doc(owner).collection("blocked").doc(target);
}

async function blocked(db, a, b, reader = db) {
  const refs = [blockRef(db, a, b), blockRef(db, b, a)];
  return (await reader.getAll(...refs)).some(snapshot => snapshot.exists);
}

function createCommunityBoard(db, HttpsError, identify, readPremium = readRevenueCatPremium) {
  const groups = db.collection("leaderboard_groups");
  const memberships = db.collection("leaderboard_group_memberships");
  const invites = db.collection("leaderboard_group_invites");
  const accounts = db.collection("launch_accounts");
  const friendCodes = db.collection("launch_friend_codes");
  const reports = db.collection("launch_reports");
  const usernames = db.collection("usernames");

  const groupTier = uid => readPremium(uid, process.env.LUMORA_GROUP_BILLING_MODE === "test" ? "test" : "production").catch(() => null);

  const groupCard = (snap, username, visible) => {
    const data = snap.data();
    const owner = canonical(data.owner);
    return {
      id: snap.id,
      name: groupName(data.name) ?? DEFAULT_GROUP_NAME,
      owner: visible.includes(owner) ? owner : "",
      members: visible,
      ...(membersOf(data).includes(username) && data.inviteCode ? { inviteCode: data.inviteCode } : {}),
    };
  };
  async function loadDocuments(refs) {
    const batches = [];
    for (let offset = 0; offset < refs.length; offset += 100) {
      batches.push(db.getAll(...refs.slice(offset, offset + 100)));
    }
    return (await Promise.all(batches)).flat();
  }

  async function visibleMembers(candidates, username) {
    const members = [...new Set(candidates)].filter(member => member !== username && validRankingUsername(member));
    const mappings = await loadDocuments(members.flatMap(member => [
      usernames.doc(member), blockRef(db, username, member), blockRef(db, member, username),
    ]));
    const eligible = members.flatMap((member, index) => {
      const [mapping, outbound, inbound] = mappings.slice(index * 3, index * 3 + 3);
      const uid = mapping.data()?.uid;
      return uid && !outbound.exists && !inbound.exists ? [{ member, uid }] : [];
    });
    const accountsAndLocks = await loadDocuments(eligible.flatMap(({ uid }) => [
      accounts.doc(uid), db.collection("accountDeletionLocks").doc(uid),
    ]));
    const allowed = new Set(eligible.flatMap(({ member }, index) => {
      const account = accountsAndLocks[index * 2].data();
      return account?.eligible && !account.communitySuspended && !accountsAndLocks[index * 2 + 1].exists ? [member] : [];
    }));
    allowed.add(username);
    return allowed;
  }

  const withRankingPortraits = rows => rankingPortraits(db, rows);

  return {
    ...createStudyEncouragement(db, HttpsError, identify, blocked),
    getLaunchFriends: async request => {
      const { uid, account } = await identify(request, true);
      const connections = db.collection("friend_connections");
      const snapshots = await Promise.all(["requesterUid", "recipientUid"].map(field => connections.where(field, "==", uid).get()));
      const records = new Map(snapshots.flatMap(snapshot => snapshot.docs.map(doc => [doc.id, { ...doc.data(), id: doc.id }])));
      let friendCode = account.shortFriendCode;
      if (!/^[A-HJ-NP-Z2-9]{8}$/.test(friendCode || "")) {
        friendCode = await db.runTransaction(async tx => {
          const { account: latest } = await identify(request, true, tx);
          if (/^[A-HJ-NP-Z2-9]{8}$/.test(latest.shortFriendCode || "")) return latest.shortFriendCode;
          for (let attempt = 0; attempt < 5; attempt++) {
            const code = Array.from(randomBytes(8), byte => codeAlphabet[byte % codeAlphabet.length]).join("");
            const ref = friendCodes.doc(code);
            if ((await tx.get(ref)).exists) continue;
            tx.create(ref, { uid });
            tx.update(accounts.doc(uid), { shortFriendCode: code });
            return code;
          }
          throw new HttpsError("unavailable", "Could not create your friend code. Try again.");
        });
      }
      return { ok: true, connections: [...records.values()], friendCode };
    },
    getLaunchFriendBoard: async request => {
      const { uid, username } = await identify(request, true);
      const connections = db.collection("friend_connections");
      const [requested, received, weekly] = await Promise.all([
        connections.where("requesterUid", "==", uid).get(),
        connections.where("recipientUid", "==", uid).get(),
        db.collection("leaderboard_weekly").doc(getStudyWeekKey()).get(),
      ]);
      const friends = [requested, received].flatMap(snapshot => snapshot.docs.filter(doc => doc.data().status === "accepted").map(doc => {
        const link = doc.data();
        return link.requesterUid === uid ? link.recipientUsername : link.requesterUsername;
      })).filter(validRankingUsername).map(canonical);
      const visible = await visibleMembers(friends, username);
      const totals = new Map(globalRankingCandidates(weekly.data() || {}, visible).map(row => [row.username, row]));
      const rows = [...visible].map(name => totals.get(name) ?? { username: name, totalSecs: 0, sessions: 0 })
        .sort((a,b) => b.totalSecs - a.totalSecs || a.username.localeCompare(b.username));
      return { ok: true, rows: await withRankingPortraits(rows) };
    },
    respondLaunchFriendRequest: async request => {
      const { connectionId, accept } = request.data || {};
      if (typeof connectionId !== "string" || !/^[^/]{1,320}$/.test(connectionId) || typeof accept !== "boolean") {
        throw new HttpsError("invalid-argument", "Choose a friend request.");
      }
      const connections = db.collection("friend_connections");
      return db.runTransaction(async tx => {
        const { uid, username } = await identify(request, true, tx);
        const ref = connections.doc(connectionId);
        const link = (await tx.get(ref)).data();
        if (link?.status !== "pending" || link.recipientUid !== uid || link.recipientUsername !== username) {
          throw new HttpsError("not-found", "That request is no longer available.");
        }
        if (!accept) {
          tx.delete(ref);
          return { ok: true };
        }
        const other = link.requesterUid;
        const owner = link.requesterUsername;
        const [account, lock, mapping] = await tx.getAll(accounts.doc(other),
          db.collection("accountDeletionLocks").doc(other), usernames.doc(owner));
        const profile = account.data();
        if (lock.exists || mapping.data()?.uid !== other || !profile?.eligible ||
            profile.termsVersion !== TERMS_VERSION || profile.communitySuspended || await blocked(db, username, owner, tx)) {
          throw new HttpsError("permission-denied", "That request is no longer available.");
        }

        async function checkLimit(participant, message) {
          const sides = await Promise.all(["requesterUid", "recipientUid"].map(field =>
            tx.get(connections.where(field, "==", participant))));
          const count = new Set(sides.flatMap(side => side.docs
            .filter(doc => doc.data().status === "accepted").map(doc => doc.id))).size;
          if (count < FREE_FRIEND_LIMIT) return;
          const premium = await groupTier(participant);
          if (!premium?.active) throw new HttpsError("failed-precondition", message);
        }
        await checkLimit(uid, `Free accounts can have up to ${FREE_FRIEND_LIMIT} friends. Remove a friend or upgrade to Premium.`);
        await checkLimit(other, "The sender has reached their plan’s friend limit.");
        // Serialize simultaneous acceptances involving either account.
        for (const participant of [uid, other]) tx.update(accounts.doc(participant), { friendsUpdatedAt: Date.now() });
        const now = Date.now();
        tx.update(ref, { status:"accepted", acceptedAt:now, updatedAt:now });
        tx.set(db.collection("friend_access").doc(username).collection("viewers").doc(other),
          { connectionId, ownerUsername:username, viewerUid:other, viewerUsername:owner, createdAt:now });
        tx.set(db.collection("friend_access").doc(owner).collection("viewers").doc(uid),
          { connectionId, ownerUsername:owner, viewerUid:uid, viewerUsername:username, createdAt:now });
        return { ok: true };
      });
    },

    sendLaunchFriendRequest: async request => {
      const code = String(request.data?.code || "").trim().toUpperCase();
      if (!/^(?:[0-9A-F]{20}|[A-HJ-NP-Z2-9]{8})$/.test(code)) throw new HttpsError("invalid-argument", "Enter a valid friend code.");
      return db.runTransaction(async tx => {
        const { uid, username } = await identify(request, true, tx);
        const target = (await tx.get(friendCodes.doc(code))).data()?.uid;
        if (!target || target === uid) throw new HttpsError("not-found", "That friend code is unavailable.");
        const [mapping, targetAccount, lock] = await Promise.all([
          tx.get(db.collection("usernames").where("uid", "==", target).limit(1)),
          tx.get(accounts.doc(target)),
          tx.get(db.collection("accountDeletionLocks").doc(target)),
        ]);
        if (mapping.empty || !targetAccount.data()?.eligible || targetAccount.data()?.termsVersion !== TERMS_VERSION || targetAccount.data()?.communitySuspended || lock.exists || await blocked(db, username, mapping.docs[0].id, tx)) {
          throw new HttpsError("not-found", "That friend code is unavailable.");
        }
        const ref = db.collection("friend_connections").doc(pairId(uid, target));
        if ((await tx.get(ref)).exists) throw new HttpsError("already-exists", "You already have a connection or a pending request.");
        const now = Date.now();
        tx.create(ref, { requesterUid: uid, requesterUsername: username, recipientUid: target,
          recipientUsername: mapping.docs[0].id, userUids: [uid, target], status: "pending", createdAt: now, updatedAt: now });
        return { ok: true };
      });
    },

    launchUserSafety: async request => {
      const { action, groupId, reason } = request.data || {};
      const target = canonical(request.data?.username);
      const validTarget = validRankingUsername(target);
      if (!validTarget || !["block", "report"].includes(action)) {
        throw new HttpsError("invalid-argument", "Choose a user and an action.");
      }
      if (action === "report" && !["harassment", "inappropriate", "other"].includes(reason)) {
        throw new HttpsError("invalid-argument", "Choose a reason for the report.");
      }
      return db.runTransaction(async tx => {
        const { uid, username } = await identify(request, true, tx);
        if (target === username) throw new HttpsError("invalid-argument", "Choose another user.");
        const targetUid = (await tx.get(db.collection("usernames").doc(target))).data()?.uid;
        if (!targetUid) throw new HttpsError("not-found", "That account is unavailable.");
        const connection = db.collection("friend_connections").doc(pairId(uid, targetUid));
        const friend = await tx.get(connection);
        const group = typeof groupId === "string" && /^[\w-]{1,100}$/.test(groupId) ? await tx.get(groups.doc(groupId)) : null;
        if (!friend.exists && ![username, target].every(member => membersOf(group?.data()).includes(member))) {
          throw new HttpsError("permission-denied", "This user is outside your study circle.");
        }
        if (action === "block") {
          tx.set(blockRef(db, username, target), { target, createdAt: Date.now() });
          tx.delete(connection);
          tx.delete(db.collection("friend_access").doc(username).collection("viewers").doc(targetUid));
          tx.delete(db.collection("friend_access").doc(target).collection("viewers").doc(uid));
        } else {
          const ref = reports.doc(pairId(uid, targetUid) + "__" + uid);
          const previous = await tx.get(ref);
          if (!previous.exists || previous.data().status !== "open") {
            tx.set(ref, { reporterUid: uid, targetUid, reason, status: "open", createdAt: Date.now() });
          }
        }
        return { ok: true };
      });
    },

    getLaunchGroups: async request => {
      const { username } = await identify(request, true);
      const ids = (await memberships.doc(username).get()).data()?.groupIds || [];
      const snapshots = await loadDocuments(ids.map(id => groups.doc(id)));
      const memberGroups = snapshots.filter(snap => membersOf(snap.data()).includes(username));
      const visible = await visibleMembers(memberGroups.flatMap(snap => membersOf(snap.data())), username);
      return { ok: true, groups: memberGroups.map(snap => groupCard(snap, username, membersOf(snap.data()).filter(member => visible.has(member)))) };
    },

    getLaunchGroupBoard: async request => {
      const { username } = await identify(request, true);
      const { groupId, view, weekKey } = request.data || {};
      if (!/^[\w-]{1,100}$/.test(groupId || "") || (view !== "allTime" && !/^\d{4}-W\d{2}$/.test(weekKey || ""))) {
        throw new HttpsError("invalid-argument", "Choose a valid ranking period.");
      }
      const group = (await groups.doc(groupId).get()).data();
      if (!membersOf(group).includes(username)) throw new HttpsError("permission-denied", "This ranking is private.");
      const ref = view === "allTime" ? db.collection("leaderboard_alltime").doc("data") : db.collection("leaderboard_weekly").doc(weekKey);
      const [ranking, visible] = await Promise.all([ref.get(), visibleMembers(membersOf(group), username)]);
      const board = ranking.data() || {};
      const totals = new Map([...visible].map(member => [member, { username: member, totalSecs: 0, sessions: 0, subjects: {} }]));
      for (const [raw, entry] of Object.entries(board)) {
        const item = totals.get(canonical(raw));
        if (!item) continue;
        item.totalSecs += Number(entry?.totalSecs) || 0;
        item.sessions += Number(entry?.sessions) || 0;
      }
      const rows = [...totals.values()].sort((a, b) => b.totalSecs - a.totalSecs || a.username.localeCompare(b.username));
      return { ok: true, rows: await withRankingPortraits(rows) };
    },

    updateLaunchGroup: async request => {
      const { action, groupId, label } = request.data || {};
      const name = groupName(request.data?.name ?? label);
      const target = canonical(request.data?.username);
      const inputCode = String(request.data?.code || "").trim().toUpperCase();
      const newCode = Array.from(randomBytes(8), byte => codeAlphabet[byte % codeAlphabet.length]).join("");
      // Reuse a lookup on transaction retry, but re-read the group owner and UID inside the transaction.
      const tiers = new Map();
      const tier = uid => {
        if (!uid) return null;
        if (!tiers.has(uid)) tiers.set(uid, groupTier(uid));
        return tiers.get(uid);
      };
      const checkOwnershipLimit = async (tx, ids, username, uid) => {
        if (!ids.length) return;
        const snapshots = await tx.getAll(...[...new Set(ids)].map(id => groups.doc(id)));
        if (!snapshots.some(snapshot => canonical(snapshot.data()?.owner) === username)) return;
        const premium = await tier(uid);
        if (premium?.active) return;
        if (!premium) throw new HttpsError("unavailable", "We couldn't verify your subscription. Try again shortly.");
        throw new HttpsError("failed-precondition", "Free accounts can own one group.", { reason: "group-limit" });
      };
      return db.runTransaction(async tx => {
        const { uid, username } = await identify(request, true, tx);
        const membership = memberships.doc(username);
        const ids = (await tx.get(membership)).data()?.groupIds || [];
        const now = Date.now();
        if (action === "create") {
          if (!name) throw new HttpsError("invalid-argument", "Use 2–32 letters, numbers, spaces, apostrophes or hyphens for your group name.");
          await checkOwnershipLimit(tx, ids, username, uid);
          const group = groups.doc();
          tx.create(invites.doc(newCode), { kind: "code", groupId: group.id, createdAt: now });
          tx.create(group, { name, owner: username, members: [username], inviteCode: newCode, createdAt: now, updatedAt: now });
          tx.set(membership, { groupIds: [...ids, group.id], updatedAt: now });
          return { ok: true, group: { id: group.id } };
        }
        if (action === "join" && !/^[A-HJ-NP-Z2-9]{8}$/.test(inputCode)) throw new HttpsError("invalid-argument", "Enter the eight-character group code.");
        const invite = action === "join" ? (await tx.get(invites.doc(inputCode))).data() : null;
        const id = action === "join" ? invite?.groupId : groupId;
        if (!/^[\w-]{1,100}$/.test(id || "")) throw new HttpsError("not-found", "That group is unavailable.");
        const ref = groups.doc(id);
        const group = (await tx.get(ref)).data();
        const members = membersOf(group);
        const owner = canonical(group?.owner);
        if (!group || (action === "join" ? (invite?.kind != null && invite.kind !== "code") || group.inviteCode !== inputCode : !members.includes(username))) {
          throw new HttpsError("permission-denied", "That group is unavailable.");
        }
        if (action === "join") {
          if (members.includes(username)) return { ok: true, group: { id } };
          const blocks = members.length ? await tx.getAll(...members.flatMap(member => [
            blockRef(db, username, member), blockRef(db, member, username),
          ])) : [];
          if (blocks.some(snapshot => snapshot.exists)) {
            throw new HttpsError("failed-precondition", "This invitation cannot be used.");
          }
          if (members.length >= PREMIUM_MEMBER_LIMIT) throw new HttpsError("failed-precondition", "This group is full.");
          if (members.length >= FREE_MEMBER_LIMIT) {
            const ownerUid = owner && (await tx.get(usernames.doc(owner))).data()?.uid;
            const ownerPremium = await tier(ownerUid);
            if (!ownerPremium?.active) {
              if (ownerUid && !ownerPremium) throw new HttpsError("unavailable", "Group capacity couldn't be verified. Try again shortly.");
              throw new HttpsError("failed-precondition", "This group is full.");
            }
          }
          tx.update(ref, { members: [...members, username], updatedAt: now });
          tx.set(membership, { groupIds: [...new Set([...ids, id])], updatedAt: now });
          return { ok: true, group: { id } };
        }
        if (action === "leave" && owner !== username) {
          tx.update(ref, { members: members.filter(member => member !== username), updatedAt: now });
          tx.set(membership, { groupIds: ids.filter(groupKey => groupKey !== id), updatedAt: now });
          return { ok: true };
        }
        if (owner !== username) throw new HttpsError("permission-denied", "Only the group owner can do that.");
        if (action === "rename") {
          if (!name) throw new HttpsError("invalid-argument", "Use 2–32 letters, numbers, spaces, apostrophes or hyphens for your group name.");
          tx.update(ref, { name, updatedAt: now });
          return { ok: true, group: { id, name } };
        } else if (action === "transfer" && target !== username && members.includes(target)) {
          if (await blocked(db, username, target, tx)) throw new HttpsError("permission-denied", "This member is unavailable.");
          const targetMembership = (await tx.get(memberships.doc(target))).data();
          const targetUid = (await tx.get(usernames.doc(target))).data()?.uid;
          await checkOwnershipLimit(tx, targetMembership?.groupIds || [], target, targetUid);
          tx.update(ref, { owner: target, updatedAt: now });
        } else if (action === "remove" && target !== username && members.includes(target)) {
          const targetRef = memberships.doc(target);
          const targetIds = (await tx.get(targetRef)).data()?.groupIds || [];
          tx.update(ref, { members: members.filter(member => member !== target), updatedAt: now });
          tx.set(targetRef, { groupIds: targetIds.filter(groupKey => groupKey !== id), updatedAt: now });
        } else if (action === "refresh") {
          tx.create(invites.doc(newCode), { kind: "code", groupId: id, createdAt: now });
          if (group.inviteCode) tx.delete(invites.doc(group.inviteCode));
          tx.update(ref, { inviteCode: newCode, updatedAt: now });
        } else if (action === "delete") {
          const [allMemberships, groupInvites] = await Promise.all([
            tx.getAll(...members.map(member => memberships.doc(member))), tx.get(invites.where("groupId", "==", id)),
          ]);
          for (const snap of allMemberships) if (snap.exists) tx.update(snap.ref, { groupIds: (snap.data().groupIds || []).filter(key => key !== id), updatedAt: now });
          for (const snap of groupInvites.docs) tx.delete(snap.ref);
          tx.delete(ref);
        } else {
          throw new HttpsError("failed-precondition", "Transfer ownership or delete the group before leaving.");
        }
        return { ok: true };
      });
    },
  };
}

module.exports = { createCommunityBoard };
