import {STANDARD_MAX_SESSION_SECONDS} from "./sessionDuration.js";

export const POMODORO_PRESETS = Object.freeze([
  { id:"25-5", label:"25 / 5", focusMinutes:25, breakMinutes:5 },
  { id:"50-10", label:"50 / 10", focusMinutes:50, breakMinutes:10 },
  { id:"custom", label:"Custom", focusMinutes:null, breakMinutes:null },
]);

const clampInt = (value,min,max,fallback) => {
  const parsed=Math.round(Number(value));
  return Number.isFinite(parsed)?Math.max(min,Math.min(max,parsed)):fallback;
};

export function sanitizePomodoroConfig(raw={}) {
  return {
    preset:POMODORO_PRESETS.some(item=>item.id===raw.preset)?raw.preset:"25-5",
    focusLengthMinutes:clampInt(raw.focusLengthMinutes,5,180,25),
    breakLengthMinutes:clampInt(raw.breakLengthMinutes,1,60,5),
    plannedRounds:clampInt(raw.plannedRounds,1,8,4),
    openEnded:raw.openEnded===true,
    autoStartNext:raw.autoStartNext===true,
    intervalCues:raw.intervalCues!==false,
  };
}

export function createPomodoroState(config) {
  const clean=sanitizePomodoroConfig(config);
  return {
    phase:"focus",
    round:1,
    completedRounds:0,
    completedFocusSeconds:0,
    awaitingNext:false,
    ...clean,
  };
}

export function sanitizePomodoroState(raw={},fallbackConfig={}) {
  const config=sanitizePomodoroConfig({...fallbackConfig,...raw});
  const roundLimit=config.openEnded ? Number.MAX_SAFE_INTEGER : config.plannedRounds;
  const completedRounds=clampInt(raw.completedRounds,0,roundLimit,0);
  const round=clampInt(raw.round,1,roundLimit,Math.min(roundLimit,completedRounds+1));
  return {
    ...config,
    phase:raw.phase==="break"?"break":"focus",
    round,
    completedRounds,
    completedFocusSeconds:Math.max(0,Math.trunc(Number(raw.completedFocusSeconds)||0)),
    awaitingNext:raw.awaitingNext===true,
  };
}

export const pomodoroPhaseSeconds = state =>
  Math.max(1,(state?.phase==="break"?state.breakLengthMinutes:state.focusLengthMinutes)*60);

// Advances a wall-clock interval, including delayed mobile/background ticks.
// Focus is credited only up to each focus boundary. If auto-start is disabled,
// the clock stops at the end of the break and waits for an explicit action.
export function advancePomodoroClock(rawState,rawElapsed,focusLimit=Infinity) {
  let state=sanitizePomodoroState(rawState);
  let elapsed=Math.max(0,Math.trunc(Number(rawElapsed)||0));
  let boundary=null;
  let guard=0;
  while(guard++<24){
    if(state.awaitingNext) break;
    const phaseSeconds=pomodoroPhaseSeconds(state);
    const remaining=focusLimit-state.completedFocusSeconds;
    if(state.phase==="focus"&&remaining<=phaseSeconds&&elapsed>=remaining){
      return {
        state:{...state,completedFocusSeconds:focusLimit,completedRounds:state.completedRounds+Number(remaining===phaseSeconds)},
        elapsed:0,finished:true,boundary:"focus",overshootSeconds:Math.max(0,elapsed-remaining),
      };
    }
    if(state.openEnded&&state.autoStartNext&&focusLimit===Infinity&&state.phase==="focus"){
      const cycle=phaseSeconds+state.breakLengthMinutes*60;
      const cycles=Math.floor(elapsed/cycle);
      if(cycles>0){
        elapsed-=cycles*cycle;
        state={...state,round:state.round+cycles,completedRounds:state.completedRounds+cycles,
          completedFocusSeconds:state.completedFocusSeconds+cycles*phaseSeconds};
        boundary="break";
      }
    }
    if(elapsed<phaseSeconds) break;
    elapsed-=phaseSeconds;
    if(state.phase==="focus"){
      const completedRounds=state.openEnded?state.completedRounds+1:Math.min(state.plannedRounds,state.completedRounds+1);
      state={
        ...state,
        completedRounds,
        completedFocusSeconds:state.completedFocusSeconds+phaseSeconds,
      };
      if(!state.openEnded&&completedRounds>=state.plannedRounds){
        return {state:{...state,awaitingNext:false},elapsed:0,finished:true,boundary:"focus",overshootSeconds:elapsed};
      }
      boundary="focus";
      state={...state,phase:"break",awaitingNext:false};
    }else if(!state.autoStartNext){
      return {
        state:{...state,awaitingNext:true},
        elapsed:phaseSeconds,
        finished:false,
        boundary:"break",
      };
    }else{
      boundary="break";
      state={...state,phase:"focus",round:state.openEnded?state.completedRounds+1:Math.min(state.plannedRounds,state.completedRounds+1),awaitingNext:false};
    }
  }
  return {state,elapsed,finished:false,boundary};
}

export function startNextPomodoroFocus(rawState) {
  const state=sanitizePomodoroState(rawState);
  return {
    ...state,
    phase:"focus",
    round:state.openEnded?state.completedRounds+1:Math.min(state.plannedRounds,state.completedRounds+1),
    awaitingNext:false,
  };
}

export function validPomodoroFocusSeconds(rawState,currentPhaseElapsed=0) {
  const state=sanitizePomodoroState(rawState);
  const current=state.phase==="focus"
    ? Math.min(Math.max(0,Math.trunc(Number(currentPhaseElapsed)||0)),state.focusLengthMinutes*60)
    : 0;
  return state.completedFocusSeconds+current;
}


export function pomodoroBoundarySeconds(state,premium){
  const duration=pomodoroPhaseSeconds(state);
  return !premium&&state.phase==="focus"
    ? Math.max(0,Math.min(duration,STANDARD_MAX_SESSION_SECONDS-state.completedFocusSeconds))
    : duration;
}
