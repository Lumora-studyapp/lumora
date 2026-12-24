const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { launchIdentity } = require("./launchAccess");
const { getStudyWeek } = require("./studyWeek");
const {cleanSessions,personalBests,currentStudyStreak,summarize}=require("./studyAggregation");
const catalogue = require("./launchRewardCatalogue.json");

const starterSkins = ["default", "lumora-scholar-man", "lumora-scholar-woman"];
const milestones = [5, 15, 40, 100, 200, 500, 1000, 2500, 5000, 10000];
const ownedField = { skin: "ownedSkins", background: "ownedBackgrounds", decoration: "decorations" };
const values = items => Array.isArray(items) ? items : [];
const unique = items => [...new Set(items)];

function badgeRewards(history, prefs, zone, now = new Date()) {
  let localHour;
  try { localHour = new Intl.DateTimeFormat("en", { timeZone: zone, hour: "2-digit", hourCycle: "h23" }); }
  catch { localHour = new Intl.DateTimeFormat("en", { timeZone: "Australia/Melbourne", hour: "2-digit", hourCycle: "h23" }); }
  const sessions=cleanSessions(history,+now);
  const records=personalBests(sessions,+now);
  const week=getStudyWeek(now);
  const weeklySubjects=summarize(sessions,week.start,+now+1).subjects;
  let night=false,early=false;
  for(const session of sessions){
    const hour=Number(localHour.format(session.endTs||session.ts));
    night ||= hour<5;
    early ||= hour>=4&&hour<6;
  }
  const streak=currentStudyStreak(sessions,+now);
  const subjects = values(prefs.subjects);
  return {
    first_tree: records.count >= 1 ? 25 : 0,
    first_5h_day: records.bestDay >= 18000 ? 50 : 0,
    streak_7: streak >= 7 ? 50 : 0,
    streak_30: streak >= 30 ? 100 : 0,
    all_subjects: subjects.length && subjects.every(item => weeklySubjects[item.id]>0) ? 50 : 0,
    trees_100: records.count >= 100 ? 100 : 0,
    first_decor: values(prefs.decorations).length ? 25 : 0,
    night_owl: night ? 25 : 0,
    early_bird: early ? 25 : 0,
  };
}

function createLaunchEconomy(db) {
  return {
    updateLaunchWallet: onCall(async request => db.runTransaction(async tx => {
      const { uid, username, account } = await launchIdentity(db, request, false, tx);
      const { action, type, id, index, expectedTier, timeZone, amount } = request.data || {};
      const ref = db.collection("prefs").doc(username);
      const prefs = (await tx.get(ref)).data() || {};
      const coins = Number(prefs.coins) || 0;
      const save = patch => tx.set(ref, { ...patch, ownerUid: uid }, { merge: true });

      if (action === "welcome") {
        if (account.welcomeAvailable !== true) return {ok:true, alreadyClaimed:true, coinBalance:coins};
        if (prefs.studyPlan?.version !== 1) return {ok:false, reason:"missing-plan"};
        tx.update(db.collection("launch_accounts").doc(uid), {welcomeAvailable:false});
        save({coins:coins+10});
        return {ok:true, coinBalance:coins+10, reward:10};
      }

      if (action === "purchase") {
        const field = Object.hasOwn(ownedField, type) ? ownedField[type] : "";
        const item = field && catalogue[type]?.find(entry => entry.id === id);
        if (!item) return { ok: false, reason: "missing" };
        const owned = unique([...(type === "skin" ? starterSkins : type === "background" ? ["classic-grove"] : []), ...values(prefs[field])]);
        if (owned.includes(id)) return { ok: false, reason: "owned", coinBalance: coins, [field]: owned };
        if (coins < item.cost) return { ok: false, reason: "coins", coinBalance: coins, [field]: owned };
        const coinBalance = coins - item.cost;
        const activeSkin = type === "skin" ? { activeSkin: id } : {};
        save({ [field]: [...owned, id], coins: coinBalance, ...activeSkin });
        return { ok: true, coinBalance, [field]: [...owned, id], ...activeSkin };
      }

      if (action === "upgrade") {
        const owned = unique([...starterSkins, ...values(prefs.ownedSkins)]);
        if (!owned.includes(id)) return { ok: false, reason: "locked" };
        const item = catalogue.skin.find(entry => entry.id === id);
        if (!item && !starterSkins.includes(id)) return { ok: false, reason: "missing" };
        const enhancements = prefs.enhancements || {};
        const tier = Math.max(0, Math.min(3, Number(enhancements[id]) || 0));
        if (tier >= 3 || (expectedTier != null && tier !== expectedTier)) {
          return { ok: false, reason: tier >= 3 ? "max" : "stale", coinBalance: coins, enhancements };
        }
        const cost = Math.max(10, Math.round(Math.max(item?.cost || 0, 100) * [0.15, 0.3, 0.6][tier] / 10) * 10);
        if (coins < cost) return { ok: false, reason: "coins", coinBalance: coins, enhancements };
        const coinBalance = coins - cost;
        const next = { ...enhancements, [id]: tier + 1 };
        save({ coins: coinBalance, enhancements: next });
        return { ok: true, coinBalance, enhancements: next, tier: tier + 1, cost };
      }

      if (action === "test-grant") {
        const role = (await tx.get(db.collection("roles").doc(uid))).data();
        if (role?.admin !== true || !["phamalam", "v2trapps"].includes(username)) return { ok: false, reason: "forbidden" };
        if (!Number.isSafeInteger(amount) || amount < 1 || amount > 10000) return { ok: false, reason: "invalid" };
        const coinBalance = Math.min(99999999, coins + amount);
        save({ coins: coinBalance });
        return { ok: true, coinBalance, added: coinBalance - coins };
      }

      const history = values((await tx.get(db.collection("history").doc(username))).data()?.sessions);
      if (action === "milestone") {
        if (!Number.isSafeInteger(index) || !milestones[index]) throw new HttpsError("invalid-argument", "Choose a study milestone.");
        const reward = milestones[index];
        const claimed = values(prefs.claimedMilestoneRewards);
        if (claimed.includes(index)) return { ok: true, alreadyClaimed: true, claimed, coinBalance: coins, reward };
        if (history.reduce((sum, item) => sum + (Number(item.secs) || 0), 0) < reward * 3600) return { ok: false, reason: "locked", claimed, coinBalance: coins, reward };
        const next = [...claimed, index].sort((a, b) => a - b);
        const coinBalance = coins + reward;
        save({ coins: coinBalance, claimedMilestoneRewards: next });
        return { ok: true, claimed: next, coinBalance, reward };
      }
      if (action === "badges") {
        const current = values(prefs.badges);
        const medals = badgeRewards(history, prefs, typeof timeZone === "string" && timeZone.length <= 60 ? timeZone : "Australia/Melbourne");
        const newlyEarned = Object.keys(medals).filter(id => medals[id] && !current.includes(id));
        const reward = newlyEarned.reduce((sum, id) => sum + medals[id], 0);
        const coinBalance = coins + reward;
        const badges = [...current, ...newlyEarned];
        if (reward) save({ coins: coinBalance, badges });
        return { ok: true, newlyEarned, reward, badges, coinBalance };
      }
      throw new HttpsError("invalid-argument", "Choose a wallet operation.");
    })),
  };
}

module.exports = { createLaunchEconomy, badgeRewards };
