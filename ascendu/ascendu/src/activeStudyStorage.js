import { activeBelongsToUser, isLiveElsewhere, parseActiveSnapshot } from "./sessionRecovery.js";
import { withWebStudyLock } from "./webStudyStore.js";

export const LEGACY_ACTIVE_STUDY_KEY = "studygrove_active_session";
export const activeStudyKey = uid => LEGACY_ACTIVE_STUDY_KEY + ":" + uid;

function record(storage, uid, username) {
  if (!uid) return null;
  const key = activeStudyKey(uid);
  const current = parseActiveSnapshot(storage.getItem(key));
  if (current && current.ownerUid === uid) return { key, value: current };
  const legacyRaw = storage.getItem(LEGACY_ACTIVE_STUDY_KEY);
  const legacy = parseActiveSnapshot(legacyRaw);
  if (legacy?.username && activeBelongsToUser(legacy, username) && (!legacy.ownerUid || legacy.ownerUid === uid)) {
    return { key: LEGACY_ACTIVE_STUDY_KEY, value: legacy, raw: legacyRaw };
  }
  return null;
}

export function readActiveStudy(storage, uid, username) {
  return record(storage, uid, username)?.value || null;
}

// All changes to an account's local slot are serialized across browser tabs.
// Native iOS has a single WebView, so its localStorage changes are synchronous.
export function createActiveStudyStorage(storage, serialize = withWebStudyLock) {
  const write = (uid, previous, next) => {
    storage.setItem(activeStudyKey(uid), JSON.stringify(next));
    if (previous?.key === LEGACY_ACTIVE_STUDY_KEY && storage.getItem(previous.key) === previous.raw) {
      storage.removeItem(previous.key);
    }
  };
  const owned = (entry, snapshot) => entry?.value.sessionId === snapshot.sessionId &&
    entry.value.ownerUid === snapshot.ownerUid && entry.value.tabId === snapshot.tabId;
  return {
    read(uid, username) { return readActiveStudy(storage, uid, username); },
    claimNew(snapshot) {
      return serialize(() => {
        if (!snapshot.ownerUid || !snapshot.sessionId || !snapshot.tabId) throw new Error("Missing study identity");
        const existing = record(storage, snapshot.ownerUid, snapshot.username);
        if (existing) return { ok: false, active: existing.value };
        write(snapshot.ownerUid, null, snapshot);
        return { ok: true };
      });
    },
    claimRecovery(uid, username, tabId, fallbackId, now = Date.now()) {
      return serialize(() => {
        const existing = record(storage, uid, username);
        if (!existing) return { status: "empty" };
        if (isLiveElsewhere(existing.value, tabId, now)) return { status: "busy" };
        const active = { ...existing.value, ownerUid: uid, tabId, sessionId: existing.value.sessionId || fallbackId, hb: now };
        write(uid, existing, active);
        return { status: "claimed", active };
      });
    },
    persist(snapshot) {
      return serialize(() => {
        const existing = record(storage, snapshot.ownerUid, snapshot.username);
        if (!owned(existing, snapshot) || (existing.value.finalizing && !snapshot.finalizing)) return false;
        write(snapshot.ownerUid, existing, snapshot);
        return true;
      });
    },
    clear(uid, username, sessionId, tabId) {
      return serialize(() => {
        const existing = record(storage, uid, username);
        if (!owned(existing, { ownerUid: uid, sessionId, tabId })) return false;
        storage.removeItem(existing.key);
        return true;
      });
    },
  };
}
