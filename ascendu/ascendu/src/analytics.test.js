import test from 'node:test';
import assert from 'node:assert/strict';
import {analyticsConfig,beforeSend,createAnalytics} from './analytics.js';
import {display} from './monetizationAds.js';
import {authorized,recordSubscription} from '../server/subscriptionAnalytics.js';
import deletion from '../functions/analyticsDeletion.cjs';

const id='lumora_12345678-1234-4234-8234-123456789abc';
const dev={VITE_POSTHOG_HOST:'https://us.i.posthog.com',VITE_POSTHOG_ENV:'development',VITE_POSTHOG_DEV_KEY:'phc_dev'};
const config=analyticsConfig(dev);
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(platform='web') {
  const calls=[];
  let online=true,time=100000;
  const sdk={
    init(key,options) {
      assert.equal(options.autocapture,false);
      assert.equal(options.disable_session_recording,true);
      assert.equal(options.persistence,'memory');
      assert.equal(key,'phc_dev');
      return sdk;
    },
    identify:id=>calls.push(['identify',id]),
    reset:()=>calls.push(['reset']),
    capture:(...args)=>calls.push(args),
  };
  const service=createAnalytics(config,{platform,load:async()=>sdk,online:()=>online,now:()=>time});
  return {service,calls,sdk,network:value=>online=value,tick:ms=>time+=ms};
}
test('analytics is disabled without the correct project and disallows private keys and arbitrary hosts',()=>{
  assert.equal(analyticsConfig(),null);
  assert.equal(analyticsConfig({...dev,VITE_POSTHOG_HOST:'https://example.org'}),null);
  assert.equal(analyticsConfig({...dev,VITE_POSTHOG_DEV_KEY:'phx_secret'}),null);
  assert.equal(analyticsConfig({...dev,VITE_POSTHOG_PROD_KEY:'phc_dev'}),null);
  const prod={VITE_LUMORA_ENABLE_POSTHOG_PRODUCTION:'true',VITE_POSTHOG_HOST:'https://us.i.posthog.com',VITE_POSTHOG_ENV:'production',VITE_POSTHOG_PROD_KEY:'phc_prod'};
  assert.equal(analyticsConfig({...prod,DEV:true}),null);
  assert.equal(analyticsConfig(prod).key,'phc_prod');
  assert.equal(analyticsConfig({...prod,VITE_LUMORA_ENABLE_POSTHOG_PRODUCTION:undefined}),null);
});
test('only allowlisted properties survive SDK enrichment',()=>{
  const result=beforeSend({event:'application_error',properties:{source:'render',mode:'secret',seconds:-1,uid:'secret',
    name:'secret',message:'secret',stack:'secret',$current_url:'secret',$set:{name:'secret'}},$set_once:{name:'secret'}});
  assert.deepEqual(result.properties,{source:'render',$geoip_disable:true});
  assert.equal(JSON.stringify(result).includes('secret'),false);
  assert.equal(beforeSend({event:'$autocapture'}),null);
});
for(const platform of ['web','ios','android'])test(platform+' anonymous merge, logout, switch and offline revocation',async()=>{
  const {service:a,calls,network}=fixture(platform);
  a.capture('study_session_started');
  assert.deepEqual(calls,[]);
  network(false);
  a.allow(); a.step(1); a.step(1); a.allow(id); a.allow(id); a.step(2); a.complete(); a.complete();
  assert.deepEqual(calls,[]);
  network(true); a.flush(); await settle();
  assert.deepEqual(calls.map(c=>c[0]),['daily_active','onboarding_step','identify','onboarding_step','onboarding_completed']);
  assert.equal(calls[0][1].platform,platform);
  a.allow(id.replace('abc','def'));
  assert.deepEqual(calls.slice(-3).map(c=>c[0]),['reset','identify','daily_active']);
  network(false); a.capture('study_session_completed'); a.reset(); network(true); a.flush();
  a.capture('study_session_started');
  assert.equal(calls.at(-1)[0],'reset');
});
test('abandonment signal is separate from completion and repeated errors are throttled',async()=>{
  const {service:a,calls,tick}=fixture();
  a.allow();a.step(4);a.exit();a.exit();
  for(let i=0;i<100;i++)a.capture('sync_failed',{source:'study'});
  tick(86400000);a.active();a.active();
  await settle();
  assert.deepEqual(calls.map(c=>c[0]),['daily_active','onboarding_step','onboarding_exited','sync_failed','daily_active']);
  assert.equal(calls[2][1].step,4);
});
test('SDK import, runtime and storage failures cannot break study',async()=>{
  const unavailable=createAnalytics(config,{load:async()=>{throw Error('offline')}});
  unavailable.allow(); await settle(); assert.equal(unavailable.enabled(),false);
  const {sdk,service}=fixture();
  service.allow();await settle();
  sdk.capture=sdk.reset=()=>{throw Error('unavailable')};
  assert.doesNotThrow(()=>service.capture('study_session_started'));
  assert.equal(service.enabled(),false);
});
for(const kind of ['rewarded','interstitial'])test(kind+' native impression, terminal callbacks and next study',async()=>{
  const {service:a,calls,tick}=fixture();
  a.allow();await settle();
  const listeners={};
  const events={AdImpression:'impression',Dismissed:'dismissed',FailedToShow:'failed',Rewarded:'reward'};
  const show=async()=>{listeners.impression();listeners.impression();listeners.reward?.();listeners.dismissed()};
  const bridge={addListener:async(name,fn)=>{listeners[name]=fn;return {remove:()=>delete listeners[name]}},
    showInterstitial:show,showRewardVideoAd:show};
  const sdk={AdMob:bridge,RewardAdPluginEvents:events,InterstitialAdPluginEvents:events};
  const run=()=>display(sdk,kind,'fixture',()=>true,true,a.capture);
  assert.deepEqual(await run(),{shown:true,earned:kind==='rewarded'});
  assert.deepEqual(listeners,{});
  tick(5000);a.capture('study_session_started');a.capture('study_session_started');
  bridge.showInterstitial=bridge.showRewardVideoAd=async()=>listeners.failed();
  assert.equal((await run()).shown,false);
  assert.deepEqual(calls.map(c=>c[0]),['daily_active','ad_impression','ad_dismissed','study_session_started','post_ad_study','study_session_started','ad_failed']);
  assert.equal(calls[4][1].elapsed_seconds,5);
});
test('RevenueCat requires a configured bearer, scopes consent and preserves UUID on retries',async()=>{
  const secret='a'.repeat(48);
  assert.equal(authorized('Bearer '+secret,secret),true);
  assert.equal(authorized('Bearer '+secret,'b'.repeat(48)),false);
  assert.equal(authorized('Bearer undefined'),false);
  const env={POSTHOG_ENABLE_PRODUCTION:'true',POSTHOG_PROD_KEY:'phc_prod',POSTHOG_DEV_KEY:'phc_dev'};
  const choice={enabled:true,updatedAt:100,id};
  const data={eligible:true,adsAdultEligible:true,analytics:{production:choice,development:choice}};
  const lock={exists:false};
  const db={collection:()=>({doc:uid=>{assert.equal(uid,'private');return uid}}),
    getAll:async()=>[{exists:true,get:key=>data[key]},lock]};
  const event={environment:'PRODUCTION',app_user_id:'private',entitlement_ids:['lumora_premium'],
    id:'12345678-1234-4234-8234-123456789ABC',event_timestamp_ms:500,store:'APP_STORE'};
  const sent=[];
  const run=patch=>recordSubscription({...event,type:'INITIAL_PURCHASE',...patch},db,env,async(url,options)=>{
    sent.push(JSON.parse(options.body));return {ok:true};
  });
  await run({period_type:'TRIAL'});await run({type:'RENEWAL',is_trial_conversion:true});
  await run({type:'RENEWAL'});await run({type:'CANCELLATION'});await run({type:'EXPIRATION'});
  await run({environment:'SANDBOX',app_user_id:'lumora-test:private'});
  assert.deepEqual(sent.map(row=>row.event),['trial_started','subscription_purchased','subscription_renewed','subscription_cancelled','subscription_expired','subscription_purchased']);
  assert.equal(sent.at(-1).api_key,'phc_dev');
  assert.ok(sent.every(row=>row.uuid===event.id.toLowerCase() && row.properties.distinct_id===id));
  assert.ok(!JSON.stringify(sent).includes('private'));
  await run({type:'TEST'});await run({event_timestamp_ms:99});await run({entitlement_ids:[]});
  lock.exists=true;await run({});lock.exists=false;
  data.adsAdultEligible=false;await run({});data.adsAdultEligible=true;
  choice.enabled=false;await run({});
  assert.equal(sent.length,6);
});
test('erasure handles a previously opted-out profile and requests event removal',async()=>{
  const calls=[];
  await deletion.eraseAnalytics({production:{enabled:false,id}},{production:{region:'eu',id:123,token:'private'}},async(url,options)=>{
    calls.push([url,options.method]);return {ok:true,json:async()=>({results:[{id:'123',distinct_ids:[id]}]})};
  });
  assert.deepEqual(calls[1],['https://eu.posthog.com/api/projects/123/persons/123/?delete_events=true','DELETE']);
});
