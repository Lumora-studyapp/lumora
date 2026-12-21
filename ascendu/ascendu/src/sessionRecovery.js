import { STANDARD_MAX_SESSION_SECONDS } from "./sessionDuration.js";

export function parseActiveSnapshot(raw){
  try{
    const parsed=raw?JSON.parse(raw):null;
    return parsed&&typeof parsed==="object"&&!Array.isArray(parsed)?parsed:null;
  }catch{return null;}
}

export function activeBelongsToUser(active,username){
  if(!active?.username)return true;
  const normalize=value=>String(value||"").trim().normalize("NFC").toLowerCase();
  return normalize(active.username)===normalize(username);
}

export function isLiveElsewhere(active,myTabId,now=Date.now(),staleMs=12_000){
  const age=now-Number(active?.hb);
  return !!(active?.tabId&&active.tabId!==myTabId&&Number.isFinite(age)&&age>=0&&age<staleMs);
}

export function getRecoverableSeconds(active,now=Date.now(),maxSeconds=STANDARD_MAX_SESSION_SECONDS){
  if(!active)return 0;
  const base=Math.max(0,Number(active.base)||0);
  let seconds=base;
  if(!active.paused&&Number.isFinite(Number(active.startTs))&&Number(active.startTs)>0){
    seconds+=Math.max(0,Math.floor((now-Number(active.startTs))/1000));
  }
  return Math.max(0,Math.min(seconds,Math.max(60,Number(maxSeconds)||STANDARD_MAX_SESSION_SECONDS)));
}
