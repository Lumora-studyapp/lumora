// Run with a local Firestore emulator on port 8187. Never targets production.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {initializeApp,deleteApp} from 'firebase/app';
import {getFirestore,connectFirestoreEmulator,collection,query,where,or,getDocs,getDoc,doc,setDoc,updateDoc,deleteDoc,runTransaction} from 'firebase/firestore';
const project='demo-lumora-friends',host='http://127.0.0.1:8187';
const rules=await readFile(new URL('../firestore.rules',import.meta.url),'utf8');
const response=await fetch(`${host}/emulator/v1/projects/${project}:securityRules`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({rules:{files:[{name:'firestore.rules',content:rules}]}})});
assert.equal(response.ok,true,await response.text());
const apps=[];
function client(uid){const app=initializeApp({projectId:project},uid||'anonymous');apps.push(app);const db=getFirestore(app);connectFirestoreEmulator(db,'127.0.0.1',8187,uid?{mockUserToken:{sub:uid,user_id:uid}}:{});return db;}
const alice=client('alice'),bob=client('bob'),eve=client('eve'),anon=client('');
async function seed(path,fields){const result=await fetch(`${host}/v1/projects/${project}/databases/(default)/documents/${path}`,{method:'PATCH',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({fields})});assert.equal(result.ok,true,await result.text());}
const denied=p=>assert.rejects(p,e=>e.code==='permission-denied');
const forUser=(db,uid)=>getDocs(query(collection(db,'friend_connections'),or(where('requesterUid','==',uid),where('recipientUid','==',uid))));
try{
 await fetch(`${host}/emulator/v1/projects/${project}/databases/(default)/documents`,{method:'DELETE'});
 for(const uid of ['alice','bob','eve'])await seed('launch_accounts/'+uid,{eligible:{booleanValue:true},termsVersion:{integerValue:'1'}});
 assert.equal((await forUser(alice,'alice')).size,0,'empty friends query succeeds');
 await seed('usernames/alice',{uid:{stringValue:'alice'}});await seed('usernames/bob',{uid:{stringValue:'bob'}});
 const connection={requesterUid:'alice',requesterUsername:'alice',recipientUid:'bob',recipientUsername:'bob',userUids:['alice','bob'],status:'pending',createdAt:1,updatedAt:1};
 await denied(setDoc(doc(alice,'friend_connections/alice__bob'),connection));
 await seed('friend_connections/alice__bob',Object.fromEntries(Object.entries(connection).map(([field,value])=>[field,Array.isArray(value)?{arrayValue:{values:value.map(item=>({stringValue:item}))}}:typeof value==='number'?{integerValue:String(value)}:{stringValue:value}])));
 assert.equal((await forUser(alice,'alice')).size,1);assert.equal((await forUser(bob,'bob')).size,1);assert.equal((await forUser(eve,'eve')).size,0);
 await denied(getDocs(collection(alice,'friend_connections')));
 await denied(forUser(eve,'alice'));
 await denied(forUser(anon,'alice'));
 await denied(getDoc(doc(eve,'friend_connections/alice__bob')));
 await denied(updateDoc(doc(alice,'friend_connections/alice__bob'),{status:'accepted',acceptedAt:2,updatedAt:2}));

 const presence=doc(alice,'presence/alice');
 const presencePayload={username:'alice',status:'studying',ts:Date.now()};
 await denied(setDoc(presence,presencePayload));
 await seed('prefs/alice',{privacy:{mapValue:{fields:{presenceOptIn:{booleanValue:true}}}}});
 await setDoc(presence,presencePayload);
 await denied(getDoc(doc(bob,'presence/alice')));
 await denied(runTransaction(bob,async tx=>{
   const request=doc(bob,'friend_connections/alice__bob');
   await tx.get(request);
   tx.update(request,{status:'accepted',acceptedAt:2,updatedAt:2});
   for(const [ownerUsername,viewerUid] of [['alice','bob'],['bob','alice']]){
     tx.set(doc(bob,`friend_access/${ownerUsername}/viewers/${viewerUid}`),{
       connectionId:'alice__bob',ownerUsername,viewerUid,viewerUsername:viewerUid,createdAt:2,
     });
   }
 }));
 const fields = values=>Object.fromEntries(Object.entries(values).map(([key,value])=>[key,
   Array.isArray(value)?{arrayValue:{values:value.map(item=>({stringValue:item}))}}:typeof value==='number'?{integerValue:String(value)}:{stringValue:value}]));
 await seed('friend_connections/alice__bob',fields({...connection,status:'accepted',acceptedAt:2,updatedAt:2}));
 for(const [ownerUsername,viewerUid] of [['alice','bob'],['bob','alice']])
   await seed(`friend_access/${ownerUsername}/viewers/${viewerUid}`,fields({connectionId:'alice__bob',ownerUsername,viewerUid,viewerUsername:viewerUid,createdAt:2}));
 assert.equal((await getDoc(doc(bob,'presence/alice'))).data().status,'studying');
 await denied(getDoc(doc(eve,'presence/alice')));
 await denied(getDoc(doc(anon,'presence/alice')));
 await denied(setDoc(presence,{...presencePayload,subjLabel:'Private subject'}));
 await seed('prefs/alice',{privacy:{mapValue:{fields:{presenceOptIn:{booleanValue:false}}}}});
 await denied(getDoc(doc(bob,'presence/alice')));
 await seed('prefs/alice',{privacy:{mapValue:{fields:{presenceOptIn:{booleanValue:true}}}}});
 assert.equal((await getDoc(doc(bob,'presence/alice'))).data().status,'studying');
 assert.equal((await forUser(alice,'alice')).docs[0].data().status,'accepted');
 await denied(deleteDoc(doc(eve,'friend_connections/alice__bob')));
 await deleteDoc(doc(alice,'friend_connections/alice__bob'));
 assert.equal((await forUser(bob,'bob')).size,0);
 await denied(getDoc(doc(bob,'presence/alice')));
 console.log('PASS: empty/participant queries, server-created requests, reciprocal acceptance, presence opt-in, stale grants and outsider access.');
}finally{await Promise.all(apps.map(deleteApp));}
