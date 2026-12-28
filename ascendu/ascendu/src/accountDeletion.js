import { analytics } from './analytics.js';
import { clearStudy } from "./iosStudyStore.js";
import { activeStudyKey, LEGACY_ACTIVE_STUDY_KEY } from "./activeStudyStorage.js";
import { activeBelongsToUser, parseActiveSnapshot } from "./sessionRecovery.js";
import { doc, getDoc, onSnapshot } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import {
  browserPopupRedirectResolver, EmailAuthProvider, GoogleAuthProvider, OAuthProvider,
  reauthenticateWithCredential, reauthenticateWithPopup, revokeAccessToken,
  signInWithCredential, signInWithEmailAndPassword, signInWithPopup, signOut,
} from "firebase/auth";
import { auth, db, functions, isIOSWebView } from "./firebase.js";
import { getIOSGoogleCredential } from "./iosGoogleAuth.js";
import { getIOSAppleSignIn, revokeIOSAppleAuthorization } from "./iosAppleAuth.js";

const RECEIPT_KEY = "accountDeletionReceipt";
const PENDING_KEY = "pendingAccountDeletionReceipt";
const validReceipt = value => /^[a-f0-9]{64}$/.test(value || "");
export const isNativeApp = () => window.Capacitor?.isNativePlatform() === true;
export const deletionPath = () => isNativeApp() ? "/?delete-account=1" : "/delete-account";
export const isDeletionPage = ({ pathname, search }) =>
  /^\/delete-account\/?$/.test(pathname) || new URLSearchParams(search).get("delete-account") === "1";

export function publicDeletionUrl() {
  const configured = import.meta.env.VITE_LUMORA_PUBLIC_URL?.trim() || (isNativeApp() ? "https://lumora-one.vercel.app" : "");
  if (!configured) return "";
  try {
    const origin = new URL(configured);
    return origin.protocol === "https:" ? new URL("/delete-account", origin).href : "";
  } catch {
    return "";
  }
}

export function readReceipt({ includeSaved = true } = {}) {
  const hash = new URLSearchParams(window.location.hash.slice(1)).get("receipt");
  if (validReceipt(hash)) return hash;
  if (!includeSaved) return "";
  try {
    const saved = window.localStorage.getItem(RECEIPT_KEY);
    return validReceipt(saved) ? saved : "";
  } catch {
    return "";
  }
}

function rememberReceipt(value) {
  try {
    if (value) window.localStorage.setItem(RECEIPT_KEY, value);
    else window.localStorage.removeItem(RECEIPT_KEY);
  } catch {
    // A receipt in the address bar still works when browser storage is disabled.
  }
}

export function receiptUrl(receipt) {
  return new URL(`${publicDeletionUrl() || deletionPath()}#receipt=${receipt}`, window.location.origin).href;
}

export function clearLocalAccountData(uid) {
  for (const getStorage of [() => window.localStorage, () => window.sessionStorage]) {
    try {
      const storage = getStorage();
      const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
      const username=storage.getItem("studygrove_username");
      for (const key of keys) {
        if(key?.startsWith(LEGACY_ACTIVE_STUDY_KEY+":")&&key!==activeStudyKey(uid))continue;
        if(key===LEGACY_ACTIVE_STUDY_KEY){
          const active=parseActiveSnapshot(storage.getItem(key));
          if(active?.ownerUid?active.ownerUid!==uid:active?.username&&(!username||!activeBelongsToUser(active,username)))continue;
        }
        if (/^(lumora[_.:-]|studygrove[_:-]|ascendu[_:-])/i.test(key || "")) storage.removeItem(key);
      }
    } catch {
      // Firebase sign-out still runs when a browser blocks web storage.
    }
  }
}

export function readPendingDeletion(uid) {
  try {
    const pending = JSON.parse(window.localStorage.getItem(PENDING_KEY));
    return (!uid || pending?.uid === uid) && validReceipt(pending?.receipt) ? pending.receipt : "";
  } catch {
    return "";
  }
}

function storePendingDeletion(value) {
  try {
    if (value) window.localStorage.setItem(PENDING_KEY, JSON.stringify(value));
    else window.localStorage.removeItem(PENDING_KEY);
  } catch {
    // The current page can still use the in-memory receipt.
  }
}

export async function finishLocalDeletion(receipt) {
  analytics.reset();
  const uid=auth.currentUser?.uid;
  if(uid)await clearStudy(uid).catch(error=>console.error("Could not clear saved study data",error));
  storePendingDeletion(null);
  rememberReceipt(receipt);
  clearLocalAccountData(uid);
  try {
    await signOut(auth);
  } finally {
    const path = deletionPath();
    const suffix = receipt ? `#receipt=${receipt}` : `${path.includes("?") ? "&" : "?"}account-removed=1`;
    window.location.replace(`${path}${suffix}`);
  }
}

export function watchDeletionLock(user, callback) {
  return onSnapshot(doc(db, "accountDeletionLocks", user.uid), snapshot => {
    if (snapshot.exists() && auth.currentUser?.uid === user.uid) callback();
  }, () => {
    // The rules and callable guards enforce the lock even if this listener is offline.
  });
}

function providerFor(kind) {
  return kind === "google.com" ? new GoogleAuthProvider() : new OAuthProvider("apple.com");
}

export async function signInForDeletion(identifier, password) {
  let email = identifier.trim();
  if (!email.includes("@")) {
    const username = email.normalize("NFC").toLowerCase();
    if (!/^[a-z0-9_]{2,20}$/.test(username)) throw new Error("Enter your Lumora email or username.");
    email = username + "@users.lumora.invalid";
  }
  return signInWithEmailAndPassword(auth, email, password);
}

export async function signInWithDeletionProvider(kind) {
  if (isIOSWebView && kind === "google.com") return signInWithCredential(auth, await getIOSGoogleCredential());
  return signInWithPopup(auth, providerFor(kind), browserPopupRedirectResolver);
}

export async function verifyDeletionIdentity(user, kind, password, { revokeApple = true } = {}) {
  if (kind === "password") {
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
    return;
  }
  if (isIOSWebView && kind === "apple.com") {
    const { credential, authorizationCode } = await getIOSAppleSignIn();
    const result = await reauthenticateWithCredential(user, credential);
    if (result.user.uid !== user.uid) throw new Error("Verify the account you intend to delete.");
    if (revokeApple) await revokeIOSAppleAuthorization(auth, user, authorizationCode);
    return;
  }
  const provider = providerFor(kind);
  const result = isIOSWebView && kind === "google.com"
    ? await reauthenticateWithCredential(user, await getIOSGoogleCredential())
    : await reauthenticateWithPopup(user, provider, browserPopupRedirectResolver);
  if (result.user.uid !== user.uid) throw new Error("Verify the account you intend to delete.");
  if (kind !== "apple.com" || !revokeApple) return;
  const token = OAuthProvider.credentialFromResult(result)?.accessToken;
  if (!token) return;
  try {
    await revokeAccessToken(auth, token);
  } catch {
    // Account deletion still proceeds if Apple cannot revoke a token.
    // The receipt screen also links to Apple's manual revocation instructions.
  }
}

const callDeletion = httpsCallable(functions, "requestAccountDeletion");
const callStatus = httpsCallable(functions, "accountDeletionStatus");
const callSupport = httpsCallable(functions, "requestVerifiedAccountDeletion");

export async function submitDeletion(user) {
  if (auth.currentUser?.uid !== user.uid) throw new Error("The signed-in account has changed.");
  const receipt = readPendingDeletion(user.uid) || Array.from(crypto.getRandomValues(new Uint8Array(32)),
    byte => byte.toString(16).padStart(2, "0")).join("");
  storePendingDeletion({ uid: user.uid, receipt });
  try {
    await user.getIdToken(true);
    const result = await callDeletion({ confirmed: true, receipt });
    const confirmedReceipt = result.data?.receipt;
    if (!validReceipt(confirmedReceipt)) throw new Error("Lumora could not confirm the deletion request. Please try again.");
    rememberReceipt(confirmedReceipt);
    return confirmedReceipt;
  } catch (error) {
    // A dropped response can happen after the transaction has committed.
    if (["requested", "completed"].includes(await getDeletionStatus(receipt).catch(() => null))) return receipt;
    if (error.code === "functions/not-found" || error.code === "functions/failed-precondition") storePendingDeletion(null);
    throw error;
  }
}

export async function getDeletionProgress(receipt) {
  if (!validReceipt(receipt)) return {status:"unavailable"};
  return (await callStatus({ receipt })).data;
}

export async function getDeletionStatus(receipt) {
  return (await getDeletionProgress(receipt)).status;
}

export async function hasPrivacyRole(uid) {
  return (await getDoc(doc(db, "roles", uid))).data()?.privacyAdmin === true;
}

export async function submitVerifiedDeletion(agent, uid) {
  await agent.getIdToken(true);
  return (await callSupport({ uid, ownershipVerified: true })).data.receipt;
}

export function clearDeletionReceipt() {
  rememberReceipt("");
  storePendingDeletion(null);
  window.history.replaceState(null, "", deletionPath());
}
