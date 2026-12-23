export function verifiedProfile(profile, uid) {
  return !!uid && profile?.uid === uid && !!profile.username && Array.isArray(profile.subjects) && profile.subjects.length > 0;
}
export function reviewDestination(editing, current, next) {
  return editing === current ? 7 : next;
}
export async function uploadStudyRows(rows, {current, send, remove, reject, confirmed, now = Date.now}) {
  for (const {entry, error} of rows) {
    if (!current()) return;
    if (error) continue;
    const result = await send(entry);
    if (!current()) return;
    if (result.ok) {
      await remove(entry.sessionId);
      if (current()) await confirmed(result, entry);
    } else if (result.code === "functions/invalid-argument" || result.error?.includes("overlaps") || result.error?.includes("requires Lumora Premium")) {
      const expired = now() - (entry.billingMode ? entry.endTs : entry.startTs) > 7 * 86400000;
      // Old callables reject otherwise valid long Pomodoro entries generically.
      // Preserve their frozen payload until the compatible backend is deployed.
      if (!expired && entry.timerMode === "pomodoro" && entry.secs > 6 * 3600 &&
          result.code === "functions/invalid-argument" && /could not be verified/i.test(result.error || "")) continue;
      await reject(entry, expired ? "Outside the seven-day sync window" : (result.error || "This study session could not be verified."));
    } else return;
  }
}
