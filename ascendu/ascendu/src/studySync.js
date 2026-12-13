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
    } else if (result.code === "functions/invalid-argument" || result.error?.includes("overlaps")) {
      const expired = now() - entry.startTs > 7 * 86400000;
      await reject(entry, expired ? "Outside the seven-day sync window" : result.error);
    } else return;
  }
}
