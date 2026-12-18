import {rmSync, writeFileSync} from 'node:fs';

const generated = 'ios/LumoraAdMob.local.xcconfig';
const mode = process.env.VITE_LUMORA_MONETIZATION_MODE || 'off';
const appId = process.env.LUMORA_IOS_ADMOB_APP_ID?.trim();
const productionAds = mode === 'production' && process.env.VITE_LUMORA_ENABLE_PRODUCTION_ADS === 'true';
if (mode === 'test') {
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
