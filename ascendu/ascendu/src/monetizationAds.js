import { report } from './analytics.js';
import { MIN_SESSION_SECONDS } from './sessionDuration.js';

let initialized = false;
let busy = false;
let presenting = false;

export const adsBusy = () => busy;
export const adPresentationBlocking = () => presenting;

export function reserveInterstitial(storage, uid, mode, sessionId, focusSeconds) {
  if (!sessionId || !uid || !Number.isSafeInteger(focusSeconds) || focusSeconds < MIN_SESSION_SECONDS) return false;
  const key = 'lumora-ad-frequency:' + mode + ':' + uid;
  try {
    const value = JSON.parse(storage.getItem(key) || '{}');
    const ids = Array.isArray(value.ids) ? value.ids : [];
    if (ids.includes(sessionId)) return false;
    const nextDue = value.nextDue !== true;
    storage.setItem(key, JSON.stringify({ids:[...ids.slice(-63), sessionId], nextDue}));
    return !nextDue;
  } catch { return false; }
}

export function reserveTestReward(storage, uid, now = Date.now()) {
  const key = 'lumora-test-reward-limit:' + uid;
  try {
    const value = JSON.parse(storage.getItem(key) || '{}');
    const day = new Date(now).toISOString().slice(0, 10);
    const count = value.day === day ? Number(value.attempts) || 0 : 0;
    if (count >= 3 || now - (value.last || 0) < 5 * 60_000) return false;
    storage.setItem(key, JSON.stringify({day, attempts:count+1, last:now}));
    return true;
  } catch { return false; }
}

function withTimeout(promise, milliseconds) {
  let timer;
  const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('The ad is unavailable right now.')), milliseconds); });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function requestConsent(sdk, canPresent) {
  const {AdMob} = sdk;
  await consentRefresh;
  let consent = await withTimeout(AdMob.requestConsentInfo({tagForUnderAgeOfConsent:false}), 10_000);
  if (consent.isConsentFormAvailable && canPresent()) {
    presenting = true;
    try { consent = await AdMob.showConsentForm(); }
    finally { presenting = false; }
  }
  return consent;
}

// Request UMP status on launch once the signed-in account is approved for
// advertising. A required form is presented only at the safe ad entry point.
let consentRefresh;
export function refreshAdConsent() {
  if (!consentRefresh) {
    consentRefresh = import('@capacitor-community/admob').then(({AdMob}) =>
      withTimeout(AdMob.requestConsentInfo({tagForUnderAgeOfConsent:false}), 10_000)
    ).catch(() => { consentRefresh = null; });
  }
  return consentRefresh;
}

async function ensureAds(sdk, testing, canPresent) {
  const consent = await requestConsent(sdk, canPresent);
  if (!consent.canRequestAds || [sdk.AdmobConsentStatus.UNKNOWN, sdk.AdmobConsentStatus.REQUIRED].includes(consent.status) || !canPresent()) return false;
  if (!initialized) {
    await withTimeout(sdk.AdMob.initialize({initializeForTesting:testing, tagForChildDirectedTreatment:false,
      tagForUnderAgeOfConsent:false, maxAdContentRating:sdk.MaxAdContentRating.General}), 35_000);
    initialized = true;
  }
  return canPresent();
}

// Native show methods can resolve before the ad is dismissed. Keep the focus lock until a terminal event.
export async function display(sdk, kind, adId, canPresent, testing=false, capture=report) {
  const events = kind === 'rewarded' ? sdk.RewardAdPluginEvents : sdk.InterstitialAdPluginEvents;
  const handles = [];
  let resolveTerminal;
  const terminal = new Promise(resolve => { resolveTerminal = resolve; });
  let earned = false;
  try {
    handles.push(await sdk.AdMob.addListener(events.Dismissed, () => resolveTerminal(true)));
    handles.push(await sdk.AdMob.addListener(events.FailedToShow, () => resolveTerminal(false)));
    if (kind === 'rewarded') handles.push(await sdk.AdMob.addListener(events.Rewarded, () => { earned = true; }));
    if (!canPresent()) return {shown:false, earned:false};
    // An impression is the native callback, not a successful prepare or show promise.
    let impressed = false;
    try {
      handles.push(await sdk.AdMob.addListener(events.AdImpression, () => {
        if (!impressed) capture('ad_impression',{format:kind,testing});
        impressed = true;
      }));
    } catch { /* Older bridges may not expose this optional listener. */ }
    if (!canPresent()) return {shown:false, earned:false};
    presenting = true;
    const show = kind === 'rewarded' ? sdk.AdMob.showRewardVideoAd({adId}) : sdk.AdMob.showInterstitial({adId});
    // Reward promises are resolved by the earned callback; cancellation also has a dismissal event.
    void show.then(result => { if (kind === 'rewarded' && result) earned = true; }).catch(() => resolveTerminal(false));
    const shown = await withTimeout(terminal, 180_000);
    capture(shown?'ad_dismissed':'ad_failed',{format:kind,testing,earned:shown && earned});
    return {shown, earned:shown && earned};
  } finally {
    presenting = false;
    await Promise.allSettled(handles.map(handle => handle.remove()));
  }
}

export async function presentAd(config, kind, canPresent, claimId, verifyBeforeShow = async () => true) {
  if (!config?.ads || busy || !canPresent()) return {shown:false, earned:false};
  busy = true;
  try {
    const sdk = await import('@capacitor-community/admob');
    if (!await ensureAds(sdk, config.ads.testing, canPresent)) return {shown:false, earned:false};
    const adId = config.ads[kind];
    const options = {adId, isTesting:config.ads.testing, npa:true, immersiveMode:false};
    if (kind === 'rewarded') {
      await withTimeout(sdk.AdMob.prepareRewardVideoAd({...options, ...(claimId ? {ssv:{customData:claimId}} : {})}), 12_000);
    } else {
      await withTimeout(sdk.AdMob.prepareInterstitial(options), 12_000);
    }
    if (!canPresent() || !await verifyBeforeShow()) return {shown:false, earned:false};
    return await display(sdk, kind, adId, canPresent, config.ads.testing);
  } catch (error) {
    report('ad_failed',{format:kind,testing:config.ads.testing});
    throw error;
  } finally { busy = false; }
}

export async function openAdPrivacy(canPresent) {
  if (busy || !canPresent()) return;
  busy = true;
  try {
    const sdk = await import('@capacitor-community/admob');
    const consent = await requestConsent(sdk, canPresent);
    if (!canPresent()) return;
    if (consent.privacyOptionsRequirementStatus !== 'REQUIRED') return 'No additional advertising privacy choices are required at this time.';
    presenting = true;
    await sdk.AdMob.showPrivacyOptionsForm();
    return 'Advertising privacy preferences updated.';
  } finally { presenting = false; busy = false; }
}
