import test from 'node:test';
import assert from 'node:assert/strict';
import { checkAppStoreRelease } from '../scripts/check-app-store-release.mjs';
import { analyticsConfig } from './analytics.js';
import { readGuestAgeEligibility, rememberGuestAgeEligibility } from './studyAge.js';
import { ensureAds } from './monetizationAds.js';
import vendors from '../functions/accountDeletionVendors.cjs';

test('guest age confirmation accepts 13 and older and stores only the eligibility result', () => {
  const values = new Map();
  const storage = {getItem:key => values.get(key), setItem:(key,value) => values.set(key,value)};
  assert.equal(readGuestAgeEligibility(storage), false);
  for (const age of [12, 12.9, null, '17', 126]) assert.equal(rememberGuestAgeEligibility(storage, age), false);
  assert.equal(values.size, 0);
  for (const age of [13, 17, 18]) assert.equal(rememberGuestAgeEligibility(storage, age), true);
  assert.equal(readGuestAgeEligibility(storage), true);
  assert.deepEqual([...values.values()], ['eligible']);
});

test('ads apply the age band in the consent SDK and ads SDK, including account switches', async () => {
  const consent = [];
  const initialization = [];
  let result = { canRequestAds:true, status:'NOT_REQUIRED' };
  const sdk = {
    AdmobConsentStatus:{UNKNOWN:'UNKNOWN', REQUIRED:'REQUIRED'},
    MaxAdContentRating:{General:'General'},
    AdMob:{
      requestConsentInfo:async options => {consent.push(options);return result;},
      initialize:async options => initialization.push(options),
    },
  };
  for (const ageBand of [null,'under13']) assert.equal(await ensureAds(sdk,false,()=>true,ageBand),false);
  assert.equal(consent.length,0);
  assert.equal(await ensureAds(sdk,false,()=>true,'teen'),true);
  assert.equal(await ensureAds(sdk,false,()=>true,'adult'),true);
  assert.equal(await ensureAds(sdk,false,()=>true,'teen'),true);
  assert.deepEqual(consent.map(o=>o.tagForUnderAgeOfConsent),[true,false,true]);
  assert.deepEqual(initialization.map(o=>o.tagForUnderAgeOfConsent),[true,false,true]);
  result = {canRequestAds:false,status:'REQUIRED'};
  assert.equal(await ensureAds(sdk,false,()=>true,'adult'),false);
  assert.equal(initialization.length,3);
  assert.equal(await ensureAds(sdk,false,()=>false,'teen'),false);
});

test('the App Store configuration requires live billing and ads and disables analytics', () => {
  const env = {
    VITE_LUMORA_APP_STORE_RELEASE:'true',
    VITE_LUMORA_MONETIZATION_MODE:'production',
    VITE_LUMORA_ENABLE_PRODUCTION_PAYMENTS:'true',
    VITE_LUMORA_ENABLE_PRODUCTION_ADS:'true',
    VITE_LUMORA_LAUNCH_FUNCTIONS:'true',
    VITE_LUMORA_SESSION_SAVING:'true',
    VITE_LUMORA_IOS_APPLE_SIGN_IN:'true',
    LUMORA_IOS_ADMOB_APP_ID:'ca-app-pub-1234567890123456~1234567890',
    VITE_LUMORA_ADMOB_IOS_APP_ID:'ca-app-pub-1234567890123456~1234567890',
    VITE_LUMORA_ADMOB_IOS_REWARDED_ID:'ca-app-pub-1234567890123456/1234567890',
    VITE_LUMORA_ADMOB_IOS_INTERSTITIAL_ID:'ca-app-pub-1234567890123456/0987654321',
    VITE_LUMORA_REVENUECAT_IOS_KEY:'appl_fixture',
  };
  assert.doesNotThrow(()=>checkAppStoreRelease(env));
  for (const patch of [
    {VITE_LUMORA_MONETIZATION_MODE:'sandbox'}, {VITE_LUMORA_ENABLE_PRODUCTION_ADS:'false'},
    {VITE_LUMORA_REVENUECAT_IOS_KEY:'test_fixture'}, {VITE_LUMORA_REVENUECAT_TEST_KEY:'test_fixture'},
    {VITE_LUMORA_FUNNEL:'true'}, {VITE_POSTHOG_PROD_KEY:'phc_fixture'},
    {VITE_LUMORA_ADMOB_IOS_REWARDED_ID:env.VITE_LUMORA_ADMOB_IOS_INTERSTITIAL_ID},
    {VITE_LUMORA_ADMOB_IOS_APP_ID:'ca-app-pub-3940256099942544~1458002511'},
  ]) assert.throws(()=>checkAppStoreRelease({...env,...patch}));
  const analytics = {
    VITE_LUMORA_ENABLE_POSTHOG_PRODUCTION:'true',VITE_POSTHOG_ENV:'production',VITE_POSTHOG_PROD_KEY:'phc_fixture',
    VITE_POSTHOG_HOST:'https://us.i.posthog.com',
  };
  assert.ok(analyticsConfig(analytics));
  assert.equal(analyticsConfig({...env,...analytics}),null);
});

test('vendor erasure retries remaining providers and never marks a failure complete', async () => {
  const calls = [];
  const state = {revenueCat:'pending',postHog:'pending',analytics:{production:{id:'fixture'}}};
  const providers = {
    revenueCat:async id => calls.push(id),
    postHog:async () => {throw new Error('temporary provider failure');},
  };
  const checkpoint = async provider => {state[provider]='complete';};
  await assert.rejects(vendors.processVendorErasure(state,'user',providers,checkpoint),/temporary/);
  assert.equal(state.postHog,'pending');
  assert.equal(state.revenueCat,'complete');
  await vendors.processVendorErasure(state,'user',{...providers,postHog:async () => calls.push('postHog')},checkpoint);
  assert.deepEqual(calls,['user','lumora-test:user','postHog']);
  assert.equal(state.postHog,'complete');
  const another = {revenueCat:'pending',postHog:'pending'};
  await assert.rejects(vendors.processVendorErasure(another,'user',{
    revenueCat:async () => {throw new Error('billing service unavailable');},
    postHog:async () => {},
  },async provider => {another[provider]='complete';}),/billing/);
  assert.deepEqual(another,{revenueCat:'pending',postHog:'complete'});
});

test('RevenueCat erasure accepts a previously removed customer and retries service errors', async () => {
  let calls = 0;
  await vendors.eraseRevenueCatCustomer('projFixture','erasure-fixture','lumora-test:fixture',async (url,options)=>{
    calls++;
    assert.equal(url,'https://api.revenuecat.com/v2/projects/projFixture/customers/lumora-test%3Afixture');
    assert.equal(options.method,'DELETE');
    return {ok:false,status:404};
  });
  assert.equal(calls,1);
  await assert.rejects(vendors.eraseRevenueCatCustomer('projFixture','erasure-fixture','fixture',async ()=>({ok:false,status:429})),/erasure failed/);
});
