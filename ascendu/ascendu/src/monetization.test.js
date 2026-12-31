import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync, sign} from 'node:crypto';
import {resolveAccount} from '../server/account.js';
import {selectMonetizationConfig, revenueCatId} from './monetizationConfig.js';
import {customerHasPremium, matchingStorePlan, plansFromOffering, purchaseMessage, currentPlans, purchaseWasCancelled, storePlanError} from './monetizationBilling.js';
import {reserveInterstitial, reserveTestReward} from './monetizationAds.js';
import {adultForAds, billingCustomerId, creditVerifiedReward, readRevenueCatPremium, resolveMonetization, subscriptionAccess, verifyAdMobCallback} from '../server/monetization.js';

const day = Date.UTC(2026,11,18,12);
const testEnv = {VITE_LUMORA_MONETIZATION_MODE:'test', VITE_LUMORA_REVENUECAT_TEST_KEY:'test_fixture'};
const sampleIOS = {debug:true, adMobAppId:'ca-app-pub-3940256099942544~1458002511'};
const sampleAndroid = {debug:true, adMobAppId:'ca-app-pub-3940256099942544~3347511713'};
const unit = 'ca-app-pub-1234567890123456/1234567890';
const freeAccount = async () => ({active:false});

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
  const sandbox = selectMonetizationConfig('ios',{...sampleIOS,debug:false},{VITE_LUMORA_MONETIZATION_MODE:'sandbox',VITE_LUMORA_REVENUECAT_IOS_KEY:'appl_fixture'});
  assert.equal(sandbox.apiKey,'appl_fixture');
  assert.equal(sandbox.ads.testing,true);
  assert.equal(sandbox.backendMode,'test');
  const missingBuildInfo = selectMonetizationConfig('ios',{}, {VITE_LUMORA_MONETIZATION_MODE:'sandbox',VITE_LUMORA_REVENUECAT_IOS_KEY:'appl_fixture'});
  assert.equal(missingBuildInfo.apiKey,'appl_fixture');
  assert.equal(missingBuildInfo.ads,null);
  assert.equal(selectMonetizationConfig('ios',{},testEnv).apiKey,null);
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

test('iOS loads priced custom subscriptions from the default offering when no current offering is assigned',async()=>{
  const monthly={identifier:'monthly-custom',packageType:'CUSTOM',product:{identifier:'m',subscriptionPeriod:'P1M',priceString:'$5.00'}};
  const annual={identifier:'annual-custom',packageType:'CUSTOM',product:{identifier:'a',subscriptionPeriod:'P1Y',priceString:'$50.00'}};
  const fallback={identifier:'default',availablePackages:[monthly,annual]};
  const sdk={
    getOfferings:async()=>({current:null,all:{default:fallback}}),
    checkTrialOrIntroductoryPriceEligibility:async()=>{throw new Error('Unavailable');},
  };
  const plans=await currentPlans(sdk,'ios');
  assert.deepEqual(plans.map(({id,price,offeringId,offers})=>[id,price,offeringId,offers]),
    [['monthly','$5.00','default',[]],['yearly','$50.00','default',[]]]);
  assert.deepEqual(await currentPlans(sdk,'android'),[]);
  assert.deepEqual(await currentPlans({...sdk,getOfferings:async()=>({current:{identifier:'assigned'},all:{default:fallback}})},'ios'),[]);
  assert.deepEqual(plansFromOffering({availablePackages:[monthly,{...monthly,identifier:'second'}]}),[]);
});

test('signed Apple builds accept exact, distinct fallback product IDs',()=>{
  const config=selectMonetizationConfig('ios',{debug:false},{
    VITE_LUMORA_MONETIZATION_MODE:'sandbox',VITE_LUMORA_REVENUECAT_IOS_KEY:'appl_fixture',
    VITE_LUMORA_IOS_MONTHLY_PRODUCT_ID:'lumora.monthly',VITE_LUMORA_IOS_ANNUAL_PRODUCT_ID:'lumora.annual',
  });
  assert.deepEqual(config.iosProductIds,{monthly:'lumora.monthly',yearly:'lumora.annual'});
});

test('iOS catalog fallback validates StoreKit intervals and requires review if the source changes',async()=>{
  const monthly={identifier:'lumora.monthly',subscriptionPeriod:'P1M',currencyCode:'USD',price:5,priceString:'$5.00'};
  const annual={identifier:'lumora.annual',subscriptionPeriod:'P12M',currencyCode:'USD',price:50,priceString:'$50.00'};
  let lookup=0;
  const sdk={
    getOfferings:async()=>{throw {code:23};},
    getProducts:async({productIdentifiers})=>{
      lookup++;
      return {products:[monthly,annual].filter(product=>productIdentifiers.includes(product.identifier))};
    },
  };
  const opts={iosProductIds:{monthly:monthly.identifier,yearly:annual.identifier},codes:{CONFIGURATION_ERROR:'23'}};
  const first=await currentPlans(sdk,'ios',opts);
  assert.deepEqual(first.map(plan=>[plan.id,plan.price]),[['monthly','$5.00'],['yearly','$50.00']]);
  assert.equal(matchingStorePlan(first[0],(await currentPlans(sdk,'ios',opts))[0]),true);
  const offering={identifier:'default',monthly:{identifier:'monthly-package',product:monthly}};
  const assigned=await currentPlans({...sdk,getOfferings:async()=>({current:offering})},'ios',opts);
  assert.equal(matchingStorePlan(first[0],assigned[0]),false);
  assert.equal(assigned[1].storeProduct.identifier,annual.identifier);
  assert.equal(lookup,3);
  await assert.rejects(currentPlans({...sdk,getOfferings:async()=>{throw {code:11};}},'ios',opts),{code:11});
  assert.equal(lookup,3);
});

test('iOS catalog reports missing products separately from unsupported product details',async()=>{
  const sdk={getOfferings:async()=>({}),getProducts:async()=>({products:[]})};
  const options={iosProductIds:{monthly:'month',yearly:'year'}};
  await assert.rejects(currentPlans(sdk,'ios',options),{code:'LUMORA_IOS_PRODUCTS_MISSING'});
  sdk.getProducts=async()=>({products:[{identifier:'year',subscriptionPeriod:'P3M',priceString:'$20'}]});
  await assert.rejects(currentPlans(sdk,'ios',options),{code:'LUMORA_IOS_PRODUCT_DETAILS'});
});

test('store configuration and network failures differ from checkout cancellation',()=>{
  const codes={CONFIGURATION_ERROR:'23',NETWORK_ERROR:'10',PURCHASE_CANCELLED_ERROR:'1'};
  assert.match(storePlanError({code:23},codes,'ios'),/Apple/);
  assert.match(storePlanError({code:10},codes,'ios'),/connection/);
  assert.equal(purchaseWasCancelled({code:1},codes),true);
  assert.equal(purchaseWasCancelled({userCancelled:true},codes),true);
  assert.equal(purchaseWasCancelled({code:10},codes),false);
  assert.equal(purchaseWasCancelled({},{}),false);
});

test('checkout requires the same RevenueCat offering, package, product and price displayed to the user',()=>{
  const offering = {identifier:'default', monthly:{
    identifier:'$rc_monthly', product:{identifier:'monthly_us', priceString:'$9.99', price:9.99, currencyCode:'USD'},
  }};
  const [displayed] = plansFromOffering(offering);
  const current = structuredClone(offering);
  assert.equal(matchingStorePlan(displayed,plansFromOffering(current)[0]),true);
  assert.equal(matchingStorePlan(displayed,plansFromOffering({identifier:'default'})[0]),false);
  assert.equal(matchingStorePlan(displayed,plansFromOffering({...current,identifier:'different'})[0]),false);
  current.monthly.product.price = 10.99;
  current.monthly.product.priceString = '$10.99';
  assert.equal(matchingStorePlan(displayed,plansFromOffering(current)[0]),false);
  current.monthly.product = {...offering.monthly.product, identifier:'monthly_replacement'};
  assert.equal(matchingStorePlan(displayed,plansFromOffering(current)[0]),false);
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

test('only server-allowlisted review accounts can receive sandbox entitlement in a production build',async()=>{
  const env={LUMORA_REVENUECAT_PROJECT_ID:'proj_fixture',LUMORA_REVENUECAT_SECRET_KEY:'secret_fixture',
    LUMORA_ALLOW_TEST_MONETIZATION:'true',LUMORA_REVENUECAT_SANDBOX_UIDS:'reviewer'};
  const calls=[];
  const fetcher=async url=>{
    calls.push(new URL(url));
    return {ok:true,json:async()=>({items:[{environment:'sandbox',gives_access:true,ends_at:day+1000,
      entitlements:{items:[{lookup_key:'lumora_premium'}]}}],next_page:null})};
  };
  assert.equal((await readRevenueCatPremium('ordinary','production',env,fetcher)).active,false);
  assert.equal((await readRevenueCatPremium('reviewer','production',env,fetcher)).active,true);
  assert.equal(calls.at(-1).searchParams.get('environment'),'sandbox');
  assert.match(calls.at(-1).pathname,/customers\/reviewer\/subscriptions/);
  assert.equal((await readRevenueCatPremium('reviewer','production',{...env,LUMORA_ALLOW_TEST_MONETIZATION:'false'},fetcher)).active,false);
});

test('advertising eligibility is adult only and date boundaries are exact',()=>{
  const now=new Date(day);
  assert.equal(adultForAds('2008-12-18',now),true);
  assert.equal(adultForAds('2008-12-19',now),false);
  for (const invalid of ['2015-01-01','2008-02-30','',null]) assert.equal(adultForAds(invalid,now),false);
});

test('interstitials reserve every eligible five-minute session, deduplicated per account and mode',()=>{
  const map=new Map();
  const storage={getItem:key=>map.get(key),setItem:(key,value)=>map.set(key,value)};
  map.set('lumora-ad-frequency:production:u1', JSON.stringify({ids:['old'], nextDue:true}));
  const reserve=(id, seconds=300)=>reserveInterstitial(storage,'u1','production',id,seconds);
  assert.equal(reserve('old'),false);
  assert.equal(reserve('short',299),false);
  assert.equal(reserve('a'),true);
  assert.equal(reserve('a'),false);
  const reopened={...storage};
  assert.equal(reserveInterstitial(reopened,'u1','production','b',300),true);
  assert.equal(reserve('b'),false);
  assert.equal(reserveInterstitial(reopened,'u2','production','b',360),true);
  assert.equal(reserveInterstitial(reopened,'u1','test','b',300),true);
  assert.equal(reserve('c'),true);
  assert.equal(reserve('d',450),true);
  assert.equal(reserve(null),false);
  assert.equal(reserveInterstitial({getItem(){throw Error('blocked');}},'u1','production','s',300),false);
  assert.equal(reserveTestReward(storage,'u2',day),true);
  assert.equal(reserveTestReward(storage,'u2',day+1000),false);
});

test('Google SSV rejects forged and incomplete callbacks and verifies genuine ECDSA content',async()=>{
  const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
  const keyId='987654321';
  const mockFetch=async()=>({ok:true,json:async()=>({keys:[{keyId,pem:publicKey.export({type:'spki',format:'pem'})}]})});
  const claimId='a'.repeat(48);
  const content='ad_network=123&ad_unit=1234567890&custom_data='+claimId+'&reward_amount=50&reward_item=coins&timestamp='+day+'&transaction_id=transaction_fixture';
  const signature=sign('sha256',Buffer.from(content),privateKey).toString('base64url');
  const url='/api/admob-ssv?'+content+'&signature='+signature+'&key_id='+keyId;
  assert.deepEqual(await verifyAdMobCallback(url,mockFetch,day),{claimId,transactionId:'transaction_fixture',timestamp:day,rewardCoins:50,adUnit:'1234567890'});
  await assert.rejects(()=>verifyAdMobCallback(url.replace('reward_amount=50','reward_amount=5000'),mockFetch,day),/signature/);
  await assert.rejects(()=>verifyAdMobCallback(url+'&user_id=other',mockFetch,day),/signature/);
  const probe=content.replace(claimId,'lumora-ssv-verification');
  const probeSignature=sign('sha256',Buffer.from(probe),privateKey).toString('base64url');
  assert.equal((await verifyAdMobCallback('/api/admob-ssv?'+probe+'&signature='+probeSignature+'&key_id='+keyId,mockFetch,day)).claimId,'lumora-ssv-verification');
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

test('verified teen age treatment is distinct from an unverified legacy account', async () => {
  const db = fakeDb({
    'launch_accounts/minor': {eligible:true, adsAdultEligible:false, adsAgeCheckedAt:1},
    'launch_accounts/legacy': {eligible:true},
    'usernames/minor': {uid:'minor'},
    'usernames/legacy': {uid:'legacy'},
  });
  const adultBirthDate = {action:'confirmAge', birthDate:'2000-01-01'};
  const env = {LUMORA_ALLOW_TEST_MONETIZATION:'true'};
  for (const uid of ['minor', 'legacy']) {
    const status = await resolveMonetization(db, {uid}, {action:'status', mode:'test'}, env, day, freeAccount);
    assert.equal(status.adsEnabled, true);
    assert.equal(status.adult, false);
    assert.equal(status.ageBand, uid === "minor" ? "teen" : null);
    await resolveAccount(db, {uid}, adultBirthDate);
    await assert.rejects(resolveMonetization(db, {uid}, {
      action:'confirmAdvertisingAge', birthDate:adultBirthDate.birthDate,
    }, env, day, freeAccount), /Unknown monetization action/);
    assert.notEqual(db.records.get('launch_accounts/' + uid).adsAdultEligible, true);
  }

  await resolveAccount(db, {uid:'new-user'}, adultBirthDate);
  const account = db.records.get('launch_accounts/new-user');
  assert.equal(account.adsAdultEligible, true);
  assert.equal('birthDate' in account, false);
});

test('whole-number age checks preserve the eligibility thresholds and store only results', async () => {
  const db = fakeDb({});
  const verify = (uid, input) => resolveAccount(db, {uid}, {action:'confirmAge', ...input});
  for (const invalid of [{age:12}, {age:17.5}, {age:'18'}, {age:null}, {age:-1}, {age:126}, {age:18,birthDate:'2000-01-01'}]) {
    await assert.rejects(verify('invalid', invalid), error => error.status === 422);
  }
  assert.equal(db.records.has('launch_accounts/invalid'), false);

  for (const age of [13, 17, 18]) {
    const uid = 'age-' + age;
    await verify(uid, {age});
    const record = db.records.get('launch_accounts/' + uid);
    assert.equal(record.eligible, true);
    assert.equal(record.adsAdultEligible, age >= 18);
    assert.equal('age' in record, false);
    assert.equal('birthDate' in record, false);
    await verify(uid, {age:25});
    assert.equal(db.records.get('launch_accounts/' + uid).adsAdultEligible, age >= 18);
  }
});

test('the signed dashboard verification claim can confirm setup without accessing a wallet',async()=>{
  const env={LUMORA_ADMOB_IOS_REWARDED_UNIT_ID:unit};
  const event={claimId:'lumora-ssv-verification',transactionId:'dashboard-probe',timestamp:day,rewardCoins:50,adUnit:'1234567890'};
  assert.deepEqual(await creditVerifiedReward(null,event,env,day),{credited:false,verification:true});
  await assert.rejects(()=>creditVerifiedReward(null,{...event,adUnit:'unknown'},env,day),/configuration/);
});

test('a verified reward credits the protected wallet once and cannot be replayed across accounts',async()=>{
  const claimId='b'.repeat(48);
  const fixture={uid:'owner',unit,createdAt:day-1000,expiresAt:day+1000,rewardCoins:50,credited:false};
  const db=fakeDb({'launch_accounts/owner':{eligible:true,adsAdultEligible:true},'usernames/learner':{uid:'owner'},'prefs/learner':{ownerUid:'owner',coins:50},
    ['monetizationRewardRequests/'+claimId]:fixture});
  const event={claimId,transactionId:'unique-google-transaction',timestamp:day,rewardCoins:50,adUnit:'1234567890'};
  const env={LUMORA_ENABLE_PRODUCTION_ADS:'true',LUMORA_ADMOB_IOS_REWARDED_UNIT_ID:unit};
  await assert.rejects(()=>creditVerifiedReward(db,{...event,adUnit:'wrong'},env,day),/match/);
  await assert.rejects(()=>creditVerifiedReward(db,{...event,rewardCoins:25},env,day),/amount/);
  const [first,duplicate]=await Promise.all([creditVerifiedReward(db,event,env,day),creditVerifiedReward(db,event,env,day)]);
  assert.equal(first.credited,true);assert.equal(duplicate.duplicate,true);assert.equal(db.records.get('prefs/learner').coins,100);
  const otherClaim='c'.repeat(48);db.records.set('monetizationRewardRequests/'+otherClaim,{...fixture,credited:false});
  assert.equal((await creditVerifiedReward(db,{...event,claimId:otherClaim},env,day)).duplicate,true);
  assert.equal(db.records.get('prefs/learner').coins,100);
  const legacyClaim='d'.repeat(48);
  const {rewardCoins,...legacyFixture}=fixture;
  db.records.set('monetizationRewardRequests/'+legacyClaim,legacyFixture);
  await creditVerifiedReward(db,{...event,claimId:legacyClaim,transactionId:'legacy',rewardCoins:25},env,day);
  assert.equal(db.records.get('prefs/learner').coins,125);
});

test('known teen and adult Free accounts can claim rewards, verified before credit',async()=>{
  const db=fakeDb({'launch_accounts/owner':{eligible:true,adsAdultEligible:true},'usernames/learner':{uid:'owner'}});
  const env={LUMORA_ENABLE_PRODUCTION_ADS:'true',LUMORA_ADMOB_IOS_REWARDED_UNIT_ID:unit};
  const input={action:'beginReward',mode:'production',platform:'ios',uid:'different-user'};
  await assert.rejects(()=>resolveMonetization(db,{uid:'owner'},input,env,day,async()=>({active:true})),/unavailable/);
  await assert.rejects(()=>resolveMonetization(db,{uid:'owner'},input,env,day,async()=>null),/unavailable/);
  const result=await resolveMonetization(db,{uid:'owner'},input,env,day,freeAccount);
  assert.equal(result.rewardCoins,50);
  assert.equal(db.records.get('monetizationRewardRequests/'+result.claimId).uid,'owner');
  await assert.rejects(()=>resolveMonetization(db,{uid:'owner'},input,env,day+1000,freeAccount),/limit/);
  db.records.set('launch_accounts/owner',{eligible:true,adsAdultEligible:false});
  await assert.rejects(()=>resolveMonetization(db,{uid:'owner'},input,env,day+600000,freeAccount),/unavailable/);
  db.records.set('launch_accounts/owner',{eligible:true,adsAdultEligible:false,adsAgeCheckedAt:day});
  const now=day+600000;
  const teen=await resolveMonetization(db,{uid:'owner'},input,env,now,freeAccount);
  const event={claimId:teen.claimId,transactionId:'teen-fixture',timestamp:now,rewardCoins:50,adUnit:unit};
  assert.equal((await creditVerifiedReward(db,event,env,now)).credited,true);
  assert.equal((await creditVerifiedReward(db,event,env,now)).duplicate,true);
  assert.equal(db.records.get('prefs/learner').coins,50);
});

test('account status returns only the signed-in learner’s community settings when requested', async () => {
  const db = fakeDb({
    'launch_accounts/owner': {
      eligible: true, termsVersion: 1, communitySuspended: true, friendCode: 'OWNER_CODE',
      globalRankingUsername: 'learner', adsAdultEligible: true, welcomeAvailable: true,
    },
    'launch_accounts/other': {eligible: true, friendCode: 'OTHER_CODE'},
    'usernames/learner': {uid: 'owner'},
    'usernames/other': {uid: 'other'},
  });
  assert.deepEqual(await resolveAccount(db, {uid:'owner'}, {action:'status'}), {
    ok:true, eligible:true, username:'learner',
  });
  const request = {action:'status', includeCommunity:true, uid:'other'};
  assert.deepEqual((await resolveAccount(db, {uid:'owner'}, request)).community, {
    termsVersion:1, communitySuspended:true, friendCode:'OWNER_CODE',
  });
  db.records.set('accountDeletionLocks/owner', {locked:true});
  await assert.rejects(resolveAccount(db, {uid:'owner'}, request), error => error.status === 403);
});

test('only adult accounts can consent, account IDs persist for erasure and cannot be supplied by clients',async()=>{
  const db=fakeDb({});
  const change=(uid,enabled)=>resolveAccount(db,{uid},{action:'analyticsConsent',environment:'production',enabled,id:'fake'});
  for(const [uid,age] of [['child',15],['adult',19]]) {
    await resolveAccount(db,{uid},{action:'confirmAge',age,analyticsOptIn:'production'});
  }
  await assert.rejects(change('child',true),e=>e.status===403);
  assert.equal(db.records.get('launch_accounts/child').analytics,undefined);
  const choice=()=>db.records.get('launch_accounts/adult').analytics.production;
  const {id}=choice();
  assert.match(id,/^lumora_[a-f0-9-]{36}$/);
  await change('adult',false);
  await resolveAccount(db,{uid:'adult'},{action:'confirmAge',age:20,analyticsOptIn:'production'});
  assert.equal(choice().enabled,false);
  assert.equal(choice().id,id);
  await change('adult',true);
  assert.equal(choice().enabled,true);
  assert.equal(choice().id,id);
});
