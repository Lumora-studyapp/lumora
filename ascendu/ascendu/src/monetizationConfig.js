import { Capacitor, registerPlugin } from '@capacitor/core';

export const PREMIUM_ENTITLEMENT = 'lumora_premium';
export const BONUS_COINS = 25;
const buildInfo = registerPlugin('LumoraBuildInfo');
const SAMPLE_PUBLISHER = 'ca-app-pub-3940256099942544';
const DEMO_ADS = {
  ios:{appId:SAMPLE_PUBLISHER+'~1458002511', rewarded:SAMPLE_PUBLISHER+'/1712485313', interstitial:SAMPLE_PUBLISHER+'/4411468910'},
  android:{appId:SAMPLE_PUBLISHER+'~3347511713', rewarded:SAMPLE_PUBLISHER+'/5224354917', interstitial:SAMPLE_PUBLISHER+'/1033173712'},
};

const boundedNumber = (value, fallback, min, max) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) && value !== '' && value != null ? Math.min(max, Math.max(min, Math.trunc(numeric))) : fallback;
};

export function selectMonetizationConfig(platform, native, env = {}) {
  const settings = {platform, mode:'off', backendMode:'production', apiKey:null, ads:null,
    frequency:{sessions:boundedNumber(env.VITE_LUMORA_AD_EVERY_SESSIONS, 3, 3, 30),
      cooldownMs:boundedNumber(env.VITE_LUMORA_AD_COOLDOWN_MINUTES, 30, 15, 240) * 60_000,
      dailyLimit:boundedNumber(env.VITE_LUMORA_AD_DAILY_LIMIT, 3, 1, 5)}};
  if (!['ios','android'].includes(platform) || !native) return settings;
  const requested = env.VITE_LUMORA_MONETIZATION_MODE;
  const platformPrefix = platform === 'ios' ? 'IOS' : 'ANDROID';
  const storeKey = env['VITE_LUMORA_REVENUECAT_' + platformPrefix + '_KEY']?.trim();
  const validStoreKey = storeKey?.startsWith(platform === 'ios' ? 'appl_' : 'goog_');
  if (requested === 'test' && native.debug === true) {
    const testKey = env.VITE_LUMORA_REVENUECAT_TEST_KEY?.trim();
    settings.mode = 'test';
    settings.backendMode = 'test';
    settings.apiKey = testKey?.startsWith('test_') ? testKey : null;
    if (native.adMobAppId === DEMO_ADS[platform].appId) settings.ads = {...DEMO_ADS[platform], testing:true};
  } else if (requested === 'sandbox' && validStoreKey) {
    settings.mode = 'sandbox';
    settings.backendMode = 'test';
    settings.apiKey = storeKey;
  } else if (requested === 'production' && native.debug === false) {
    settings.mode = 'production';
    if (validStoreKey) settings.apiKey = storeKey;
    settings.productionPurchases = env.VITE_LUMORA_ENABLE_PRODUCTION_PAYMENTS === 'true';
    const expectedAppId = env['VITE_LUMORA_ADMOB_' + platformPrefix + '_APP_ID']?.trim();
    const rewarded = env['VITE_LUMORA_ADMOB_' + platformPrefix + '_REWARDED_ID']?.trim();
    const interstitial = env['VITE_LUMORA_ADMOB_' + platformPrefix + '_INTERSTITIAL_ID']?.trim();
    const publisher = expectedAppId?.split('~')[0];
    const validUnit = id => /^ca-app-pub-\d{16}\/\d{10}$/.test(id || '') && id.startsWith(publisher + '/');
    if (env.VITE_LUMORA_ENABLE_PRODUCTION_ADS === 'true' && /^ca-app-pub-\d{16}~\d{10}$/.test(expectedAppId || '') &&
      native.adMobAppId === expectedAppId && publisher !== SAMPLE_PUBLISHER && validUnit(rewarded) && validUnit(interstitial)) {
      settings.ads = {appId:expectedAppId, rewarded, interstitial, testing:false};
    }
  }
  return settings;
}

export async function loadMonetizationConfig() {
  const platform = Capacitor.getPlatform();
  if (!Capacitor.isNativePlatform()) return selectMonetizationConfig(platform, null, import.meta.env);
  const info = await buildInfo.get().catch(() => null);
  return selectMonetizationConfig(platform, info, import.meta.env);
}

export const revenueCatId = (uid, config) => config.backendMode === 'test' ? 'lumora-test:' + uid : uid;
