import { pathToFileURL } from 'node:url';

export function checkAppStoreRelease(env) {
  const expected = {
    VITE_LUMORA_APP_STORE_RELEASE: 'true',
    VITE_LUMORA_MONETIZATION_MODE: 'production',
    VITE_LUMORA_ENABLE_PRODUCTION_PAYMENTS: 'true',
    VITE_LUMORA_ENABLE_PRODUCTION_ADS: 'true',
    VITE_LUMORA_LAUNCH_FUNCTIONS: 'true',
    VITE_LUMORA_SESSION_SAVING: 'true',
    VITE_LUMORA_IOS_APPLE_SIGN_IN: 'true',
  };
  for (const [name, value] of Object.entries(expected)) {
    if (env[name] !== value) throw new Error(name + ' must be ' + value + ' for App Store builds.');
  }
  if (env.VITE_LUMORA_REVENUECAT_TEST_KEY || env.VITE_LUMORA_FUNNEL === 'true' ||
      env.VITE_POSTHOG_ENV || env.VITE_POSTHOG_PROD_KEY || env.VITE_POSTHOG_DEV_KEY) {
    throw new Error('Remove test billing and analytics settings from the App Store build.');
  }
  const appId = env.LUMORA_IOS_ADMOB_APP_ID;
  if (!/^ca-app-pub-\d{16}~\d{10}$/.test(appId || '') || appId.includes('3940256099942544') ||
      appId !== env.VITE_LUMORA_ADMOB_IOS_APP_ID) {
    throw new Error('App Store builds require matching production iOS AdMob app IDs.');
  }
  const publisher = appId.split('~')[0];
  const units = [env.VITE_LUMORA_ADMOB_IOS_REWARDED_ID, env.VITE_LUMORA_ADMOB_IOS_INTERSTITIAL_ID];
  if (units[0] === units[1] || units.some(unit => !/^ca-app-pub-\d{16}\/\d{10}$/.test(unit || '') ||
      !unit.startsWith(publisher + '/'))) {
    throw new Error('Configure distinct production rewarded and interstitial ad units.');
  }
  if (!/^appl_[A-Za-z0-9]+$/.test(env.VITE_LUMORA_REVENUECAT_IOS_KEY || '')) {
    throw new Error('Configure the public Apple billing SDK key.');
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  checkAppStoreRelease(process.env);
  console.log('App Store release environment passed checks.');
}
