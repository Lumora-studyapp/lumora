import {Capacitor, registerPlugin} from '@capacitor/core';
import {advancePomodoroClock, pomodoroBoundarySeconds, sanitizePomodoroState} from './pomodoro.js';

import {focusSessionLimit, STANDARD_MAX_SESSION_SECONDS} from './sessionDuration.js';

const plugin = registerPlugin('LumoraTimerActivity');
const maxLifetime = 8 * 60 * 60 * 1000;
const elapsedAt = (clock, at) => Math.max(0, Number(clock.base) || 0) +
  (clock.startTs > 0 && !clock.paused ? Math.max(0, Math.floor((at - clock.startTs) / 1000)) : 0);

export function makeStudyTimerState(clock, subject, now = Date.now()) {
  if (!clock?.sessionId || clock.finalizing || !(clock.sessionStartTs > 0)) return null;
  const expiresAt = clock.sessionStartTs + maxLifetime;
  if (expiresAt <= now) return null;
  const pomodoro = clock.timerMode === 'pomodoro' ? sanitizePomodoroState(clock.pomodoro) : null;
  const free = clock.billingMode === "";
  const totalPhase = pomodoro && pomodoroBoundarySeconds(pomodoro, !free);
  let total = pomodoro ? totalPhase : clock.mode === 'timer' ? clock.duration : 0;
  let completed = 0;
  if (pomodoro?.autoStartNext && !pomodoro.openEnded) {
    const focus = pomodoro.focusLengthMinutes * 60;
    const rest = pomodoro.breakLengthMinutes * 60;
    const focusBudget = Math.min(focus * pomodoro.plannedRounds, free ? STANDARD_MAX_SESSION_SECONDS : Infinity);
    total = focusBudget + rest * Math.max(0, Math.ceil(focusBudget/focus)-1);
    const breaksFinished = Math.max(0, pomodoro.completedRounds - Number(pomodoro.phase === 'break'));
    completed = pomodoro.completedRounds * focus + breaksFinished * rest;
  }
  const baseMs = (completed + Math.max(0, Number(clock.base) || 0)) * 1000;
  const startAt = clock.paused ? null : clock.startTs - baseMs;
  if (!clock.paused && !(clock.startTs > 0)) return null;
  const deadline = total && startAt !== null ? startAt + total * 1000 : null;
  const controlsUntil = pomodoro && deadline ? Math.min(deadline, expiresAt) : expiresAt;
  return {
    sessionId:clock.sessionId, subject:String(subject || 'Study').slice(0, 80),
    phase:pomodoro?.phase === 'break' ? 'Break' : 'Focus',
    mode:pomodoro?.autoStartNext && !pomodoro.openEnded ? 'plan' : pomodoro ? 'phase' : total ? 'countdown' : 'stopwatch',
    round:pomodoro?.round ?? 0, rounds:pomodoro?.openEnded ? 0 : (pomodoro?.plannedRounds ?? 0),
    startAt, deadline, elapsedMs:baseMs, totalMs:total * 1000,
    paused:Boolean(clock.paused), awaitingNext:Boolean(pomodoro?.awaitingNext),
    expiresAt, controlsUntil, applied:clock.nativeSequence || 0,
  };
}

// Acknowledgement travels with the durable study snapshot. If the app closes
// between writing it and publishing it, the same native command is ignored on recovery.
export function applyStudyTimerCommands(snapshot, commands, now = Date.now()) {
  if (!snapshot?.sessionId || snapshot.finalizing) return snapshot;
  let clock = snapshot;
  for (const command of commands) {
    const seen = clock.nativeSequence || 0;
    if (command.sessionId !== clock.sessionId || command.sequence !== seen + 1 ||
        !Number.isFinite(command.at) || command.at < clock.sessionStartTs || command.at > now ||
        !['pause','resume'].includes(command.action)) continue;
    clock = {...clock, nativeSequence:command.sequence};
    if (command.action === 'pause' && !clock.paused && clock.startTs > 0) {
      const elapsed = elapsedAt(clock, command.at);
      if (clock.timerMode === 'pomodoro') {
        const advanced = advancePomodoroClock(clock.pomodoro, elapsed, clock.billingMode === "" ? STANDARD_MAX_SESSION_SECONDS : Infinity);
        if (advanced.finished) continue; // The normal completion flow owns the save.
        clock = {...clock, pomodoro:advanced.state, base:advanced.elapsed};
      } else {
        const limit=focusSessionLimit({premium:clock.billingMode!=="",mode:clock.mode,duration:clock.duration});
        if(elapsed>=limit)continue;
        clock.base=elapsed;
      }
      clock.startTs = null;
      clock.paused = true;
      clock.pauseCount = (clock.pauseCount || 0) + 1;
    } else if (command.action === 'resume' && clock.paused && !clock.pomodoro?.awaitingNext) {
      clock.startTs = command.at;
      clock.paused = false;
    }
  }
  return clock;
}

const available = Capacitor.isNativePlatform();
export const scopeStudyTimer = owner => {
  if (available) void plugin.scope({owner}).catch(() => {});
};
export async function readStudyTimerCommands(owner, sessionId, {hide = false} = {}) {
  if (!available || !owner || !sessionId) return [];
  try { return (await plugin.read({owner, sessionId, hide})).commands || []; }
  catch { return []; }
}
export async function syncStudyTimer(owner, state, visible) {
  if (!available || !owner) return [];
  try { return (await plugin.sync({owner, state, visible})).commands || []; }
  catch { return []; }
}
export function onStudyTimerAction(listener) {
  return available ? plugin.addListener('timerAction', listener) : null;
}
export function onStudyTimerOpen(listener) {
  return available ? plugin.addListener('timerOpen', listener) : null;
}
