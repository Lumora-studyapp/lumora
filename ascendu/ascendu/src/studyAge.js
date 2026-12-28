export const MIN_STUDY_AGE = 13;
export const MIN_STUDY_AGE_NOTICE = 'You must be 13 or older to use Lumora.';

export function meetsStudyAge(age) {
  return Number.isInteger(age) && age >= MIN_STUDY_AGE && age <= 125;
}

const key = 'lumora.guest-age-eligible.v1';
export function readGuestAgeEligibility(storage) {
  try { return storage.getItem(key) === 'eligible'; } catch { return false; }
}
export function rememberGuestAgeEligibility(storage, age) {
  if (!meetsStudyAge(age)) return false;
  try { storage.setItem(key, 'eligible'); } catch { /* This session can continue in memory. */ }
  return true;
}
