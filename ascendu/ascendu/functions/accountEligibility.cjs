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

function eligibilityForAgeInput(input, now = new Date()) {
  if (Object.prototype.hasOwnProperty.call(input || {}, "age")) {
    const { age } = input;
    const valid = !Object.prototype.hasOwnProperty.call(input, "birthDate") &&
      Number.isInteger(age) && age >= 0 && age <= 125;
    return { eligible: valid && age >= 13, adsAdultEligible: valid && age >= 18 };
  }
  const birthDate = input?.birthDate;
  return {
    eligible: isAgeEligible(birthDate, now),
    adsAdultEligible: isAdultForAdvertising(birthDate, now),
  };
}

// Preserve verified legacy accounts. A missing adult flag cannot establish which
// ad treatment applies, even if the account met the minimum study age.
function advertisingAgeBand(account) {
  if (account?.eligible !== true) return null;
  if (account.adsAdultEligible === true) return 'adult';
  if (account.adsAdultEligible === false && Number.isFinite(account.adsAgeCheckedAt) &&
      account.adsAgeCheckedAt > 0) return 'teen';
  return null;
}

module.exports = { advertisingAgeBand, isAgeEligible, isAdultForAdvertising, eligibilityForAgeInput };
