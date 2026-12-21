import { Capacitor, registerPlugin } from "@capacitor/core";
import { webStudyAccess } from "./webStudyStore.js";

const nativeStore = registerPlugin("LumoraStudyStore");
const store = Capacitor.getPlatform() === "ios" ? nativeStore : { access: webStudyAccess };
export const studyProfileKey = uid => "lumora_verified_study_" + uid;
export async function pendingStudy(uid) {
  const { records } = await store.access({ uid, action: "list" });
  return records.map(value => JSON.parse(value)).sort((a,b) => a.entry.startTs - b.entry.startTs);
}
export function putStudy(uid, entry, error = "") {
  return store.access({ uid, id: entry.sessionId, insertOnly: !error, updateOnly: !!error, value: JSON.stringify({entry,error}) });
}
export function removeStudy(uid, id) {
  return store.access({ uid, id });
}
export function clearStudy(uid) {
  localStorage.removeItem(studyProfileKey(uid));
  return store.access({uid, action:"clear"});
}
