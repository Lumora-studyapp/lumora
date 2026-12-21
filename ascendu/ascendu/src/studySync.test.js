import test from "node:test";
import assert from "node:assert/strict";
import {verifiedProfile,reviewDestination,uploadStudyRows} from "./studySync.js";

test("offline access requires matching UID and verified study settings",()=>{
  const profile={uid:"a",username:"student",subjects:[{id:"math"}]};
  assert.equal(verifiedProfile(profile,"a"),true);
  assert.equal(verifiedProfile(profile,"b"),false);
  assert.equal(verifiedProfile(null,"a"),false);
});
test("edits return directly to the review screen",()=>{
  for(const step of [2,3,4,5,6]) assert.equal(reviewDestination(step,step,step+1),7);
  assert.equal(reviewDestination(null,3,4),4);
});
test("a lost acknowledgement retains the payload and a duplicate receipt clears it",async()=>{
  const row={entry:{sessionId:"session_1",startTs:1}};
  let queued=[row],wallet=0;
  const handlers={current:()=>true,remove:async id=>{queued=queued.filter(r=>r.entry.sessionId!==id);},
    confirmed:async result=>{wallet=result.coinBalance;},reject:assert.fail};
  await uploadStudyRows(queued,{...handlers,send:async()=>({ok:false})});
  assert.deepEqual(queued,[row]);
  await uploadStudyRows(queued,{...handlers,send:async entry=>{assert.deepEqual(entry,row.entry);return {ok:true,alreadySaved:true,coinBalance:12};}});
  assert.deepEqual(queued,[]);assert.equal(wallet,12);
});
test("permanent failures remain visible and skip later automatic uploads",async()=>{
  const row={entry:{sessionId:"old",startTs:0}};
  let attempts=0;
  const run=()=>uploadStudyRows([row],{current:()=>true,send:async()=>{attempts++;return {ok:false,code:"functions/invalid-argument"};},
    reject:async(_,message)=>{row.error=message;},now:()=>8*86400000});
  await run();await run();assert.equal(attempts,1);assert.match(row.error,/seven-day/);
});
test("changing identity during upload cannot acknowledge a different account",async()=>{
  let active=true;
  await uploadStudyRows([{entry:{sessionId:"a"}}],{current:()=>active,send:async()=>{active=false;return {ok:true};},remove:assert.fail,confirmed:assert.fail});
});

test("long Pomodoro stays pending until a compatible callable is deployed",async()=>{
  const row={entry:{sessionId:"long_pomo",startTs:0,secs:21601,timerMode:"pomodoro"}};
  let confirmed=false;
  const handlers={current:()=>true,remove:async()=>{},reject:assert.fail,confirmed:async()=>{confirmed=true;},now:()=>30000};
  await uploadStudyRows([row],{...handlers,send:async()=>({ok:false,code:"functions/invalid-argument",error:"This study session could not be verified."})});
  assert.equal(confirmed,false);
  await uploadStudyRows([row],{...handlers,send:async()=>({ok:true,coinBalance:360})});
  assert.equal(confirmed,true);
});

test("older backend long-session rejection does not block a later standard session",async()=>{
  const entries=[{sessionId:"long",startTs:100,secs:21601,timerMode:"pomodoro"},{sessionId:"standard",startTs:200,secs:370,timerMode:"standard"}];
  const removed=[],confirmed=[];
  await uploadStudyRows(entries.map(entry=>({entry})),{
    current:()=>true,
    now:()=>30000,
    send:async entry=>entry.sessionId==="long"?{ok:false,code:"functions/invalid-argument",error:"This study session could not be verified."}:{ok:true,coinBalance:6},
    remove:async id=>removed.push(id),
    reject:assert.fail,
    confirmed:async (_,entry)=>confirmed.push(entry.sessionId),
  });
  assert.deepEqual(removed,["standard"]);
  assert.deepEqual(confirmed,["standard"]);
});
