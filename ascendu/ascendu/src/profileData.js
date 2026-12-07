import {doc,getDoc} from "firebase/firestore";
import {ref,getBlob} from "firebase/storage";
import {db,storage} from "./firebase.js";

const DEFAULT_PROFILE={bio:"",accent:"#63317D",background:"#F8F3FC",text:"#271535",title:"",pinned:[],sections:["highlights","records","badges"],photo:false,banner:false};
const profileCache=new Map();
const imageCache=new Map();
const safeUser=username=>String(username||"").trim().normalize("NFC").toLowerCase();
const profileKey=username=>safeUser(username);
const imagePath=(username,kind)=>`study_profiles/${safeUser(username)}/${kind}.webp`;

function trimCache(cache,maxEntries){
  while(cache.size>maxEntries)cache.delete(cache.keys().next().value);
}

export async function loadStudyProfile(username){
  const key=profileKey(username),cached=profileCache.get(key);
  if(cached&&cached.expiresAt>Date.now())return cached.promise;
  const promise=getDoc(doc(db,"study_profiles",key)).then(snap=>snap.exists()?{...DEFAULT_PROFILE,...snap.data()}:DEFAULT_PROFILE)
    .catch(error=>{profileCache.delete(key);throw error;});
  profileCache.delete(key);
  profileCache.set(key,{expiresAt:Date.now()+30_000,promise});
  trimCache(profileCache,80);
  return promise;
}

export async function imageObjectUrl(username,kind){
  const key=`${safeUser(username)}:${kind}`;
  let cached=imageCache.get(key);
  if(!cached){
    const promise=getBlob(ref(storage,imagePath(username,kind))).catch(error=>{imageCache.delete(key);throw error;});
    cached={promise};imageCache.set(key,cached);trimCache(imageCache,40);
  }else{
    imageCache.delete(key);imageCache.set(key,cached);
  }
  return URL.createObjectURL(await cached.promise);
}

export function invalidateStudyProfileCache(username){
  const key=safeUser(username);
  profileCache.delete(key);
  for(const imageKey of imageCache.keys())if(imageKey.startsWith(`${key}:`))imageCache.delete(imageKey);
}

if(typeof window!=="undefined")window.addEventListener("lumora-profile-updated",event=>invalidateStudyProfileCache(event.detail));
