import {rmSync, writeFileSync} from 'node:fs';

const generated = 'ios/LumoraAdMob.local.xcconfig';
const mode = process.env.VITE_LUMORA_MONETIZATION_MODE || 'off';
const appId = process.env.LUMORA_IOS_ADMOB_APP_ID?.trim();
const productionAds = mode === 'production' && process.env.VITE_LUMORA_ENABLE_PRODUCTION_ADS === 'true';
const productionPayments = mode === 'production' && process.env.VITE_LUMORA_ENABLE_PRODUCTION_PAYMENTS === 'true';
const storeKey = process.env.VITE_LUMORA_REVENUECAT_IOS_KEY?.trim();
if (!['off','test','sandbox','production'].includes(mode)) throw new Error('Invalid monetization mode.');
if ((mode === 'sandbox' || productionPayments) && !storeKey?.startsWith('appl_')) {
  throw new Error('Configure the public RevenueCat Apple SDK key for iOS subscriptions.');
}
if (productionPayments && process.env.VITE_LUMORA_LAUNCH_FUNCTIONS !== 'true') {
  throw new Error('Enable deployed Lumora launch functions to provide the advertised Premium group benefits.');
}
if (productionAds) {
  const publisher = appId?.split('~')[0];
  const rewarded = process.env.VITE_LUMORA_ADMOB_IOS_REWARDED_ID?.trim();
  const interstitial = process.env.VITE_LUMORA_ADMOB_IOS_INTERSTITIAL_ID?.trim();
  const validUnit = id => /^ca-app-pub-\d{16}\/\d{10}$/.test(id || '') && id.startsWith(publisher + '/');
  if (!validUnit(rewarded) || !validUnit(interstitial) || rewarded === interstitial) {
    throw new Error('Configure distinct rewarded and interstitial ad units under the iOS AdMob publisher.');
  }
}
if (mode === 'test' || mode === 'sandbox') {
  rmSync(generated,{force:true});
  console.log('iOS monetization uses Google demo app configuration.');
} else if (appId) {
  if (!/^ca-app-pub-\d{16}~\d{10}$/.test(appId)) throw new Error('Invalid LUMORA_IOS_ADMOB_APP_ID');
  if (productionAds && (appId.includes('3940256099942544') || appId !== process.env.VITE_LUMORA_ADMOB_IOS_APP_ID)) throw new Error('Production iOS AdMob App IDs must match.');
  writeFileSync(generated,'LUMORA_IOS_ADMOB_APP_ID = '+appId+'\n');
} else {
  if (productionAds) throw new Error('Set LUMORA_IOS_ADMOB_APP_ID before enabling production advertisements.');
  rmSync(generated,{force:true});
}
