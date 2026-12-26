export const MIN_SESSION_SECONDS=5*60;
export const STANDARD_MAX_SESSION_SECONDS=3*3600;
export const canSaveSession=seconds=>Number.isSafeInteger(seconds)&&seconds>=MIN_SESSION_SECONDS;

export function focusSessionLimit({premium,mode,duration}) {
  const accountLimit=premium ? Infinity : STANDARD_MAX_SESSION_SECONDS;
  return mode==="timer" ? Math.min(accountLimit,duration) : accountLimit;
}

// Keep the entire free range available and allow longer Premium countdowns.
export function countdownMinuteLimit(premium, duration) {
  return premium ? Math.max(24 * 60, Math.ceil(duration / 60)) : STANDARD_MAX_SESSION_SECONDS / 60;
}
