const { randomBytes } = require("node:crypto");
const TERMS_VERSION = 1;
const canonical = value => String(value ?? "").trim().normalize("NFC").toLowerCase();
const validRankingUsername = value => /^[^\p{C}/]{1,64}$/u.test(value) && !/^(\.{1,2}|__.*__)$/.test(value);

function globalRankingCandidates(board, allowed) {
  const totals = new Map();
  for (const [raw, entry] of Object.entries(board)) {
    const username = canonical(raw);
    if ((allowed && !allowed.has(username)) || !validRankingUsername(username) || !Number.isSafeInteger(entry?.totalSecs) || entry.totalSecs <= 0) continue;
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

    // Keep the callable names deployed so older app builds receive a clear response.
    setLaunchGlobalRanking: async () => {
      throw new HttpsError("not-found", "Global rankings have been retired.");
    },
    getLaunchGlobalBoard: async () => {
      throw new HttpsError("not-found", "Global rankings have been retired.");
    },
  };
}

module.exports = { globalRankingCandidates, createGlobalBoard, TERMS_VERSION, rankingPortraits, validRankingUsername };
