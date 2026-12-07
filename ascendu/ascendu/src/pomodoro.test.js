import test from "node:test";
import assert from "node:assert/strict";
import {advancePomodoroClock,createPomodoroState,validPomodoroFocusSeconds} from "./pomodoro.js";

test("a focus boundary credits one completed round and enters break",()=>{
  const state=createPomodoroState({focusLengthMinutes:5,breakLengthMinutes:1,plannedRounds:2});
  const result=advancePomodoroClock(state,5*60);
  assert.equal(result.state.phase,"break");
  assert.equal(result.state.completedRounds,1);
  assert.equal(result.state.completedFocusSeconds,300);
  assert.equal(result.boundary,"focus");
});

test("delayed background ticks stop at the manual break boundary",()=>{
  const state=createPomodoroState({focusLengthMinutes:5,breakLengthMinutes:1,plannedRounds:3,autoStartNext:false});
  const result=advancePomodoroClock(state,6*60+20);
  assert.equal(result.state.phase,"break");
  assert.equal(result.state.awaitingNext,true);
  assert.equal(result.elapsed,60);
  assert.equal(result.boundary,"break");
});

test("auto-start carries only overtime into the next focus round",()=>{
  const state=createPomodoroState({focusLengthMinutes:5,breakLengthMinutes:1,plannedRounds:3,autoStartNext:true});
  const result=advancePomodoroClock(state,6*60+12);
  assert.equal(result.state.phase,"focus");
  assert.equal(result.state.round,2);
  assert.equal(result.state.completedRounds,1);
  assert.equal(result.elapsed,12);
});

test("the last focus boundary finishes once and breaks never count as focus",()=>{
  const state={...createPomodoroState({focusLengthMinutes:5,breakLengthMinutes:1,plannedRounds:1}),completedRounds:0};
  const result=advancePomodoroClock(state,5*60);
  assert.equal(result.finished,true);
  assert.equal(result.state.completedFocusSeconds,300);
  assert.equal(validPomodoroFocusSeconds({...result.state,phase:"break"},45),300);
});
