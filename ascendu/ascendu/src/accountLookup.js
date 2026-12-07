// Existing deployments may not have rules for the new directory yet.
// A denied optional lookup must not prevent the authoritative legacy lookup.
export async function lookupAccountMapping(readDirectory, readLegacy) {
  try {
    const match = await readDirectory();
    if (match) return match;
  } catch (error) {
    if (!['permission-denied', 'firestore/permission-denied'].includes(error?.code)) throw error;
  }
  return readLegacy();
}
