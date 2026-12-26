import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {canSaveSession,countdownMinuteLimit,focusSessionLimit,STANDARD_MAX_SESSION_SECONDS} from './sessionDuration.js';
import {advancePomodoroClock,validPomodoroFocusSeconds,createPomodoroState} from './pomodoro.js';

// Exercise the actual finish button handler, including its save-in-progress
// guard and wall-clock path, without writing to a real user's Firestore data.
const app=readFileSync(new URL('./App.jsx',import.meta.url),'utf8');
const handlerStart=app.indexOf('  const endSession=');
const handlerEnd=app.indexOf('  const showToast=',handlerStart);
assert.ok(handlerStart>=0&&handlerEnd>handlerStart,'Could not locate the endSession handler in App.jsx');
const handler=app.slice(handlerStart,handlerEnd);
function runEnd(overrides={}) {
  const saves=[],messages=[],confirmation=[];
  const context={
    finishingSessionRef:{current:false},sessionIdRef:{current:'test-session'},goalChimedRef:{current:false},soundEffects:{play:()=>{},stop:()=>{}},
    sessionStartRef:{current:1},activeTaskRef:{current:null},intervalRef:{current:1},
    paused:false,baseElapsed:{current:0},startTimeRef:{current:1},
    elapsed:0,getTrueElapsed:()=>600,timerStyle:'standard',mode:'stopwatch',duration:1500,sessionBillingMode:{current:''},
    pomodoroRef:{current:createPomodoroState({focusLengthMinutes:5,breakLengthMinutes:2,plannedRounds:2})},
    canSaveSession,focusSessionLimit,STANDARD_MAX_SESSION_SECONDS,advancePomodoroClock,validPomodoroFocusSeconds,setShortEndRequested: value=>confirmation.push(value),
    clearInterval:()=>{},setElapsed:()=>{},setRunning:()=>{},setPaused:()=>{},setPomodoro:()=>{},
    localStorage:{getItem:()=>null,removeItem:()=>{}},LS_ACTIVE:'active',parseActive:()=>null,tabIdRef:{current:'test'},
    finishSession:(secs)=>saves.push(secs),showToast:message=>messages.push(message),...overrides,
  };
  vm.runInNewContext(handler+'\nendSession();',context);
  return {saves,messages,context,confirmation};
}

test('five-minute minimum accepts the exact boundary and rejects invalid durations',()=>{
  for(const seconds of [0,60,299,NaN,Infinity,-1])assert.equal(canSaveSession(seconds),false);
  assert.equal(canSaveSession(300),true);
  assert.equal(canSaveSession(301),true);
  assert.equal(canSaveSession(24*3600),true);
  assert.equal(canSaveSession(24*3600+1),true);
});
test('finish uses current wall time even when displayed elapsed is stale',()=>{
  assert.deepEqual(runEnd({elapsed:0,getTrueElapsed:()=>300}).saves,[300]);
  assert.deepEqual(runEnd({paused:true,baseElapsed:{current:600},getTrueElapsed:()=>0}).saves,[600]);
  assert.equal(runEnd({getTrueElapsed:()=>299}).confirmation[0].resume,true);
  assert.deepEqual(runEnd({getTrueElapsed:()=>299}).saves,[]);
});
test('ending during Pomodoro break retains completed focus time',()=>{
  const result=runEnd({timerStyle:'pomodoro',getTrueElapsed:()=>330});
  assert.deepEqual(result.saves,[300]);
  assert.deepEqual(result.messages,[]);
});
test('duplicate end after automatic completion produces no short-session message',()=>{
  const busy=runEnd({finishingSessionRef:{current:true},getTrueElapsed:()=>0});
  assert.deepEqual(busy.messages,[]);
  assert.deepEqual(busy.saves,[]);
  const finished=runEnd({sessionIdRef:{current:null},getTrueElapsed:()=>0});
  assert.deepEqual(finished.messages,[]);
});

test("standard timer cap keeps three hours even on late wake",()=>{
  assert.deepEqual(runEnd({getTrueElapsed:()=>7*3600}).saves,[3*3600]);
});
test("long Pomodoro retains exact focus time through all eight rounds",()=>{
  const state=createPomodoroState({focusLengthMinutes:180,breakLengthMinutes:1,plannedRounds:8,autoStartNext:true});
  assert.deepEqual(runEnd({timerStyle:"pomodoro",pomodoroRef:{current:state},sessionBillingMode:{current:"production"},getTrueElapsed:()=>24*3600+7*60}).saves,[24*3600]);
});

test("free Pomodoro caps focused time mid-round and excludes breaks",()=>{
  const state=createPomodoroState({focusLengthMinutes:70,breakLengthMinutes:10,plannedRounds:8,autoStartNext:true});
  assert.deepEqual(runEnd({timerStyle:"pomodoro",pomodoroRef:{current:state},getTrueElapsed:()=>210*60}).saves,[10800]);
  const advanced=advancePomodoroClock(state,199*60,10800);
  assert.equal(advanced.finished,false);
  assert.equal(validPomodoroFocusSeconds(advanced.state,advanced.elapsed),179*60);
});

test("Premium stopwatch and open-ended Pomodoro can run across days",()=>{
  assert.deepEqual(runEnd({sessionBillingMode:{current:"production"},getTrueElapsed:()=>30*3600}).saves,[30*3600]);
  const state=createPomodoroState({focusLengthMinutes:25,breakLengthMinutes:5,openEnded:true,autoStartNext:true});
  assert.deepEqual(runEnd({timerStyle:"pomodoro",sessionBillingMode:{current:"production"},pomodoroRef:{current:state},getTrueElapsed:()=>30*3600}).saves,[25*3600]);
});

test("countdown saves at the selected duration even after a late wake",()=>{
  assert.deepEqual(runEnd({mode:"timer",duration:720, getTrueElapsed:()=>800}).saves,[720]);
  assert.deepEqual(runEnd({mode:"timer",duration:18000,sessionBillingMode:{current:"production"},getTrueElapsed:()=>18100}).saves,[18000]);
});

test('countdown sliders preserve the free limit and allow long Premium durations',()=>{
  assert.equal(countdownMinuteLimit(false, 4*3600),180);
  assert.equal(countdownMinuteLimit(true, 4*3600),1440);
  assert.equal(countdownMinuteLimit(true, 25*3600),1500);
});
