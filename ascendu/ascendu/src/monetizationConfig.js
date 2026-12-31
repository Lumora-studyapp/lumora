import { Capacitor, registerPlugin } from '@capacitor/core';

export const PREMIUM_ENTITLEMENT = 'lumora_premium';
export const BONUS_COINS = 50;
const buildInfo = registerPlugin('LumoraBuildInfo');
const SAMPLE_PUBLISHER = 'ca-app-pub-3940256099942544';
const DEMO_ADS = {
  ios:{appId:SAMPLE_PUBLISHER+'~1458002511', rewarded:SAMPLE_PUBLISHER+'/1712485313', interstitial:SAMPLE_PUBLISHER+'/4411468910'},
  android:{appId:SAMPLE_PUBLISHER+'~3347511713', rewarded:SAMPLE_PUBLISHER+'/5224354917', interstitial:SAMPLE_PUBLISHER+'/1033173712'},
};

export function selectMonetizationConfig(platform, native, env = {}) {
  const settings = {platform, mode:'off', backendMode:'production', apiKey:null, ads:null};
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
    if (native.adMobAppId === DEMO_ADS[platform].appId) settings.ads = {...DEMO_ADS[platform], testing:true};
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
      native.adMobAppId === expectedAppId && publisher !== SAMPLE_PUBLISHER && validUnit(rewarded) && validUnit(interstitial) && rewarded !== interstitial) {
      settings.ads = {appId:expectedAppId, rewarded, interstitial, testing:false};
    }
  }
  if (platform === 'ios' && settings.apiKey?.startsWith('appl_')) {
    const monthly = env.VITE_LUMORA_IOS_MONTHLY_PRODUCT_ID?.trim();
    const yearly = env.VITE_LUMORA_IOS_ANNUAL_PRODUCT_ID?.trim();
    const valid = id => /^[A-Za-z0-9._-]{1,100}$/.test(id ?? '');
    if (valid(monthly) && valid(yearly) && monthly !== yearly) settings.iosProductIds = {monthly, yearly};
  }
  return settings;
}

export async function loadMonetizationConfig() {
  const platform = Capacitor.getPlatform();
  if (!Capacitor.isNativePlatform()) return selectMonetizationConfig(platform, null, import.meta.env);
  const info = await buildInfo.get().catch(() => null);
  // Capacitor confirms this is native. Missing auxiliary build metadata should
  // not hide Apple sandbox products; debug and production gates still require
  // their explicit native flags, and ads require the matching app ID.
  return selectMonetizationConfig(platform, info ?? {}, import.meta.env);
}

export const revenueCatId = (uid, config) => config.backendMode === 'test' ? 'lumora-test:' + uid : uid;
