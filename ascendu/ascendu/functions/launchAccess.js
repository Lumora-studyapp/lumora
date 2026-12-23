const { randomBytes } = require("node:crypto");
const { HttpsError, onCall } = require("firebase-functions/v2/https");
const { assertAccountActive } = require("./accountDeletion");

const { readRevenueCatPremium } = require("./revenueCat.cjs");
const { getStudyWeekKey } = require("./studyWeek");

const TERMS_VERSION = 1;
const FREE_GROUP_LIMIT = 3;
const FREE_MEMBER_LIMIT = 20;
const PREMIUM_MEMBER_LIMIT = 100;
const GROUP_LABELS = ["Study Circle", "Focus Club", "Study Crew", "Revision Team"];
const canonical = value => String(value ?? "").trim().normalize("NFC").toLowerCase();
const membersOf = group => Array.isArray(group?.members) ? [...new Set(group.members.map(canonical).filter(Boolean))] : [];
const pairId = (a, b) => [a, b].sort().join("__");
const codeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const GLOBAL_RANKING_LIMIT = 25;
const validRankingUsername = value => /^[^\p{C}/]{1,64}$/u.test(value) && !/^(\.{1,2}|__.*__)$/.test(value);

function sharesGlobalRanking(account, username) {
  return typeof username === "string" && account?.globalRankingUsername === username && account.eligible === true &&
    account.termsVersion === TERMS_VERSION && !account.communitySuspended;
}

function globalRankingCandidates(board) {
  const totals = new Map();
  for (const [raw, entry] of Object.entries(board)) {
    const username = canonical(raw);
    if (!validRankingUsername(username) || !Number.isSafeInteger(entry?.totalSecs) || entry.totalSecs <= 0) continue;
    const total = totals.get(username) || { username, totalSecs: 0, sessions: 0 };
    total.totalSecs += entry.totalSecs;
    if (Number.isSafeInteger(entry.sessions) && entry.sessions > 0) total.sessions += entry.sessions;
    totals.set(username, total);
  }
  return [...totals.values()].sort((a, b) => b.totalSecs - a.totalSecs || a.username.localeCompare(b.username));
}

function rankingPortrait(prefs) {
  const avatar = prefs?.characterAvatar;
  const character = {};
  if (avatar?.model === "man" || avatar?.model === "woman") character.model = avatar.model;
  for (const key of ["skin", "hairColor"]) {
    const color = avatar?.[key];
    if (typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color)) character[key] = color;
  }
  const skinId = prefs?.activeSkin;
  return {
    ...(typeof skinId === "string" && /^[a-z0-9-]{1,60}$/.test(skinId) ? { skinId } : {}),
    character,
  };
}

const { isAgeEligible, eligibilityForAgeInput } = require("./accountEligibility.cjs");

function blockRef(db, owner, target) {
  return db.collection("launch_blocks").doc(owner).collection("blocked").doc(target);
}

async function blocked(db, a, b, reader = db) {
  const refs = [blockRef(db, a, b), blockRef(db, b, a)];
  return (await reader.getAll(...refs)).some(snapshot => snapshot.exists);
}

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
      name: GROUP_LABELS.includes(data.name) ? data.name : GROUP_LABELS[0],
      owner: visible.includes(owner) ? owner : "",
      members: visible,
      ...(membersOf(data).includes(username) && data.inviteCode ? { inviteCode: data.inviteCode } : {}),
    };
  };
  const visibleMembers = async (group, username, checks = new Map()) => {
    async function check(member) {
      const mapping = await db.collection("usernames").doc(member).get();
      const uid = mapping.data()?.uid;
      if (!uid || await blocked(db, username, member)) return null;
      const [account, lock] = await db.getAll(accounts.doc(uid), db.collection("accountDeletionLocks").doc(uid));
      return account.data()?.eligible && !account.data()?.communitySuspended && !lock.exists ? member : null;
    }
    const allowed = await Promise.all(membersOf(group).map(member => {
      if (member === username) return member;
      if (!checks.has(member)) checks.set(member, check(member));
      return checks.get(member);
    }));
    return allowed.filter(Boolean);
  };

  async function withRankingPortraits(rows) {
    const refs = rows.filter(row => validRankingUsername(row.username))
      .map(row => db.collection("prefs").doc(row.username));
    if (!refs.length) return rows;
    const snapshots = await db.getAll(...refs, { fieldMask: ["activeSkin", "characterAvatar.model", "characterAvatar.skin", "characterAvatar.hairColor"] });
    const prefs = new Map(snapshots.filter(snapshot => snapshot.exists).map(snapshot => [snapshot.id, snapshot.data()]));
    return rows.map(row => prefs.has(row.username)
      ? { ...row, portrait: rankingPortrait(prefs.get(row.username)) }
      : row);
  }

  return {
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

    acceptCommunityTerms: onCall(async request => {
      if (request.data?.version !== TERMS_VERSION) throw new HttpsError("invalid-argument", "Open the current community rules before accepting.");
      return db.runTransaction(async tx => {
        const { uid, account } = await launchIdentity(db, request, false, tx);
        if (account.communitySuspended) throw new HttpsError("permission-denied", "Community access is suspended.");
        const code = account.friendCode || randomBytes(10).toString("hex").toUpperCase();
        tx.set(accounts.doc(uid), { friendCode: code, termsVersion: TERMS_VERSION }, { merge: true });
        tx.set(friendCodes.doc(code), { uid });
        return { ok: true };
      });
    }),

    sendLaunchFriendRequest: onCall(async request => {
      const code = String(request.data?.code || "").trim().toUpperCase();
      if (!/^[0-9A-F]{20}$/.test(code)) throw new HttpsError("invalid-argument", "Enter the 20-character friend code.");
      return db.runTransaction(async tx => {
        const { uid, username } = await launchIdentity(db, request, true, tx);
        const target = (await tx.get(friendCodes.doc(code))).data()?.uid;
        if (!target || target === uid) throw new HttpsError("not-found", "That friend code is unavailable.");
        const [mapping, targetAccount, lock] = await Promise.all([
          tx.get(db.collection("usernames").where("uid", "==", target).limit(1)),
          tx.get(accounts.doc(target)),
          tx.get(db.collection("accountDeletionLocks").doc(target)),
        ]);
        if (mapping.empty || targetAccount.data()?.termsVersion !== TERMS_VERSION || targetAccount.data()?.communitySuspended || lock.exists || await blocked(db, username, mapping.docs[0].id, tx)) {
          throw new HttpsError("not-found", "That friend code is unavailable.");
        }
        const ref = db.collection("friend_connections").doc(pairId(uid, target));
        if ((await tx.get(ref)).exists) throw new HttpsError("already-exists", "You already have a connection or a pending request.");
        const now = Date.now();
        tx.create(ref, { requesterUid: uid, requesterUsername: username, recipientUid: target,
          recipientUsername: mapping.docs[0].id, userUids: [uid, target], status: "pending", createdAt: now, updatedAt: now });
        return { ok: true };
      });
    }),

    launchUserSafety: onCall(async request => {
      const { action, groupId, reason, source } = request.data || {};
      const target = canonical(request.data?.username);
      const validTarget = source === "global" ? validRankingUsername(target) : /^[a-z0-9_]{2,20}$/.test(target);
      if (!validTarget || !["block", "report"].includes(action)) {
        throw new HttpsError("invalid-argument", "Choose a user and an action.");
      }
      if (action === "report" && !["harassment", "inappropriate", "other"].includes(reason)) {
        throw new HttpsError("invalid-argument", "Choose a reason for the report.");
      }
      return db.runTransaction(async tx => {
        const { uid, username } = await launchIdentity(db, request, true, tx);
        if (target === username) throw new HttpsError("invalid-argument", "Choose another user.");
        const targetUid = (await tx.get(db.collection("usernames").doc(target))).data()?.uid;
        if (!targetUid) throw new HttpsError("not-found", "That account is unavailable.");
        const connection = db.collection("friend_connections").doc(pairId(uid, targetUid));
        const friend = await tx.get(connection);
        const group = typeof groupId === "string" && /^[\w-]{1,100}$/.test(groupId) ? await tx.get(groups.doc(groupId)) : null;
        if (!friend.exists && ![username, target].every(member => membersOf(group?.data()).includes(member))) {
          const fromGlobalBoard = source === "global" && sharesGlobalRanking((await tx.get(accounts.doc(targetUid))).data(), target);
          if (!fromGlobalBoard) throw new HttpsError("permission-denied", "This user is outside your study circle.");
          await assertAccountActive(db, targetUid, tx);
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

    getLaunchGroups: onCall(async request => {
      const { username } = await launchIdentity(db, request, true);
      const ids = (await memberships.doc(username).get()).data()?.groupIds || [];
      const checks = new Map();
      const cards = [];
      for (let offset = 0; offset < ids.length; offset += 5) {
        const batch = await db.getAll(...ids.slice(offset, offset + 5).map(id => groups.doc(id)));
        cards.push(...await Promise.all(batch.filter(snap => membersOf(snap.data()).includes(username))
          .map(async snap => groupCard(snap, username, await visibleMembers(snap.data(), username, checks)))));
      }
      return { ok: true, groups: cards };
    }),

    setLaunchGlobalRanking: onCall(async request => {
      const { enabled } = request.data || {};
      if (typeof enabled !== "boolean") throw new HttpsError("invalid-argument", "Choose whether to join the leaderboard.");
      await db.runTransaction(async tx => {
        const { uid, username } = await launchIdentity(db, request, enabled, tx);
        tx.update(accounts.doc(uid), { globalRankingUsername: enabled ? username : null });
      });
      return { ok: true, enabled };
    }),

    getLaunchGlobalBoard: onCall(async request => {
      const { username } = await launchIdentity(db, request, true);
      const { view, weekKey } = request.data || {};
      const currentWeek = getStudyWeekKey();
      if (!["weekly", "allTime", "past"].includes(view) || (view === "past" &&
          (!/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/.test(weekKey || "") || weekKey >= currentWeek))) {
        throw new HttpsError("invalid-argument", "Choose a valid ranking period.");
      }
      const boardRef = view === "allTime" ? db.collection("leaderboard_alltime").doc("data")
        : db.collection("leaderboard_weekly").doc(view === "weekly" ? currentWeek : weekKey);
      const candidates = globalRankingCandidates((await boardRef.get()).data() || {});
      const rows = [];
      for (let offset = 0; offset < candidates.length && rows.length < GLOBAL_RANKING_LIMIT; offset += 25) {
        const batch = candidates.slice(offset, offset + 25);
        const matching = await accounts.where("globalRankingUsername", "in", batch.map(row => row.username)).get();
        const optedIn = new Map();
        for (const doc of matching.docs) {
          const data = doc.data();
          if (sharesGlobalRanking(data, data.globalRankingUsername)) optedIn.set(data.globalRankingUsername, doc.id);
        }
        const visible = await Promise.all(batch.map(async row => {
          const uid = optedIn.get(row.username);
          if (!uid) return null;
          if (row.username !== username) {
            const [mapping, ...hidden] = await db.getAll(
              usernames.doc(row.username),
              db.collection("accountDeletionLocks").doc(uid),
              blockRef(db, username, row.username),
              blockRef(db, row.username, username),
            );
            if (mapping.data()?.uid !== uid || hidden.some(snapshot => snapshot.exists)) return null;
          }
          return row;
        }));
        rows.push(...visible.filter(Boolean));
      }
      return { ok: true, rows: await withRankingPortraits(rows.slice(0, GLOBAL_RANKING_LIMIT)) };
    }),

    getLaunchGroupBoard: onCall(async request => {
      const { username } = await launchIdentity(db, request, true);
      const { groupId, view, weekKey } = request.data || {};
      if (!/^[\w-]{1,100}$/.test(groupId || "") || (view !== "allTime" && !/^\d{4}-W\d{2}$/.test(weekKey || ""))) {
        throw new HttpsError("invalid-argument", "Choose a valid ranking period.");
      }
      const group = (await groups.doc(groupId).get()).data();
      if (!membersOf(group).includes(username)) throw new HttpsError("permission-denied", "This ranking is private.");
      const board = (await (view === "allTime" ? db.collection("leaderboard_alltime").doc("data") : db.collection("leaderboard_weekly").doc(weekKey)).get()).data() || {};
      const visible = await visibleMembers(group, username);
      const totals = new Map(visible.map(member => [member, { username: member, totalSecs: 0, sessions: 0, subjects: {} }]));
      for (const [raw, entry] of Object.entries(board)) {
        const item = totals.get(canonical(raw));
        if (!item) continue;
        item.totalSecs += Number(entry?.totalSecs) || 0;
        item.sessions += Number(entry?.sessions) || 0;
      }
      const rows = [...totals.values()].sort((a, b) => b.totalSecs - a.totalSecs || a.username.localeCompare(b.username));
      return { ok: true, rows: await withRankingPortraits(rows) };
    }),

    updateLaunchGroup: onCall({ secrets: ["LUMORA_REVENUECAT_SECRET_KEY"] }, async request => {
      const { action, groupId, label } = request.data || {};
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
      const checkMembershipLimit = async (ids, uid) => {
        if (ids.length < FREE_GROUP_LIMIT) return;
        const premium = await tier(uid);
        if (premium?.active) return;
        if (!premium) throw new HttpsError("unavailable", "We couldn't verify your subscription. Try again shortly.");
        throw new HttpsError("failed-precondition", "Your Free plan includes three groups total.", { reason: "group-limit" });
      };
      return db.runTransaction(async tx => {
        const { uid, username } = await launchIdentity(db, request, true, tx);
        const membership = memberships.doc(username);
        const ids = (await tx.get(membership)).data()?.groupIds || [];
        const now = Date.now();
        if (action === "create") {
          if (!GROUP_LABELS.includes(label)) throw new HttpsError("invalid-argument", "Choose a preset group label.");
          await checkMembershipLimit(ids, uid);
          const group = groups.doc();
          tx.create(invites.doc(newCode), { kind: "code", groupId: group.id, createdAt: now });
          tx.create(group, { name: label, owner: username, members: [username], inviteCode: newCode, createdAt: now, updatedAt: now });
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
          await checkMembershipLimit(ids, uid);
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
        if (action === "transfer" && target !== username && members.includes(target)) {
          if (await blocked(db, username, target, tx)) throw new HttpsError("permission-denied", "This member is unavailable.");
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
    }),
  };
}

module.exports = { createLaunchAccess, launchIdentity, isAgeEligible };
