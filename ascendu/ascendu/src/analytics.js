import { Capacitor } from '@capacitor/core';

export function analyticsConfig(env = {}) {
  if (env.VITE_LUMORA_APP_STORE_RELEASE === 'true') return null;
  const environment = env.VITE_POSTHOG_ENV;
  if (!['production','development'].includes(environment)) return null;
  if (environment === 'production' && (env.VITE_LUMORA_ENABLE_POSTHOG_PRODUCTION !== 'true' || env.DEV || ['test','sandbox'].includes(env.VITE_LUMORA_MONETIZATION_MODE))) return null;
  const key = environment === 'production' ? env.VITE_POSTHOG_PROD_KEY : env.VITE_POSTHOG_DEV_KEY;
  const host = env.VITE_POSTHOG_HOST;
  if (!/^phc_[a-zA-Z0-9_-]+$/.test(key) || env.VITE_POSTHOG_PROD_KEY === env.VITE_POSTHOG_DEV_KEY ||
      !['https://us.i.posthog.com','https://eu.i.posthog.com'].includes(host)) return null;
  return {environment,key,host};
}

const events = new Set([
  'daily_active','onboarding_step','onboarding_completed','onboarding_exited','account_created',
  'study_session_started','study_session_completed','study_session_discarded','streak_changed','achievement_unlocked','achievements_opened',
  'shop_opened','shop_purchase','character_selected','character_customised','character_upgraded',
  'leaderboard_viewed','leaderboard_period','friend_action','group_action',
  'paywall_viewed','paywall_dismissed','checkout_started','checkout_result','subscription_managed','restore_requested',
  'ad_impression','ad_dismissed','ad_failed','post_ad_study',
  'notification_permission','notification_opened','application_error','sync_failed',
]);
const choices = {
  platform:['ios','android','web'], environment:['production','development'],
  mode:['countdown','stopwatch','pomodoro'], section:['global','friends','groups'],
  period:['weekly','allTime','past'], plan:['monthly','yearly'],
  action:['send','accept','decline','cancel','remove','join','create','transfer','refresh','leave','delete'],
  placement:['onboarding','app'], format:['interstitial','rewarded'], item:['character','background','coins'],
  outcome:['granted','denied','default','prompt','cancelled','received','failed'],
  source:['runtime','promise','render','study','preferences','history','community','wallet','notifications','auth'],
  flow:['journey','legacy'], screen:['setup','age','account','apply','offer','finish','guest','import'],
};
const numbers = {seconds:604800,minutes:10080,days:36500,step:22,count:100,elapsed_seconds:86400,character_index:500,badge_index:500};
export function cleanProperties(input = {}) {
  const result = {};
  for (const [key, allowed] of Object.entries(choices)) if (allowed.includes(input[key])) result[key] = input[key];
  for (const [key, max] of Object.entries(numbers)) {
    if (Number.isFinite(input[key]) && input[key]>=0 && input[key]<=max) result[key] = input[key];
  }
  for (const key of ['success','earned','testing','recovered','is_replay']) if (typeof input[key]==='boolean') result[key]=input[key];
  return result;
}

// Rebuild the SDK envelope too. URLs can contain invite codes, auth tokens or deletion receipts.
export function beforeSend(data) {
  if (!events.has(data.event) && data.event !== '$identify') return null;
  const properties = cleanProperties(data.properties);
  for (const key of ['token','distinct_id','$anon_distinct_id','$device_id','$user_id','$session_id','$insert_id','$lib','$lib_version','$process_person_profile','$is_identified']) {
    if (data.properties[key] != null) properties[key] = data.properties[key];
  }
  properties.$geoip_disable = true;
  return {event:data.event, properties, uuid:data.uuid, timestamp:data.timestamp};
}

export function createAnalytics(config, {
  load = import.meta.env?.VITE_LUMORA_APP_STORE_RELEASE === 'true'
    ? undefined
    : () => import('posthog-js/dist/module.slim.no-external.js').then(m=>m.default),
  platform = Capacitor.getPlatform(), online = () => globalThis.navigator?.onLine !== false,
  now = Date.now,
} = {}) {
  let sdk, loading, enabled=false, identity, currentStep, lastAd, day, completed=false;
  const pending=[], recent=new Map();
  function reset() {
    enabled=false;
    pending.length=0;
    recent.clear();
    identity=currentStep=lastAd=day=undefined;
    completed=false;
    try { sdk?.reset(true); } catch { sdk=undefined; }
  }
  function flush() {
    try {
      if (!enabled || !online() || !pending.length) return;
      if (!sdk) {
        if (!loading) loading = Promise.resolve().then(load).then(client=>{
          if (!enabled) return;
          sdk=client.init(config.key,{
            api_host:config.host, persistence:'memory', person_profiles:'identified_only',
            autocapture:false, capture_pageview:false, capture_pageleave:false, capture_performance:false,
            capture_exceptions:false, disable_session_recording:true, disable_surveys:true,
            disable_external_dependency_loading:true, advanced_disable_flags:true, disable_geoip:true,
            save_referrer:false, store_google:false, request_batching:false, before_send:beforeSend,
          });
          if (sdk) flush();
        }).catch(reset).finally(()=>{loading=null;});
        return;
      }
      while (pending.length && enabled) {
        const {event,properties,time,id}=pending.shift();
        if (id) sdk.identify(id);
        else sdk.capture(event,properties,{timestamp:new Date(time)});
      }
    } catch { reset(); }
  }
  function capture(event, props={}, duplicateKey, windowMs=60000) {
    try {
      if (!enabled || !events.has(event)) return;
      const time=now();
      const key=duplicateKey || (['sync_failed','application_error'].includes(event) ? event+props.source : null);
      if (key) {
        if (time-recent.get(key)<windowMs) return;
        if (recent.size>=128) recent.delete(recent.keys().next().value);
        recent.set(key,time);
      }
      if (pending.length>=64) return;
      pending.push({event,properties:cleanProperties({...props,platform,environment:config.environment}),time});
      if (event==='ad_dismissed') lastAd={time,format:props.format};
      if (event==='study_session_started' && lastAd) {
        const elapsed_seconds=Math.floor((time-lastAd.time)/1000);
        const {format}=lastAd;
        lastAd=null;
        if (elapsed_seconds<=86400) capture('post_ad_study',{format,elapsed_seconds});
      }
      flush();
    } catch { /* Never interrupt app actions. */ }
  }
  function active() {
    if (!enabled) return;
    const today=new Date(now()).toISOString().slice(0,10);
    if (day!==today) { day=today; capture('daily_active'); }
    flush();
  }
  function allow(id=null) {
    if (!config || (id!==null && !/^lumora_[0-9a-f-]{36}$/.test(id))) return reset();
    if (enabled && identity===id) return;
    if (identity) reset();
    enabled=true;
    identity=id;
    if (id) pending.push({id});
    active();
  }
  function step(step,screen='setup',flow='journey') {
    if (!enabled || completed || (currentStep?.screen===screen && currentStep.step===step)) return;
    currentStep={step,screen,flow};
    capture('onboarding_step',currentStep,flow+screen+step,86400000);
  }
  function exit() {
    if (currentStep) capture('onboarding_exited',currentStep,'exit',5000);
    currentStep=undefined;
  }
  function complete() {
    if (!enabled || completed) return;
    completed=true;
    capture('onboarding_completed',{...currentStep,is_replay:false});
    currentStep=undefined;
  }
  return {allow,reset,capture,active,flush,step,exit,complete,enabled:()=>enabled};
}

export const config=analyticsConfig(import.meta.env);
export const analytics=createAnalytics(config);
export const report=analytics.capture;
export function studyEvent(event,entry,recovered=false) {
  const mode=entry.timerMode==='pomodoro'?'pomodoro':entry.mode==='timer'?'countdown':'stopwatch';
  const seconds=entry.secs;
  report(event,{mode,seconds,minutes:seconds/60,recovered},event+entry.sessionId,86400000);
}
export function permissionResult(outcome) { report('notification_permission',{outcome}); }
