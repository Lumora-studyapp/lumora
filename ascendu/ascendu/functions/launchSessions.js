const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { FieldPath } = require("firebase-admin/firestore");
const { launchIdentity } = require("./launchAccess");
const { getStudyWeek, getStudyWeekKey, splitStudySessionByWeek } = require("./studyWeek");

const DAY = 86400000;
const allowedSubject = value => typeof value === "string" && /^[\w-]{1,80}$/.test(value) && !Object.hasOwn(Object.prototype, value);
const MAX_PART_SECONDS = 6 * 3600;
const MAX_SESSION_SECONDS = 24 * 3600;
const duration = value => Number.isSafeInteger(value) && value >= 60 && value <= MAX_SESSION_SECONDS;
const textFields = ["skin", "mode", "timerMode", "characterStageName", "taskId", "taskTitle"];
const numberFields = ["pauses", "goalSecs", "characterStageIndex", "completedRounds", "plannedRounds", "focusLengthMinutes", "breakLengthMinutes"];

function sessionEntry(input, now, checkAge = true) {
  const { sessionId, subject, secs, startTs, endTs } = input || {};
  if (!/^[\w-]{8,100}$/.test(sessionId || "") || !allowedSubject(subject) || !duration(secs)
    || !Number.isSafeInteger(startTs) || !Number.isSafeInteger(endTs)
    || (checkAge && startTs < now - 7 * DAY) || endTs > now + 30000 || endTs <= startTs
    || endTs - startTs + 10000 < secs * 1000) {
    throw new HttpsError("invalid-argument", "This study session could not be verified.");
  }
  if (secs > MAX_PART_SECONDS &&
    (input.timerMode !== "pomodoro" || !Number.isSafeInteger(input.focusLengthMinutes) ||
     input.focusLengthMinutes < 5 || input.focusLengthMinutes > 180 ||
     !Number.isSafeInteger(input.plannedRounds) || input.plannedRounds < 1 || input.plannedRounds > 8 ||
     !Number.isSafeInteger(input.completedRounds) || input.completedRounds < 0 || input.completedRounds > input.plannedRounds ||
     secs > input.focusLengthMinutes * 60 * input.plannedRounds ||
     secs > input.focusLengthMinutes * 60 * Math.min(input.completedRounds + 1, input.plannedRounds))) {
    throw new HttpsError("invalid-argument", "Long study sessions require a valid Pomodoro plan.");
  }
  const entry = { sessionId, subject, secs, ts: startTs, startTs, endTs, aggregationVersion: 2 };
  for (const key of textFields) if (typeof input[key] === "string") entry[key] = input[key].slice(0, 180);
  for (const key of numberFields) if (Number.isSafeInteger(input[key]) && input[key] >= 0) entry[key] = input[key];
  if (input.avatar && typeof input.avatar === "object" && JSON.stringify(input.avatar).length < 6000) entry.avatar = input.avatar;
  const segments = Array.isArray(input.subjectSegments) ? input.subjectSegments : [];
  if (segments.length <= 60 && segments.every(segment => allowedSubject(segment?.subject) && Number.isSafeInteger(segment.secs) && segment.secs > 0)
    && segments.reduce((sum, segment) => sum + segment.secs, 0) === secs) {
    entry.subjectSegments = segments.map(({ subject, secs }) => ({ subject, secs }));
  }
  return entry;
}

function contributions(entry) {
  if(entry.aggregationVersion===2){
    const {summarize}=require("./studyAggregation");
    const start=Number(entry.startTs||entry.ts),end=Number(entry.endTs)>start?Number(entry.endTs):start+1;
    const split=new Map();
    let cursor=start;
    while(cursor<end){
      const week=getStudyWeek(cursor),boundary=Math.min(end,+week.endExclusive);
      const summary=summarize([entry],cursor,boundary);
      if(summary.secs||summary.count)split.set(week.key,{totalSecs:summary.secs,sessions:summary.count,subjects:summary.subjects});
      cursor=boundary;
    }
    const all=summarize([entry],start,end);
    split.set("all",{totalSecs:all.secs,sessions:1,subjects:all.subjects});
    return split;
  }
  // Keep the prior algorithm for existing entries so edit/delete deltas remove
  // the actual contribution previously recorded in the leaderboard rows.
  const weeks = splitStudySessionByWeek(entry.startTs || entry.ts, entry.endTs || entry.ts + entry.secs * 1000, entry.secs);
  const subjects = entry.subjectSegments?.length ? entry.subjectSegments : [{ subject: entry.subject, secs: entry.secs }];
  const all = { totalSecs: entry.secs, sessions: 1, subjects: {} };
  for (const part of subjects) {
    if (allowedSubject(part.subject)) all.subjects[part.subject] = (all.subjects[part.subject] || 0) + part.secs;
  }
  const split = new Map(weeks.map((week, index) => {
    const row = { totalSecs: week.secs, sessions: week.sessions, subjects: {} };
    for (const [subject, secs] of Object.entries(all.subjects)) {
      const before = weeks.slice(0, index).reduce((sum, part) => sum + part.secs, 0);
      row.subjects[subject] = Math.round(secs * (before + week.secs) / entry.secs) - Math.round(secs * before / entry.secs);
    }
    return [week.weekKey, row];
  }));
  split.set("all", all);
  return split;
}

function applyDelta(current, previous, next) {
  const subjects = { ...current?.subjects };
  for (const subject of new Set([...Object.keys(previous?.subjects || {}), ...Object.keys(next?.subjects || {})])) {
    const total = (Number(subjects[subject]) || 0) - (previous?.subjects[subject] || 0) + (next?.subjects[subject] || 0);
    if (total > 0) subjects[subject] = total;
    else delete subjects[subject];
  }
  return {
    totalSecs: Math.max(0, (Number(current?.totalSecs) || 0) - (previous?.totalSecs || 0) + (next?.totalSecs || 0)),
    sessions: Math.max(0, (Number(current?.sessions) || 0) - (previous?.sessions || 0) + (next?.sessions || 0)),
    subjects,
  };
}

async function prepareBoardUpdates(db, tx, username, before, after) {
  const previous = before ? contributions(before) : new Map();
  const next = after ? contributions(after) : new Map();
  const keys = [...new Set([...previous.keys(), ...next.keys()])];
  const refs = keys.map(key => key === "all" ? db.collection("leaderboard_alltime").doc("data") : db.collection("leaderboard_weekly").doc(key));
  const docs = await tx.getAll(...refs);
  return () => docs.forEach((snap, i) => {
    const row = applyDelta(snap.data()?.[username], previous.get(keys[i]), next.get(keys[i]));
    if (snap.exists) tx.update(snap.ref, new FieldPath(username), row);
    else tx.set(snap.ref, { [username]: row });
  });
}

function reducedSession(previous, secs, now) {
  if (secs === 0) return null;
  const next = { ...previous, secs, originalSecs: previous.originalSecs ?? previous.secs, edited: true, editedAt: now };
  if (previous.subjectSegments?.length) {
    let before = 0;
    next.subjectSegments = previous.subjectSegments.map(part => {
      const start = Math.round(before * secs / previous.secs);
      before += part.secs;
      return { subject: part.subject, secs: Math.round(before * secs / previous.secs) - start };
    }).filter(part => part.secs > 0);
  }
  return next;
}

// Keep one logical history entry for existing clients and bounded physical
// records. Derive deterministic times and subjects independently of retries.
function splitSessionParts(entry) {
  const count = Math.ceil(entry.secs / MAX_PART_SECONDS);
  const segments = entry.subjectSegments?.length ? entry.subjectSegments : [{ subject: entry.subject, secs: entry.secs }];
  const wallMs = entry.endTs - entry.startTs;
  return Array.from({ length: count }, (_, index) => {
    const from = index * MAX_PART_SECONDS;
    const to = Math.min(entry.secs, from + MAX_PART_SECONDS);
    const startTs = entry.startTs + Math.round(wallMs * from / entry.secs);
    const endTs = entry.startTs + Math.round(wallMs * to / entry.secs);
    let offset = 0;
    const subjectSegments = segments.flatMap(segment => {
      const secs = Math.max(0, Math.min(to, offset + segment.secs) - Math.max(from, offset));
      offset += segment.secs;
      return secs ? [{ subject: segment.subject, secs }] : [];
    });
    return { ...entry, sessionId: entry.sessionId + "-part-" + (index + 1), logicalSessionId: entry.sessionId,
      partIndex: index, partCount: count, secs: to - from, ts: startTs, startTs, endTs, subjectSegments };
  });
}

// Immutable original-save receipts. Logical history remains the canonical
// editable projection; retaining original parts makes retries/audit safe even
// if a user or administrator later changes or removes that projection.
function writeSessionParts(tx, history, entry) {
  if (entry.secs <= MAX_PART_SECONDS) return;
  const collection = history.collection("sessionParts");
  for (const part of splitSessionParts(entry)) tx.create(collection.doc(part.sessionId), part);
}

function createLaunchSessions(db) {
  return {
    saveLaunchSession: onCall(async request => {
      const now = Date.now();
      const entry = sessionEntry(request.data?.entry, now, false);
      return db.runTransaction(async tx => {
        const { uid, username } = await launchIdentity(db, request, false, tx);
        const history = db.collection("history").doc(username);
        const receipt = history.collection("sessionReceipts").doc(entry.sessionId);
        const prefs = db.collection("prefs").doc(username);
        const [historyDoc, prefsDoc, receiptDoc] = await tx.getAll(history, prefs, receipt);
        const sessions = historyDoc.data()?.sessions || [];
        const coins = Number(prefsDoc.data()?.coins) || 0;
        const existing = sessions.find(item => item.sessionId === entry.sessionId);
        const weekKey = getStudyWeekKey(entry.ts);
        if (existing || receiptDoc.exists) return { ok: true, alreadySaved: true, coinBalance: coins, weekKey, entry: existing || entry };
        if (entry.secs < 300) throw new HttpsError("invalid-argument", "At least five minutes of focus are required.");
        if (entry.startTs < now - 7 * DAY) throw new HttpsError("invalid-argument", "Outside the seven-day sync window.");
        if (sessions.some(item => !item.admin && item.endTs && item.endTs > entry.startTs
          && (item.startTs || item.ts) < entry.endTs - 10000
          && Math.min(item.endTs, entry.endTs) - Math.max(item.startTs || item.ts, entry.startTs) > 10000)) {
          throw new HttpsError("failed-precondition", "This time overlaps an already saved study session.");
        }
        const writeBoards = await prepareBoardUpdates(db, tx, username, null, entry);
        const coinBalance = coins + Math.floor(entry.secs / 60);
        writeBoards();
        tx.set(history, { sessions: [...sessions, entry].slice(-2000) });
        writeSessionParts(tx, history, entry);
        tx.create(receipt, { savedAt: entry.endTs });
        tx.set(prefs, { coins: coinBalance, ownerUid: uid }, { merge: true });
        return { ok: true, coinBalance, weekKey, entry };
      });
    }),

    editLaunchSession: onCall(async request => {
      const { ts, secs } = request.data || {};
      if (!Number.isSafeInteger(ts) || !(secs === 0 || duration(secs))) throw new HttpsError("invalid-argument", "Enter a valid session duration.");
      return db.runTransaction(async tx => {
        const { username } = await launchIdentity(db, request, false, tx);
        const history = db.collection("history").doc(username);
        const prefs = db.collection("prefs").doc(username);
        const [historyDoc, prefsDoc] = await tx.getAll(history, prefs);
        const sessions = historyDoc.data()?.sessions || [];
        const index = sessions.findIndex(item => item.ts === ts);
        const previous = sessions[index];
        const now = Date.now();
        if (!previous || previous.admin || previous.ts < now - 7 * DAY || secs >= previous.secs) {
          throw new HttpsError("failed-precondition", "Only recent sessions can be reduced or removed.");
        }
        const updated = reducedSession(previous, secs, now);
        const writeBoards = await prepareBoardUpdates(db, tx, username, previous, updated);
        const coinsDelta = Math.floor(secs / 60) - Math.floor(previous.secs / 60);
        const newCoinBalance = Math.max(0, (Number(prefsDoc.data()?.coins) || 0) + coinsDelta);
        writeBoards();
        tx.set(history, { sessions: [...sessions.slice(0, index), ...(updated ? [updated] : []), ...sessions.slice(index + 1)] });
        tx.set(prefs, { coins: newCoinBalance }, { merge: true });
        return { ok: true, removed: secs === 0, newSecs: secs, coinsDelta, newCoinBalance };
      });
    }),

    claimLaunchGroupReward: onCall(async request => {
      const { selectLargestEligibleRewardGroup } = await import("./groupRewards.mjs");
      const { rewardForWeek } = require("./launchRewards");
      const previous = new Date(getStudyWeek().start.getTime() - 1);
      const weekKey = getStudyWeekKey(previous);
      return db.runTransaction(async tx => {
        const { username } = await launchIdentity(db, request, true, tx);
        const prefs = db.collection("prefs").doc(username);
        const claims = db.collection("leaderboard_reward_claims").doc(weekKey);
        const [prefsDoc, claimsDoc, membership, board] = await tx.getAll(prefs, claims,
          db.collection("leaderboard_group_memberships").doc(username), db.collection("leaderboard_weekly").doc(weekKey));
        if (!board.exists) return { ok: true, pending: true };
        const ids = membership.data()?.groupIds || [];
        const groups = ids.length ? (await tx.getAll(...ids.map(id => db.collection("leaderboard_groups").doc(id))))
          .filter(doc => doc.exists).map(doc => ({ id: doc.id, ...doc.data() })) : [];
        const totals = new Map();
        for (const [raw, row] of Object.entries(board.data())) {
          const name = raw.normalize("NFC").toLowerCase();
          totals.set(name, (totals.get(name) || 0) + (Number(row?.totalSecs) || 0));
        }
        const winner = selectLargestEligibleRewardGroup(groups, Array.from(totals, ([name, totalSecs]) => ({ username: name, totalSecs })), username);
        const account = prefsDoc.data() || {};
        const wallet = { coinBalance: Number(account.coins) || 0, ownedSkins: account.ownedSkins || ["default"],
          ownedBackgrounds: account.ownedBackgrounds || ["classic-grove"], decorations: account.decorations || [], wardrobe: account.wardrobe || [] };
        const claimed = claimsDoc.data()?.claimed || {};
        const alreadyClaimed = Object.entries(claimed).some(([name, prize]) => name.normalize("NFC").toLowerCase() === username
          && (prize === true || ["coins", "wardrobe", "skin", "background", "decoration"].includes(prize?.rewardType)
            || prize?.reward > 0 || prize?.skinId || prize?.backgroundId || prize?.decorationId));
        if (alreadyClaimed || !winner || winner.rank >= 3) return { ok: true, alreadyClaimed, noPrize: !alreadyClaimed, ...wallet };
        const prize = rewardForWeek(previous, weekKey, username, winner.rank, account);
        const claim = { ts: Date.now(), rank: winner.rank + 1, reward: prize.result.reward, groupId: winner.group.id,
          rewardType: prize.type, ...prize.claim };
        tx.set(claims, { claimed: { [username]: claim } }, { merge: true });
        tx.set(prefs, prize.prefs, { merge: true });
        return { ok: true, ...wallet, ...prize.result, rank: winner.rank + 1, weekKey };
      });
    }),
  };
}

module.exports = { createLaunchSessions, sessionEntry, contributions, applyDelta, reducedSession, splitSessionParts };
