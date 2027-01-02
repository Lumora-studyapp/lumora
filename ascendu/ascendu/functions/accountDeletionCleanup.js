const { createHash } = require("node:crypto");
const { FieldPath, FieldValue } = require("firebase-admin/firestore");

const personal = ["prefs", "history", "tasks", "study_profiles", "presence", "accountRecovery",
  "friend_access", "group_presence_access", "leaderboard_group_memberships",
  "leaderboard_group_invite_inboxes", "username_directory"];

const scans = [
  ["friend_connections", "connection"], ["viewers", "viewer", true],
  ["leaderboard_groups", "group"], ["leaderboard_group_invites", "invite"],
  ["leaderboard_weekly", "board"], ["leaderboard_alltime", "board"], ["class_boards", "board"],
  ["leaderboard_reward_claims", "claims"],
  ["reactions", "reaction", true], ["replies", "reply", true],
  ["announcements", "announcement"], ["announcementSystem", "announcement"],
  ["adminLog", "adminLog"], ["classes", "legacy"], ["rooms", "legacy"],
  ["blocked", "launchBlock", true], ["launch_reports", "launchReport"], ["private_feedback", "feedback"],
  ["monetizationRewardRequests", "rewardRequest"],
  ["study_encouragement", "encouragement"],
];

const normalize = value => String(value ?? "").trim().normalize("NFC").toLowerCase();
const validKey = key => typeof key === "string" && key && !key.includes("/");
const array = value => Array.isArray(value) ? value : [];
const deletion = () => FieldValue.delete();

function identity(uid, names) {
  const aliases = new Set(names.map(normalize));
  const isName = value => typeof value === "string" && aliases.has(normalize(value));
  const matches = value => value === uid || isName(value);
  const isPerson = value => value && typeof value === "object"
    ? [value.uid, value.username, value.userUid, value.userId].some(matches)
    : matches(value);
  return { uid, isName, matches, isPerson };
}

function fieldDeletes(data, matches, parent) {
  const value = parent ? data[parent] : data;
  return Object.keys(value || {}).filter(matches).flatMap(key => [
    parent ? new FieldPath(parent, key) : new FieldPath(key), deletion(),
  ]);
}

function counterAfterRemoval(counts, reactions) {
  const result = { ...counts };
  for (const [emoji, selected] of Object.entries(reactions || {})) {
    if (!selected || !Object.hasOwn(result, emoji)) continue;
    const count = (Number(result[emoji]) || 0) - 1;
    if (count > 0) result[emoji] = count;
    else delete result[emoji];
  }
  return result;
}

async function removeInvite(db, tx, ref, data) {
  const username = normalize(data.invitedUser);
  if (!validKey(username)) return () => tx.delete(ref);
  const inbox = db.collection("leaderboard_group_invite_inboxes").doc(username);
  const snapshot = await tx.get(inbox);
  return () => {
    if (snapshot.exists) tx.update(inbox, { inviteIds: FieldValue.arrayRemove(ref.id) });
    tx.delete(ref);
  };
}

async function updateGroup(db, tx, ref, data, account) {
  const members = array(data.members);
  const ownsGroup = account.matches(data.owner);
  if (!ownsGroup && !members.some(account.matches)) return;
  const remaining = members.filter(member => !account.matches(member));
  if (!ownsGroup && remaining.length) {
    tx.update(ref, { members: remaining, updatedAt: Date.now() });
    return;
  }

  let successor;
  let lockedMembers = 0;
  for (const member of remaining.filter(validKey).sort((a, b) => normalize(a).localeCompare(normalize(b), "en"))) {
    const mapping = await tx.get(db.collection("usernames").doc(normalize(member)));
    const uid = mapping.data()?.uid;
    if (!validKey(uid)) continue;
    if (uid === account.uid || (await tx.get(db.collection("accountDeletionLocks").doc(uid))).exists) {
      lockedMembers++;
      continue;
    }
    successor = member;
    break;
  }

  const invites = await tx.get(db.collection("leaderboard_group_invites").where("groupId", "==", ref.id));
  const remove = [];
  for (const invite of invites.docs) remove.push(await removeInvite(db, tx, invite.ref, invite.data()));
  const oldCode = validKey(data.inviteCode) && !invites.docs.some(invite => invite.id === data.inviteCode)
    ? db.collection("leaderboard_group_invites").doc(data.inviteCode) : null;
  const strayCode = oldCode ? await tx.get(oldCode) : null;

  if (remaining.length > lockedMembers && !successor) {
    // Mappings may be missing in imported groups. Let an operator reconcile
    // those memberships without discarding other users' group.
    throw new Error("Cannot verify a successor for a legacy study group");
  }
  remove.forEach(write => write());
  if (strayCode?.data()?.groupId === ref.id) tx.delete(oldCode);
  if (!successor) tx.delete(ref);
  else tx.update(ref, { owner: successor, members: remaining, inviteCode: deletion(), updatedAt: Date.now() });
}

function updateLegacy(data, account) {
  const updates = {};
  for (const key of ["owner", "ownerUid", "host", "hostUid", "createdBy", "creatorUid", "username", "updatedBy"]) {
    if (account.isPerson(data[key])) updates[key] = deletion();
  }
  for (const key of ["members", "users", "participants", "players", "memberUids", "userUids", "students", "scores"]) {
    const value = data[key];
    if (Array.isArray(value) && value.some(account.isPerson)) updates[key] = value.filter(item => !account.isPerson(item));
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const pairs = Object.entries(value);
      const kept = pairs.filter(([key, person]) => !account.matches(key) && !account.isPerson(person));
      if (kept.length !== pairs.length) updates[key] = Object.fromEntries(kept);
    }
  }
  return updates;
}

async function processDocument(db, ref, kind, account) {
  const path = ref.path.split("/");
  if (kind === "viewer" && !["friend_access", "group_presence_access"].includes(path[0])) return;
  if (["reaction", "reply"].includes(kind) && path[0] !== "announcements") return;
  const removeReplyTree = await db.runTransaction(async tx => {
    const snapshot = await tx.get(ref);
    if (!snapshot.exists) return false;
    const data = snapshot.data();
    switch (kind) {
      case "encouragement": {
        if (ref.id === account.uid) { tx.delete(ref); break; }
        const messages = array(data.messages);
        const remaining = messages.filter(message => !account.matches(message.senderUid) && !account.isName(message.sender));
        if (remaining.length !== messages.length) tx.update(ref, { messages: remaining });
        break;
      }
      case "connection":
        if ([data.requesterUid, data.recipientUid, data.requesterUsername, data.recipientUsername,
          ...array(data.userUids)].some(account.matches)) tx.delete(ref);
        break;
      case "launchBlock":
        if (account.isName(ref.id) || account.isName(ref.parent.parent?.id)) tx.delete(ref);
        break;
      case "feedback":
      case "rewardRequest":
        if (account.matches(data.uid)) tx.delete(ref);
        break;
      case "launchReport":
        if (account.matches(data.reporterUid) || account.matches(data.targetUid)) tx.delete(ref);
        else if (account.matches(data.reviewedBy)) tx.update(ref, { reviewedBy: deletion() });
        break;
      case "viewer":
        if ([path[1], ref.id, data.viewerUid, data.viewerUsername, data.ownerUsername].some(account.matches)) tx.delete(ref);
        break;
      case "group":
        await updateGroup(db, tx, ref, data, account);
        break;
      case "invite":
        if ([data.createdBy, data.invitedUser, data.invitedUid].some(account.matches)) {
          const remove = await removeInvite(db, tx, ref, data);
          remove();
        }
        break;
      case "board":
      case "claims": {
        const fields = fieldDeletes(data, account.matches, kind === "claims" ? "claimed" : null);
        if (fields.length) tx.update(ref, ...fields);
        break;
      }
      case "reaction": {
        if (![ref.id, data.username, data.uid].some(account.matches)) break;
        const parent = ref.parent.parent;
        const parentData = (await tx.get(parent)).data();
        if (parentData) tx.update(parent, { reactionCounts: counterAfterRemoval(parentData.reactionCounts, data.reactions) });
        tx.delete(ref);
        break;
      }
      case "reply": {
        if (![data.username, data.uid].some(account.matches)) {
          if (account.matches(data.deletedBy)) tx.update(ref, { deletedBy: deletion() });
          break;
        }
        const parent = ref.parent.parent;
        const parentData = (await tx.get(parent)).data();
        if (parentData && !data.deleted) tx.update(parent, { replyCount: Math.max(0, (Number(parentData.replyCount) || 0) - 1) });
        // A tombstone makes retrying a failed recursive delete safe.
        tx.update(ref, { deleted: true });
        return true;
      }
      case "announcement": {
        const fields = {};
        for (const key of ["authorUsername", "authorUid", "updatedBy", "deletedBy"]) {
          if (account.matches(data[key])) fields[key] = deletion();
        }
        if (Object.keys(fields).length) tx.update(ref, fields);
        break;
      }
      case "adminLog": {
        if (account.matches(ref.id)) tx.delete(ref);
        else {
          const entries = array(data.entries);
          const retained = entries.filter(entry => !account.matches(entry?.target)
            && !(entry?.action === "mergeIdentity"
              && [...String(entry.detail || "").matchAll(/"([^"]+)"/g)].some(match => account.matches(match[1]))));
          if (retained.length !== entries.length) tx.update(ref, { entries: retained });
        }
        break;
      }
      case "legacy": {
        const fields = updateLegacy(data, account);
        if (Object.keys(fields).length) tx.update(ref, fields);
        break;
      }
    }
    return false;
  });
  if (removeReplyTree) {
    const collections = await ref.listCollections();
    for (const collection of collections) {
      const children = await collection.listDocuments();
      for (const child of children) await db.recursiveDelete(child);
    }
    await ref.delete();
  }
}

async function cleanupPage({ db, bucket, uid, state, pageSize }) {
  const { phase = -1, cursor = null, keys = [], aliases = [] } = state;
  if (phase === -1) {
    const results = await Promise.all(["usernames", "username_directory"].map(name =>
      db.collection(name).where("uid", "==", uid).get()));
    const keys = new Set();
    const aliases = new Set();
    const [mappings, directory] = results;
    const records = [...mappings.docs];
    for (const entry of directory.docs) {
      if (records.some(record => record.id === entry.id)) continue;
      const mapping = await db.collection("usernames").doc(entry.id).get();
      if (!mapping.exists || mapping.data().uid === uid) records.push(entry);
    }
    for (const record of records) {
      keys.add(record.id);
      for (const value of [record.data().username, record.data().displayName]) {
        if (validKey(value)) aliases.add(value);
      }
    }
    // Older versions used display-name keys for some study records. Only
    // remove those paths if they are the same normalized account identity.
    const normalized = new Set([...keys].map(normalize));
    for (const key of normalized) keys.add(key);
    for (const alias of aliases) {
      if (normalized.has(normalize(alias))) keys.add(alias);
    }
    return { phase: 0, cursor: null, keys: [...keys], aliases: [...normalized] };
  }
  const account = identity(uid, aliases);
  if (phase < scans.length) {
    const [name, kind, group] = scans[phase];
    let query = (group ? db.collectionGroup(name) : db.collection(name)).orderBy(FieldPath.documentId());
    if (cursor) query = query.startAfter(group ? db.doc(cursor) : cursor);
    const page = await query.limit(pageSize).get();
    for (const doc of page.docs) await processDocument(db, doc.ref, kind, account);
    if (page.size < pageSize) return { phase: phase + 1, cursor: null };
    const last = page.docs.at(-1);
    return { phase, cursor: group ? last.ref.path : last.id };
  }
  if (phase === scans.length) {
    for (const key of keys) {
      // A stale alias in the directory must never delete another account.
      const mappings = await db.getAll(...[...new Set([key, normalize(key)])].map(name => db.collection("usernames").doc(name)));
      if (mappings.some(mapping => mapping.exists && mapping.data().uid !== uid)) continue;
      for (const name of personal) await db.recursiveDelete(db.collection(name).doc(key));
      await bucket.deleteFiles({ prefix: `study_profiles/${key}/`, versions: true });
    }
    const launchAccount = db.collection("launch_accounts").doc(uid);
    const account = (await launchAccount.get()).data();
    for (const code of new Set([account?.friendCode, account?.shortFriendCode])) {
      if (validKey(code)) await db.collection("launch_friend_codes").doc(code).delete();
    }
    await launchAccount.delete();
    await db.collection("feedback_limits").doc(createHash("sha256").update(uid).digest("hex")).delete();
    await db.collection("roles").doc(uid).delete();
    return { phase: phase + 1, cursor: null };
  }
  return { done: true };
}

module.exports = { cleanupPage, counterAfterRemoval, identity, fieldDeletes, updateLegacy, processDocument };
