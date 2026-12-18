import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync, sign} from 'node:crypto';
import {selectMonetizationConfig, revenueCatId} from './monetizationConfig.js';
import {customerHasPremium, plansFromOffering, purchaseMessage} from './monetizationBilling.js';
import {reserveInterstitial, reserveTestReward} from './monetizationAds.js';
import {adultForAds, billingCustomerId, creditVerifiedReward, readRevenueCatPremium, resolveMonetization, subscriptionAccess, verifyAdMobCallback} from '../server/monetization.js';

const day = Date.UTC(2026,11,18,12);
const testEnv = {VITE_LUMORA_MONETIZATION_MODE:'test', VITE_LUMORA_REVENUECAT_TEST_KEY:'test_fixture'};
const sampleIOS = {debug:true, adMobAppId:'ca-app-pub-3940256099942544~1458002511'};
const sampleAndroid = {debug:true, adMobAppId:'ca-app-pub-3940256099942544~3347511713'};
const unit = 'ca-app-pub-1234567890123456/1234567890';

test('test keys and demo ads are available only on native debug builds',()=>{
  for (const [platform,native] of [['ios', sampleIOS],['android',sampleAndroid]]) {
    const config = selectMonetizationConfig(platform,native,testEnv);
    assert.equal(config.apiKey,'test_fixture');
    assert.equal(config.ads.testing,true);
    assert.equal(config.backendMode,'test');
    const release = selectMonetizationConfig(platform,{...native,debug:false},testEnv);
    assert.equal(release.apiKey,null);
    assert.equal(release.ads,null);
  }
  const web = selectMonetizationConfig('web',null,testEnv);
  assert.equal(web.apiKey,null);
  assert.equal(web.ads,null);
  assert.equal(web.backendMode,'production');
});

test('production keys and AdMob IDs are matched to the actual native build',()=>{
  const env = {VITE_LUMORA_MONETIZATION_MODE:'production',VITE_LUMORA_ENABLE_PRODUCTION_PAYMENTS:'true',VITE_LUMORA_ENABLE_PRODUCTION_ADS:'true',
    VITE_LUMORA_REVENUECAT_IOS_KEY:'appl_fixture',VITE_LUMORA_REVENUECAT_ANDROID_KEY:'goog_fixture',
    VITE_LUMORA_ADMOB_IOS_APP_ID:'ca-app-pub-1234567890123456~9876543210',VITE_LUMORA_ADMOB_IOS_REWARDED_ID:unit,
    VITE_LUMORA_ADMOB_IOS_INTERSTITIAL_ID:'ca-app-pub-1234567890123456/9999999999'};
  const native = {debug:false,adMobAppId:env.VITE_LUMORA_ADMOB_IOS_APP_ID};
  const config = selectMonetizationConfig('ios',native,env);
  assert.equal(config.apiKey,'appl_fixture'); assert.equal(config.ads.rewarded,unit);
  assert.equal(selectMonetizationConfig('ios',sampleIOS,env).ads,null);
  assert.equal(selectMonetizationConfig('ios',native,{...env,VITE_LUMORA_REVENUECAT_IOS_KEY:'test_wrong'}).apiKey,null);
  assert.equal(selectMonetizationConfig('ios',native,{...env,VITE_LUMORA_ADMOB_IOS_REWARDED_ID:'ca-app-pub-3940256099942544/1712485313'}).ads,null);
  assert.equal(revenueCatId('u1',config),billingCustomerId('u1','production'));
  assert.equal(revenueCatId('u1',selectMonetizationConfig('ios',sampleIOS,testEnv)),billingCustomerId('u1','test'));
});

test('only monthly and annual store packages show localized store prices',()=>{
  const plans = plansFromOffering({availablePackages:[
    {packageType:'MONTHLY',product:{priceString:'$3.49'}},{packageType:'ANNUAL',product:{priceString:'$29.99'}},
    {packageType:'LIFETIME',product:{priceString:'$99.99'}},
  ]});
  assert.deepEqual(plans.map(plan=>[plan.id,plan.pkg.product.priceString]),[['monthly','$3.49'],['yearly','$29.99']]);
  assert.equal(customerHasPremium({entitlements:{active:{lumora_premium:{verification:'FAILED'}}}}),false);
  assert.equal(customerHasPremium({entitlements:{active:{lumora_premium:{isActive:true,verification:'VERIFIED'}}}}),true);
  assert.equal(purchaseMessage({code:'1'}, {PURCHASE_CANCELLED_ERROR:'1',PAYMENT_PENDING_ERROR:'20'}),'Purchase cancelled.');
  assert.match(purchaseMessage({code:'20'}, {PURCHASE_CANCELLED_ERROR:'1',PAYMENT_PENDING_ERROR:'20'}),/pending/);
});

test('RevenueCat authoritative access respects cancellation, expiry, refunds and the exact entitlement',()=>{
  const item={gives_access:true,ends_at:day+1000,auto_renewal_status:'will_not_renew',entitlements:{items:[{lookup_key:'lumora_premium'}]}};
  assert.deepEqual(subscriptionAccess([item]),{active:true,expiresAt:day+1000,renewing:false});
  assert.equal(subscriptionAccess([{...item,gives_access:false}]).active,false);
  assert.equal(subscriptionAccess([{...item,entitlements:{items:[{lookup_key:'wrong'}]}}]).active,false);
  assert.equal(subscriptionAccess([{...item,auto_renewal_status:'will_renew'}]).renewing,true);
});

test('server queries the authenticated account and only its chosen environment',async()=>{
  const env={LUMORA_REVENUECAT_PROJECT_ID:'proj_fixture',LUMORA_REVENUECAT_SECRET_KEY:'secret_fixture',LUMORA_ALLOW_TEST_MONETIZATION:'true'};
  const calls=[];
  const fetcher=async (url,options)=>{calls.push({url:new URL(url),options});return {ok:true,json:async()=>({items:[{environment:'sandbox',gives_access:true,ends_at:day+1000,entitlements:{items:[{lookup_key:'lumora_premium'}]}}],next_page:null})};};
  assert.equal((await readRevenueCatPremium('u1','production',env,fetcher)).active,false);
  assert.equal((await readRevenueCatPremium('u1','test',env,fetcher)).active,true);
  assert.equal(calls[0].url.searchParams.get('environment'),'production');
  assert.match(calls[1].url.pathname,/lumora-test%3Au1/);
  assert.equal(calls[1].options.headers.Authorization,'Bearer secret_fixture');
  assert.equal(await readRevenueCatPremium('u1','test',{},fetcher),null);
});

test('advertising eligibility is adult only and date boundaries are exact',()=>{
  const now=new Date(day);
  assert.equal(adultForAds('2008-12-18',now),true);
  assert.equal(adultForAds('2008-12-19',now),false);
  for (const invalid of ['2015-01-01','2008-02-30','',null]) assert.equal(adultForAds(invalid,now),false);
});

test('interstitials count unique completed sessions, have a cooldown and daily cap',()=>{
  const map=new Map();const storage={getItem:key=>map.get(key),setItem:(key,value)=>map.set(key,value)};
  const policy={sessions:3,cooldownMs:30*60_000,dailyLimit:2};
  const reserve=(id,time=day)=>reserveInterstitial(storage,'u1','production',id,policy,time);
  assert.equal(reserve('a'),false);assert.equal(reserve('a'),false);assert.equal(reserve('b'),false);assert.equal(reserve('c'),true);
  assert.equal(reserve('d'),false);assert.equal(reserve('e'),false);assert.equal(reserve('f'),false);
  assert.equal(reserve('g',day+31*60_000),true);
  assert.equal(reserve('h',day+62*60_000),false);assert.equal(reserve('i',day+62*60_000),false);assert.equal(reserve('j',day+62*60_000),false);
  assert.equal(reserve('k',day+24*60*60_000),true);
  assert.equal(reserveInterstitial({getItem(){throw Error('blocked');}},'u1','production','s',policy,day),false);
  assert.equal(reserveTestReward(storage,'u2',day),true);assert.equal(reserveTestReward(storage,'u2',day+1000),false);
});

test('Google SSV rejects forged and incomplete callbacks and verifies genuine ECDSA content',async()=>{
  const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
  const keyId='987654321';
  const mockFetch=async()=>({ok:true,json:async()=>({keys:[{keyId,pem:publicKey.export({type:'spki',format:'pem'})}]})});
  const claimId='a'.repeat(48);
  const content='ad_network=123&ad_unit=1234567890&custom_data='+claimId+'&reward_amount=25&reward_item=coins&timestamp='+day+'&transaction_id=transaction_fixture';
  const signature=sign('sha256',Buffer.from(content),privateKey).toString('base64url');
  const url='/api/admob-ssv?'+content+'&signature='+signature+'&key_id='+keyId;
  assert.deepEqual(await verifyAdMobCallback(url,mockFetch,day),{claimId,transactionId:'transaction_fixture',timestamp:day,adUnit:'1234567890'});
  await assert.rejects(()=>verifyAdMobCallback(url.replace('reward_amount=25','reward_amount=2500'),mockFetch,day),/signature/);
  await assert.rejects(()=>verifyAdMobCallback(url+'&user_id=other',mockFetch,day),/signature/);
});

function fakeDb(initial) {
  const records=new Map(Object.entries(initial));
  const snapshot=(path,id=path.split('/').at(-1))=>({id,exists:records.has(path),data:()=>records.get(path),get:key=>records.get(path)?.[key]});
  const read=ref=>ref.query?(()=>{const docs=[...records].filter(([path,data])=>path.startsWith(ref.collection+'/')&&data[ref.field]===ref.value).map(([path])=>snapshot(path));return {docs,size:docs.length,empty:docs.length===0};})():snapshot(ref.path);
  const collection=name=>({doc:id=>({path:name+'/'+id,get:async()=>snapshot(name+'/'+id)}),where:(field,_operator,value)=>({limit:()=>({query:true,collection:name,field,value})})});
  let queue=Promise.resolve();
  return {collection,records,runTransaction:callback=>{
    const result=queue.then(()=>callback({get:async ref=>read(ref),getAll:async(...refs)=>refs.map(read),
      set:(ref,value,options)=>records.set(ref.path,options?.merge?{...records.get(ref.path),...value}:value),
      create:(ref,value)=>{assert.equal(records.has(ref.path),false);records.set(ref.path,value);},
      update:(ref,value)=>records.set(ref.path,{...records.get(ref.path),...value})}));queue=result.catch(()=>{});return result;
  }};
}

test('a verified reward credits the protected wallet once and cannot be replayed across accounts',async()=>{
  const claimId='b'.repeat(48);
  const fixture={uid:'owner',unit,createdAt:day-1000,expiresAt:day+1000,credited:false};
  const db=fakeDb({'launch_accounts/owner':{eligible:true,adsAdultEligible:true},'usernames/learner':{uid:'owner'},'prefs/learner':{ownerUid:'owner',coins:50},
    ['monetizationRewardRequests/'+claimId]:fixture});
  const event={claimId,transactionId:'unique-google-transaction',timestamp:day,adUnit:'1234567890'};
  const env={LUMORA_ENABLE_PRODUCTION_ADS:'true',LUMORA_ADMOB_IOS_REWARDED_UNIT_ID:unit};
  await assert.rejects(()=>creditVerifiedReward(db,{...event,adUnit:'wrong'},env,day),/match/);
  const [first,duplicate]=await Promise.all([creditVerifiedReward(db,event,env,day),creditVerifiedReward(db,event,env,day)]);
  assert.equal(first.credited,true);assert.equal(duplicate.duplicate,true);assert.equal(db.records.get('prefs/learner').coins,75);
  const otherClaim='c'.repeat(48);db.records.set('monetizationRewardRequests/'+otherClaim,{...fixture,credited:false});
  assert.equal((await creditVerifiedReward(db,{...event,claimId:otherClaim},env,day)).duplicate,true);
  assert.equal(db.records.get('prefs/learner').coins,75);
});

test('reward requests require a real eligible adult and are rate limited before any callback',async()=>{
  const db=fakeDb({'launch_accounts/owner':{eligible:true,adsAdultEligible:true},'usernames/learner':{uid:'owner'}});
  const env={LUMORA_ENABLE_PRODUCTION_ADS:'true',LUMORA_ADMOB_IOS_REWARDED_UNIT_ID:unit};
  const input={action:'beginReward',mode:'production',platform:'ios',uid:'different-user'};
  const result=await resolveMonetization(db,{uid:'owner'},input,env,day);
  assert.equal(db.records.get('monetizationRewardRequests/'+result.claimId).uid,'owner');
  await assert.rejects(()=>resolveMonetization(db,{uid:'owner'},input,env,day+1000),/limit/);
  db.records.set('launch_accounts/owner',{eligible:true,adsAdultEligible:false});
  await assert.rejects(()=>resolveMonetization(db,{uid:'owner'},input,env,day+600000),/unavailable/);
});
