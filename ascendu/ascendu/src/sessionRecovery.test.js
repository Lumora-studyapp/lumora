import test from "node:test";
import assert from "node:assert/strict";
import {activeBelongsToUser,getRecoverableSeconds,isLiveElsewhere,parseActiveSnapshot} from "./sessionRecovery.js";

test("paused recovery resumes only its stored elapsed base",()=>{
  assert.equal(getRecoverableSeconds({base:420,paused:true,startTs:1_000},99_000),420);
});

test("running recovery credits wall time, but never time before its start",()=>{
  assert.equal(getRecoverableSeconds({base:15,paused:false,startTs:10_000},70_000),75);
  assert.equal(getRecoverableSeconds({base:15,paused:false,startTs:70_000},10_000),15);
});

test("recovery credit is capped and malformed snapshots fail closed",()=>{
  assert.equal(getRecoverableSeconds({base:2*3600,paused:true},0),2*3600);
  assert.equal(getRecoverableSeconds({base:3*3600+1,paused:true},0),3*3600);
  assert.equal(getRecoverableSeconds({base:8*3600,paused:true},0,24*3600),8*3600);
  assert.equal(parseActiveSnapshot("not-json"),null);
  assert.equal(getRecoverableSeconds({base:31*3600,paused:true},0,Infinity),31*3600);
  assert.equal(parseActiveSnapshot("null"),null);
  assert.equal(parseActiveSnapshot("[]"),null);
});

test("a recovery snapshot cannot cross canonical user identities",()=>{
  assert.equal(activeBelongsToUser({username:"RAPH"},"raph"),true);
  assert.equal(activeBelongsToUser({username:"one"},"two"),false);
  assert.equal(activeBelongsToUser({},"two"),true);
});

test("another tab owns recovery only while its heartbeat is fresh",()=>{
  assert.equal(isLiveElsewhere({tabId:"other",hb:90},"mine",100,20),true);
  assert.equal(isLiveElsewhere({tabId:"other",hb:50},"mine",100,20),false);
  assert.equal(isLiveElsewhere({tabId:"mine",hb:100},"mine",100,20),false);
  assert.equal(isLiveElsewhere({tabId:"other",hb:110},"mine",100,20),false);
});
