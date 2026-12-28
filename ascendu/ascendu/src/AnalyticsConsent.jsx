import PrivacyPolicyLink from './PrivacyPolicyLink.jsx';
import React, { useEffect, useSyncExternalStore, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from './firebase.js';
import { accountRequest } from './accountApi.js';
import { analytics, config, report } from './analytics.js';

const subscribers = new Set();
let state = {guest:false,adult:false,enabled:false};
const subscribe = fn => { subscribers.add(fn); return ()=>subscribers.delete(fn); };
const snapshot = () => state;
function update(next) {
  state=next;
  subscribers.forEach(fn=>fn());
}

export function withdrawWelcomeConsent() {
  analytics.reset();
  update({...state,enabled:false});
}

const blocked = () => navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
const pendingKey = uid => 'lumora.analytics.withdraw.'+config.environment+'.'+uid;
function pending(uid) {
  try { return !!localStorage.getItem(pendingKey(uid)); } catch { return false; }
}
async function preference(user,enabled) {
  if (!enabled) {
    try { localStorage.setItem(pendingKey(user.uid),'1'); } catch {}
  }
  await accountRequest(user,'analyticsConsent',{environment:config.environment,enabled});
  try { localStorage.removeItem(pendingKey(user.uid)); } catch {}
}
export function ageConfirmation(age) {
  if (age<18) withdrawWelcomeConsent();
  return {age,...(age>=18 && config && analytics.enabled() && !blocked() ? {analyticsOptIn:config.environment} : {})};
}
// Subscribe only in configured builds. One protected account document keeps revocation
// and deletion live across devices without a lookup for each event or session.
export function useAnalytics() {
  useEffect(()=>{
    if (!config) return;
    let stop, owner;
    const unsubscribe=onAuthStateChanged(auth,user=>{
      stop?.();
      const initial=state.guest && state.enabled && !!user;
      if (!initial) analytics.reset();
      owner=user;
      update({guest:!user,enabled:false,adult:false});
      if (!user) return;

      const disable=()=>{
        analytics.reset();
        update({guest:false,adult:false,enabled:false});
      };
      stop=onSnapshot(doc(db,'launch_accounts',user.uid),{includeMetadataChanges:true},snap=>{
        if (owner!==user || auth.currentUser?.uid!==user.uid || snap.metadata.fromCache) return;
        const data=snap.data();
        if (!data?.eligible || data.adsAdultEligible!==true) {
          if (data?.eligible || !initial) disable();
          return;
        }
        const choice=data.analytics?.[config.environment];
        if (pending(user.uid)) {
          analytics.reset();
          update({guest:false,adult:true,enabled:false});
          void preference(user,false).catch(()=>{});
          return;
        }
        const enabled=choice?.enabled===true && !!choice.id && !blocked();
        if (enabled) analytics.allow(choice.id);
        else analytics.reset();
        update({guest:false,adult:true,enabled});
      },()=>{if (owner===user) disable();});
    });
    const online=()=>{
      if(owner && pending(owner.uid)) void preference(owner,false).catch(()=>{});
      else analytics.flush();
    };
    const visible=()=>{ if (!document.hidden) analytics.active(); };
    const runtime=()=>report('application_error',{source:'runtime'});
    const promise=()=>report('application_error',{source:'promise'});
    const sync=()=>report('sync_failed',{source:'preferences'});
    const exit=event=>{if (!event.persisted) analytics.exit();};
    window.addEventListener('online',online);
    window.addEventListener('pagehide',exit);
    window.addEventListener('error',runtime);
    window.addEventListener('unhandledrejection',promise);
    window.addEventListener('lumora-cloud-save-failed',sync);
    document.addEventListener('visibilitychange',visible);
    const timer=setInterval(visible,60000);
    return ()=>{
      owner=null;
      stop?.();
      unsubscribe();
      analytics.reset();
      clearInterval(timer);
      window.removeEventListener('online',online);
      window.removeEventListener('pagehide',exit);
      window.removeEventListener('error',runtime);
      window.removeEventListener('unhandledrejection',promise);
      window.removeEventListener('lumora-cloud-save-failed',sync);
      document.removeEventListener('visibilitychange',visible);
    };
  },[]);
}

export function AnalyticsConsent({welcome=false,flow='journey'}) {
  const {guest,enabled,adult}=useSyncExternalStore(subscribe,snapshot);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  if (!config || (welcome ? !guest || blocked() : !adult)) return null;
  async function change(event) {
    const next=event.target.checked;
    if (!next) withdrawWelcomeConsent();
    if (guest) {
      if (next) { analytics.allow(); analytics.step(1,'setup',flow); }
      update({...state,enabled:next});
      return;
    }
    setBusy(true);
    setError(false);
    try { await preference(auth.currentUser,next); }
    catch { setError(true); }
    finally { setBusy(false); }
  }
  return <div style={{fontSize:13,lineHeight:1.45,padding:'10px 4px',textAlign:'left'}}>
    <label style={{display:'flex',alignItems:'flex-start',gap:9}}>
      <input type="checkbox" checked={enabled} disabled={busy || (blocked() && !enabled)} onChange={change}/>
      <span>{welcome?'I’m 18+ and agree to optional PostHog analytics for setup and my new account.':'Share optional usage analytics with PostHog.'}
        {' '}Includes study duration, feature use, errors, ad and subscription events. Change in Account settings.
        {' '}<PrivacyPolicyLink>Privacy</PrivacyPolicyLink></span>
    </label>
    {error && <p role="alert">Couldn’t update your account. Reconnect to sync your choice.</p>}
  </div>;
}
