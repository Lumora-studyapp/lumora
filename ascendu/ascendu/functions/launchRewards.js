const catalogue = require("./launchRewardCatalogue.json");
const { mondayCalendarFor } = require("./studyWeek");

const monday = date => {
  const { year, month, day } = mondayCalendarFor(date);
  return Date.UTC(year, month - 1, day);
};
const rotationStart = monday("2026-07-18T14:00:00.000Z");
const fieldByType = { skin: "ownedSkins", background: "ownedBackgrounds", decoration: "decorations" };

function rewardForWeek(date, weekKey, username, rank, prefs) {
  const week = Math.max(0, Math.round((monday(date) - rotationStart) / (7 * 86400000)));
  const rewardMode = ["coins", "skin", "classroom"][week % 3];
  const type = rank === 0 ? (rewardMode === "classroom" ? "background" : rewardMode)
    : rewardMode === "classroom" && rank === 1 ? "decoration" : "coins";
  const field = fieldByType[type];
  const owned = Array.isArray(prefs[field]) ? prefs[field] : type === "skin" ? ["default"] : type === "background" ? ["classic-grove"] : [];
  const available = (catalogue[type] || []).filter(item => !owned.includes(item.id));
  const coinBalance = Number(prefs.coins) || 0;
  if (available.length) {
    let hash = 2166136261;
    const seed = `${weekKey}|${username}|${type}`;
    for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
    const item = available[(hash >>> 0) % available.length];
    const nextOwned = [...owned, item.id];
    const claim = { [type + "Id"]: item.id, [type + "Name"]: item.name };
    return { type, claim, prefs: { [field]: nextOwned },
      result: { ...claim, rewardMode, reward: 0, coinBalance, [field]: nextOwned } };
  }
  const reward = [300, 150, 100][rank];
  return { type: "coins", claim: {}, prefs: { coins: coinBalance + reward },
    result: { rewardMode, reward, coinBalance: coinBalance + reward, ...(field ? { [type + "Fallback"]: true } : {}) } };
}

module.exports = { rewardForWeek };
