import test from 'node:test';
import assert from 'node:assert/strict';
import {createPomodoroState} from './pomodoro.js';
import {applyStudyTimerCommands,makeStudyTimerState} from './studyTimerActivity.js';

const start = Date.UTC(2027,0,1,12);
const minutes = value => value * 60_000;
const session = {sessionId:'study-1',sessionStartTs:start,startTs:start,base:0,paused:false,mode:'timer',duration:1500};
const action = (sequence,kind,at, sessionId='study-1') => ({sessionId,sequence,action:kind,at});

test('running timers use native timestamps without changing when only clock time passes', () => {
  const state = makeStudyTimerState(session,'Mathematics',start);
  assert.equal(state.startAt,start);
  assert.equal(state.deadline,start + minutes(25));
  assert.equal(state.subject,'Mathematics');
  assert.equal(state.controlsUntil,state.expiresAt); // Standard countdown can continue into overtime.
  assert.deepEqual(makeStudyTimerState(session,'Mathematics',start+minutes(3)),state);
  const stopwatch = makeStudyTimerState({...session,mode:'stopwatch'},'Mathematics',start);
  assert.equal(stopwatch.deadline,null);
  assert.equal(stopwatch.totalMs,0);
  assert.equal(makeStudyTimerState(session,'Mathematics',state.expiresAt),null);
  assert.equal(makeStudyTimerState({...session,finalizing:true},'Mathematics',start),null);
});

test('automatic Pomodoro shows the whole plan and keeps its deadline when the confirmed phase advances', () => {
  const pomo = createPomodoroState({focusLengthMinutes:5,breakLengthMinutes:2,plannedRounds:3,autoStartNext:true});
  const clock = {...session,timerMode:'pomodoro',pomodoro:pomo};
  const first = makeStudyTimerState(clock,'Physics',start);
  assert.equal(first.mode,'plan');
  assert.equal(first.deadline,start+minutes(19));
  const phaseChange = makeStudyTimerState({...clock,startTs:start+minutes(5),
    pomodoro:{...pomo,phase:'break',completedRounds:1,completedFocusSeconds:300}},'Physics',start+minutes(5));
  assert.equal(phaseChange.phase,'Break');
  assert.equal(phaseChange.deadline,first.deadline);
  assert.equal(phaseChange.controlsUntil,first.deadline);
});

test('manual Pomodoro countdown stops at the displayed phase and indicates a pending next round', () => {
  const pomo = createPomodoroState({focusLengthMinutes:5,breakLengthMinutes:2,plannedRounds:3});
  const focus = makeStudyTimerState({...session,timerMode:'pomodoro',pomodoro:pomo},'Physics',start);
  assert.equal(focus.deadline,start+minutes(5));
  assert.equal(focus.controlsUntil,focus.deadline);
  const waiting = makeStudyTimerState({...session,paused:true,startTs:null,base:120,timerMode:'pomodoro',
    pomodoro:{...pomo,phase:'break',awaitingNext:true}},'Physics',start+minutes(7));
  assert.equal(waiting.deadline,null);
  assert.equal(waiting.awaitingNext,true);
});

test('native pause and resume replay their timestamps once, without counting the paused interval', () => {
  const commands = [action(1,'pause',start+minutes(3)),action(2,'resume',start+minutes(10))];
  const next = applyStudyTimerCommands(session,commands,start+minutes(12));
  assert.equal(next.nativeSequence,2);
  assert.equal(next.pauseCount,1);
  assert.equal(next.paused,false);
  assert.equal(next.startTs,start+minutes(10));
  assert.equal(next.base,180);
  assert.equal(makeStudyTimerState(next,'Physics',start+minutes(12)).deadline,start+minutes(32));
  assert.equal(applyStudyTimerCommands(next,commands,start+minutes(12)),next);
  assert.equal(applyStudyTimerCommands(next,[action(3,'pause',start+minutes(13),'other')],start+minutes(13)),next);
  assert.equal(applyStudyTimerCommands(next,[action(4,'pause',start+minutes(13))],start+minutes(13)),next);
});

test('replay advances automatic phases up to the pause timestamp and leaves credit to the app', () => {
  const pomodoro = createPomodoroState({focusLengthMinutes:5,breakLengthMinutes:2,plannedRounds:2,autoStartNext:true});
  const clock = {...session,timerMode:'pomodoro',pomodoro};
  const paused = applyStudyTimerCommands(clock,[action(1,'pause',start+minutes(6))],start+minutes(12));
  assert.equal(paused.paused,true);
  assert.equal(paused.pomodoro.phase,'break');
  assert.equal(paused.pomodoro.completedFocusSeconds,300);
  assert.equal(paused.base,60);
  assert.equal(makeStudyTimerState(paused,'Physics',start+minutes(12)).elapsedMs,minutes(6));
  const finished = applyStudyTimerCommands(clock,[action(1,'pause',start+minutes(12))],start+minutes(12));
  assert.equal(finished.paused,false);
  assert.equal(finished.nativeSequence,1);
});
