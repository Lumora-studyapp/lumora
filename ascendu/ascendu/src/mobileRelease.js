import { Capacitor, registerPlugin } from "@capacitor/core";

export const nativePlatform = Capacitor.getPlatform();
export const isNativeMobile = nativePlatform === "ios" || nativePlatform === "android";
export const pushAvailable = import.meta.env.VITE_LUMORA_PUSH === "true" && Capacitor.isPluginAvailable("FirebaseMessaging");
export const testAdsAvailable = import.meta.env.MODE === "development" && import.meta.env.VITE_LUMORA_TEST_ADS === "true" && isNativeMobile && Capacitor.isPluginAvailable("AdMob");
const storeKey = nativePlatform === "ios" ? import.meta.env.VITE_REVENUECAT_IOS_KEY : import.meta.env.VITE_REVENUECAT_ANDROID_KEY;
const suppliedTerms = import.meta.env.VITE_LUMORA_MEMBERSHIP_TERMS_URL?.trim();
export const membershipTerms = suppliedTerms?.startsWith("https://") ? suppliedTerms
  : nativePlatform === "ios" ? "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/" : null;
export const membershipAvailable = isNativeMobile && !!membershipTerms && import.meta.env.VITE_LUMORA_MEMBERSHIPS === "true" &&
  !!storeKey?.startsWith(nativePlatform === "ios" ? "appl_" : "goog_");
const TimerActivity = registerPlugin("LumoraTimerActivity");
const AndroidGoogleAuth = registerPlugin("LumoraAndroidGoogleAuth");
export const getAndroidGoogleToken = async () => (await AndroidGoogleAuth.signIn()).idToken;
const TIMER_NOTIFICATION = 19840801;
let timerQueue = Promise.resolve();
let purchasesQueue = Promise.resolve();
let purchasesUid = null;
let purchasesConfigured = false;
let pushQueue = Promise.resolve();

export function setNativeTimer(state, { alert = true } = {}) {
  if (!isNativeMobile) return Promise.resolve();
  const update = async () => {
    const activity = nativePlatform === "ios"
      ? TimerActivity.update({ state }).catch(() => {})
      : Promise.resolve();
    try {
      if (Capacitor.isPluginAvailable("LocalNotifications")) {
        const { LocalNotifications } = await import("@capacitor/local-notifications");
        await LocalNotifications.cancel({ notifications: [{ id: TIMER_NOTIFICATION }] });
        if (alert && state?.endsAt > Date.now() + 1000 && (await LocalNotifications.checkPermissions()).display === "granted") {
          await LocalNotifications.schedule({ notifications: [{
            id: TIMER_NOTIFICATION,
            title: "Lumora",
            body: state.phase === "break" ? "Your study break is over." : "Your study timer is done.",
            schedule: { at: new Date(state.endsAt), allowWhileIdle: true },
          }] });
        }
      }
    } finally {
      await activity;
    }
  };
  timerQueue = timerQueue.catch(() => {}).then(update);
  return timerQueue;
}

export async function enableTimerAlerts() {
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  return (await LocalNotifications.requestPermissions()).display === "granted";
}

export function withPushDevice(action) {
  const run = pushQueue.catch(() => {}).then(async () => {
    const { FirebaseMessaging } = await import("@capacitor-firebase/messaging");
    return action(FirebaseMessaging);
  });
  pushQueue = run;
  return run;
}

export function withMembership(uid, action, currentUid) {
  const run = purchasesQueue.catch(() => {}).then(async () => {
    if (!membershipAvailable || !uid || currentUid() !== uid) throw new Error("Sign in again to continue.");
    const { Purchases } = await import("@revenuecat/purchases-capacitor");
    if (!purchasesConfigured) {
      await Purchases.configure({ apiKey: storeKey, appUserID: uid });
      purchasesConfigured = true;
    } else if (purchasesUid !== uid) {
      await Purchases.logIn({ appUserID: uid });
    }
    purchasesUid = uid;
    if (currentUid() !== uid) throw new Error("The signed-in account changed.");
    return action(Purchases);
  });
  purchasesQueue = run;
  return run;
}

export function resetMobileIdentity(uid) {
  if (nativePlatform === "android") void AndroidGoogleAuth.clearSession().catch(() => {});
  if (!membershipAvailable || !uid) return;
  purchasesQueue = purchasesQueue.catch(() => {}).then(async () => {
    if (purchasesUid !== uid) return;
    const { Purchases } = await import("@revenuecat/purchases-capacitor");
    await Purchases.logOut();
    purchasesUid = null;
  });
  void purchasesQueue.catch(() => {});
}

export function showTestAd() {
  if (!testAdsAvailable) return Promise.reject(new Error("Test ads are disabled."));
  return import("@capacitor-community/admob").then(async ({ AdMob, MaxAdContentRating }) => {
    await AdMob.initialize({ initializeForTesting: true, maxAdContentRating: MaxAdContentRating.General });
    const consent = await AdMob.requestConsentInfo({ tagForUnderAgeOfConsent: true });
    if (!consent.canRequestAds) throw new Error("Ad consent is unavailable.");
    const adId = nativePlatform === "ios" ? "ca-app-pub-3940256099942544/4411468910" : "ca-app-pub-3940256099942544/1033173712";
    await AdMob.prepareInterstitial({ adId, isTesting: true, npa: true });
    await AdMob.showInterstitial();
  });
}
