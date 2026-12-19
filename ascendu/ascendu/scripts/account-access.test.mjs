import assert from 'node:assert/strict';
import test from 'node:test';
import { Firestore } from '@google-cloud/firestore';
import { resolveAccount, AccountError } from '../server/account.js';
import { resolveMonetization, creditVerifiedReward } from '../server/monetization.js';

const projectId = 'demo-lumora-access-tests';
const firestore = process.env.FIRESTORE_EMULATOR_HOST;
const auth = process.env.FIREBASE_AUTH_EMULATOR_HOST;
if (process.env.GCLOUD_PROJECT !== projectId || ![firestore, auth].every(host => /^127\.0\.0\.1:\d+$/.test(host || ''))) {
  throw new Error('Run with Auth and Firestore emulators for demo-lumora-access-tests.');
}
const db = new Firestore({projectId});
async function register(name) {
  const email = name+'@lumora.test';
  const r = await fetch('http://'+auth+'/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo', {
    method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:'local-test-pass',returnSecureToken:true})
  });
  assert.equal(r.status,200); const data=await r.json();
  return {uid:data.localId,email,token:data.idToken};
}
async function access(path, user, method='GET', fields) {
  return (await fetch('http://'+firestore+'/v1/projects/'+projectId+'/databases/(default)/documents/'+path, {
    method, headers:{...(user?{Authorization:'Bearer '+user.token}:{}),'Content-Type':'application/json'},
    ...(fields?{body:JSON.stringify({fields})}:{})
  })).status;
}
test('eligibility, retries, competing username claims and personal rules', async()=>{
  try {
    const [first,second]=await Promise.all([register('alpha'),register('beta')]);
    const state=(u)=>resolveAccount(db,u,{action:'status'});
    const age=(u,birthDate)=>resolveAccount(db,u,{action:'confirmAge',birthDate});
    const claim=(u,username)=>resolveAccount(db,u,{action:'claimUsername',username});
    assert.equal((await state(first)).eligible,false);
    await assert.rejects(age(first,new Date().toISOString().slice(0,10)),AccountError);
    await assert.rejects(claim(first,'alpha'),AccountError);
    await Promise.all([age(first,'2000-01-01'),age(second,'2000-01-01')]);
    const eligibility=(await db.doc('launch_accounts/'+first.uid).get()).data();
    assert.equal(eligibility.eligible,true);
    assert.equal(eligibility.adsAdultEligible,true);
    assert.equal(typeof eligibility.adsAgeCheckedAt,'number');
    assert.equal('birthDate' in eligibility,false);
    assert.equal((await state(first)).username,null);
    const results=await Promise.allSettled([claim(first,'shared'),claim(second,'shared')]);
    assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
    const owner=results[0].status==='fulfilled'?first:second, other=owner===first?second:first;
    const repeated=await Promise.all([claim(other,'second'),claim(other,'alternative')]);
    assert.equal(repeated[0].username,repeated[1].username);
    assert.equal((await state(owner)).username,'shared');
    for(const target of ['prefs/shared','history/shared','study_profiles/shared']) {
      await db.doc(target).set({ownerUid:owner.uid});
      assert.equal(await access(target,owner),200);
      assert.equal(await access(target,other),403);
      assert.equal(await access(target,null),403);
    }
    assert.equal(await access('launch_accounts/'+other.uid,other,'PATCH',{eligible:{booleanValue:true}}),403);
    assert.equal(await access('usernames/shared',other,'PATCH',{uid:{stringValue:other.uid}}),403);
    assert.equal(await access('usernames/forged',other,'PATCH',{uid:{stringValue:other.uid}}),403);
    const unit='ca-app-pub-1234567890123456/1234567890';
    const env={LUMORA_ENABLE_PRODUCTION_ADS:'true',LUMORA_ADMOB_IOS_REWARDED_UNIT_ID:unit};
    const now=Date.now();
    const reward=await resolveMonetization(db,owner,{action:'beginReward',mode:'production',platform:'ios'},env,now,async()=>({active:false}));
    const event={claimId:reward.claimId,transactionId:'emulator-reward-transaction',adUnit:'1234567890',timestamp:now,rewardCoins:50};
    const credits=await Promise.all([creditVerifiedReward(db,event,env,now),creditVerifiedReward(db,event,env,now)]);
    assert.equal(credits.filter(result=>result.credited).length,1);
    assert.equal((await db.doc('prefs/shared').get()).data().coins,50);
    assert.equal(await access('monetizationRewardRequests/'+reward.claimId,owner),403);
    assert.equal(await access('prefs/shared',owner,'PATCH',{coins:{integerValue:'999'}}),403);
    await db.doc('usernames/duplicate').set({uid:owner.uid});
    await assert.rejects(state(owner),e=>e.status===409);
    await db.doc('accountDeletionLocks/'+other.uid).set({locked:true});
    await assert.rejects(state(other),e=>e.status===403);
  } finally {await db.terminate();}
});
