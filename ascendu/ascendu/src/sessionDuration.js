export const MIN_SESSION_SECONDS=5*60;
export const STANDARD_MAX_SESSION_SECONDS=6*3600;
export const MAX_SESSION_SECONDS=24*3600;
export const canSaveSession=seconds=>Number.isSafeInteger(seconds)&&seconds>=MIN_SESSION_SECONDS&&seconds<=MAX_SESSION_SECONDS;
