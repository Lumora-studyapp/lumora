const { randomBytes } = require("node:crypto");
const { getStudyWeekKey } = require("./studyWeek");

const TERMS_VERSION = 1;
const canonical = value => String(value ?? "").trim().normalize("NFC").toLowerCase();
const blockRef = (db, owner, target) =>
  db.collection("launch_blocks").doc(owner).collection("blocked").doc(target);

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

async function rankingPortraits(db, rows) {
  const refs = rows.filter(row => validRankingUsername(row.username))
    .map(row => db.collection("prefs").doc(row.username));
  if (!refs.length) return rows;
  const snapshots = await db.getAll(...refs, { fieldMask: ["activeSkin", "characterAvatar.model", "characterAvatar.skin", "characterAvatar.hairColor"] });
  const prefs = new Map(snapshots.filter(snapshot => snapshot.exists).map(snapshot => [snapshot.id, snapshot.data()]));
  return rows.map(row => prefs.has(row.username)
    ? { ...row, portrait: rankingPortrait(prefs.get(row.username)) }
    : row);
}


function createGlobalBoard(db, HttpsError, identify) {
  const accounts = db.collection("launch_accounts");
  const usernames = db.collection("usernames");
  const friendCodes = db.collection("launch_friend_codes");
  return {
    acceptCommunityTerms: async request => {
      if (request.data?.version !== TERMS_VERSION) throw new HttpsError("invalid-argument", "Open the current community rules before accepting.");
      return db.runTransaction(async tx => {
        const { uid, account } = await identify(request, false, tx);
        if (account.communitySuspended) throw new HttpsError("permission-denied", "Community access is suspended.");
        const code = account.friendCode || randomBytes(10).toString("hex").toUpperCase();
        tx.set(accounts.doc(uid), { friendCode: code, termsVersion: TERMS_VERSION }, { merge: true });
        tx.set(friendCodes.doc(code), { uid });
        return { ok: true };
      });
    },

    setLaunchGlobalRanking: async request => {
      const { enabled } = request.data || {};
      if (typeof enabled !== "boolean") throw new HttpsError("invalid-argument", "Choose whether to join the leaderboard.");
      await db.runTransaction(async tx => {
        const { uid, username } = await identify(request, enabled, tx);
        tx.update(accounts.doc(uid), { globalRankingUsername: enabled ? username : null });
      });
      return { ok: true, enabled };
    },

    getLaunchGlobalBoard: async request => {
      const { username } = await identify(request, true);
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
      return { ok: true, rows: await rankingPortraits(db, rows.slice(0, GLOBAL_RANKING_LIMIT)) };
    },

  };
}

module.exports = { globalRankingCandidates, sharesGlobalRanking, createGlobalBoard, TERMS_VERSION, rankingPortraits, validRankingUsername };
