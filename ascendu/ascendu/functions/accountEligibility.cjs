function isAgeEligible(value, now = new Date()) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;
  const latestYear = String(now.getUTCFullYear() - 13).padStart(4, "0");
  return value >= "1900-01-01" && value <= latestYear + now.toISOString().slice(4, 10);
}

function isAdultForAdvertising(value, now = new Date()) {
  return isAgeEligible(value, now) && value <= String(now.getUTCFullYear() - 18) + now.toISOString().slice(4, 10);
}

module.exports = { isAgeEligible, isAdultForAdvertising };
