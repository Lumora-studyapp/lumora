import {normalizeNotificationTones} from './notificationTones.js';
import {advancePomodoroClock, pomodoroPhaseSeconds, sanitizePomodoroState} from './pomodoro.js';
import {getStudyDateKey, shiftStudyDateKey} from './studyWeek.js';

export const NOTIFICATION_KINDS = [
  ['timer', 'Study sessions'],
  ['daily', 'Daily study reminder'],
  ['streak', 'Streak reminder'],
  ['exams', 'Upcoming assessments'],
  ['plans', 'Planner due dates'],
];
const BASE_ID = 52800;
export const ownsNotification = id => Number.isInteger(id) && id >= BASE_ID && id < BASE_ID + 60;
export const PLANNER_REMINDER_DAYS = {
  exams: [7, 3, 1],
  plans: [7, 3, 1, 0],
};
const validTime = (value, fallback) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : fallback;
export function notificationPreferences(value = {}) {
  const input = value || {};
  return {
    ...Object.fromEntries(NOTIFICATION_KINDS.map(([key]) => [key, input[key] === true])),
    tones: normalizeNotificationTones(input.tones),
    liveTimer: input.liveTimer !== false,
    studyDays: Array.isArray(input.studyDays) ? [...new Set(input.studyDays.filter(d=>Number.isInteger(d)&&d>=0&&d<7))] : [],
    dailyTime: validTime(input.dailyTime, '19:00'),
    streakTime: validTime(input.streakTime, '21:00'),
    examsReminderDays: plannerReminderDays(input.examsReminderDays, 'exams'),
    plansReminderDays: plannerReminderDays(input.plansReminderDays, 'plans'),
  };
}

function plannerReminderDays(value, kind) {
  const options = PLANNER_REMINDER_DAYS[kind];
  return Array.isArray(value) ? options.filter(day => value.includes(day)) : [...options];
}

function alert(id, key, kind, title, body, when) {
  return {id: BASE_ID + id, key, kind, title, body, ...when};
}

export function timerNotifications(snapshot, now) {
  if (!snapshot?.sessionId || snapshot.paused || snapshot.finalizing || !(snapshot.startTs > 0)) return [];
  const origin = snapshot.startTs - Math.max(0, Number(snapshot.base) || 0) * 1000;
  if (snapshot.timerMode !== 'pomodoro') {
    const at = origin + Number(snapshot.duration) * 1000;
    return snapshot.mode === 'timer' && at > now
      ? [alert(0, snapshot.sessionId, 'timer', 'Study goal reached', 'Your timer is now counting overtime.', {at})] : [];
  }

  const result = [];
  let phase = sanitizePomodoroState(snapshot.pomodoro);
  let at = origin;
  while (!phase.awaitingNext) {
    const seconds = pomodoroPhaseSeconds(phase);
    at += seconds * 1000;
    const next = advancePomodoroClock(phase, seconds);
    const focus = phase.phase === 'focus';
    const slot = (phase.round - 1) * 2 + (focus ? 0 : 1);
    if (at > now) {
      const title = next.finished ? 'Pomodoro complete' : focus ? 'Focus round complete' : 'Break complete';
      const body = next.finished ? 'You finished all your focus rounds.' : focus ? 'Time for a break.' :
        next.state.awaitingNext ? 'Start your next focus round when you’re ready.' : 'Your next focus round has started.';
      result.push(alert(slot, snapshot.sessionId, 'timer', title, body, {at}));
    }
    if (next.finished) break;
    phase = next.state;
  }
  return result;
}

function localDateAt(key, clock) {
  const [year, month, day] = String(key || '').split('-').map(Number);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key || '')) return null;
  const [hour, minute] = clock.split(':').map(Number);
  const date = new Date(year, month - 1, day, hour, minute);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

function streakAlert(studyDates, clock, now) {
  const days = new Set(studyDates);
  const today = getStudyDateKey(now);
  const atRisk = days.has(today) ? shiftStudyDateKey(today, 1) :
    days.has(shiftStudyDateKey(today, -1)) ? today : null;
  if (!atRisk) return null;
  const [hour, minute] = clock.split(':').map(Number);
  const local = new Date(now);
  for (let offset = 0; offset < 3; offset++) {
    const at = new Date(local.getFullYear(), local.getMonth(), local.getDate() + offset, hour, minute).getTime();
    if (at > now && getStudyDateKey(at) === atRisk) {
      return alert(17, atRisk, 'streak', 'Keep your study streak', 'A study session today keeps your streak going.', {at});
    }
  }
  return null;
}

export function reminderNotifications(preferences, {studyDates = [], exams = [], tasks = []}, now) {
  const reminders = [];
  if (preferences.daily) {
    const [hour, minute] = preferences.dailyTime.split(':').map(Number);
    const selected = preferences.studyDays || [];
    if (selected.length && selected.length < 7) {
      selected.forEach((day,index) => {
        const weekday = (day+1)%7+1;
        reminders.push(alert(index===0?16:18+index, 'study-'+day, 'daily', 'Time to study', 'Ready for a focus session?', {on:{weekday,hour,minute,second:0}}));
      });
    } else {
      reminders.push(alert(16, preferences.dailyTime, 'daily', 'Time to study', 'Ready for a focus session?', {on: {hour, minute, second: 0}}));
    }
  }
  if (preferences.streak) {
    const reminder = streakAlert(studyDates, preferences.streakTime, now);
    if (reminder) reminders.push(reminder);
  }

  const planner = [];
  if (preferences.exams) {
    for (const item of exams) {
      if (item.completed) continue;
      const time = validTime(typeof item.time === 'string' ? item.time.padStart(5, '0') : '', '');
      if (!localDateAt(item.date, time || '09:00')) continue;
      for (const days of preferences.examsReminderDays) {
        const at = localDateAt(shiftStudyDateKey(item.date, -days), time || '09:00')?.getTime();
        if (at > now) planner.push({at, key: `exam:${item.id || item.date + ':' + time}:${days}`, kind: 'exams',
          title: days === 1 ? 'Assessment due tomorrow' : `Assessment due in ${days} days`,
          body: 'Open Planner to see what’s coming up.'});
      }
    }
  }
  if (preferences.plans) {
    for (const item of tasks) {
      if (item.completed) continue;
      if (!localDateAt(item.dueDate, '09:00')) continue;
      for (const days of preferences.plansReminderDays) {
        const at = localDateAt(shiftStudyDateKey(item.dueDate, -days), '09:00')?.getTime();
        if (at > now) planner.push({at, key: `task:${item.id}:${days}`, kind: 'plans',
          title: days === 0 ? 'Task due today' : days === 1 ? 'Task due tomorrow' : `Task due in ${days} days`,
          body: 'Open Planner to review your due tasks.'});
      }
    }
  }
  planner.sort((a, b) => a.at - b.at || a.key.localeCompare(b.key));
  const extraDays = Math.max(0, reminders.filter(item=>item.kind==='daily').length-1);
  planner.slice(0, 40-extraDays).forEach(({key, kind, title, body, at}, index) => {
    reminders.push(alert(19 + extraDays + index, key, kind, title, body, {at}));
  });
  return reminders;
}
