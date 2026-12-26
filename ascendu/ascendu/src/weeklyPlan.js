import { getStudyWeek } from './studyWeek.js';
import { cleanSessions, summarize } from './statsModel.js';

export const MAX_DAILY_GOAL_MINUTES = 600;
export const MAX_PLAN_FOCUS_MINUTES = 180;
export const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const defaultPlan = {
  version: 1,
  daily: 25,
  focus: 25,
  rest: 5,
  days: [0, 1, 2, 3, 4],
  period: 'Flexible',
  time: '19:00',
  remind: false,
  rain: false,
  scene: 'Study Corner',
  model: 'man',
  subjectIds: [],
};
export function validPlan(plan) {
  return (
    plan?.version === 1 &&
    ['daily', 'focus', 'rest'].every(
      (k) =>
        Number.isInteger(plan[k]) &&
        plan[k] >= (k === 'rest' ? 1 : 5) &&
        plan[k] <= { daily: MAX_DAILY_GOAL_MINUTES, focus: MAX_PLAN_FOCUS_MINUTES, rest: 60 }[k],
    ) &&
    plan.focus <= plan.daily &&
    ['Morning', 'Afternoon', 'Evening', 'Flexible'].includes(plan.period) &&
    ['man', 'woman'].includes(plan.model) &&
    ['Study Corner', 'Quiet plum'].includes(plan.scene) &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(plan.time) &&
    typeof plan.rain === 'boolean' &&
    typeof plan.remind === 'boolean' &&
    (plan.name == null || typeof plan.name === 'string') &&
    (plan.motivation == null || typeof plan.motivation === 'string') &&
    Array.isArray(plan.days) &&
    plan.days.length > 0 &&
    new Set(plan.days).size === plan.days.length &&
    plan.days.every((i) => Number.isInteger(i) && i >= 0 && i <= 6) &&
    Array.isArray(plan.subjectIds) &&
    plan.subjectIds.length > 0 &&
    plan.subjectIds.every((id) => typeof id === 'string' && id.length > 0)
  );
}
export function recommendations(answers) {
  const daily = answers.daily ?? Math.min(180, Math.max(15, (answers.baseline ?? 15) + 10));
  const focus = Math.min(daily, MAX_PLAN_FOCUS_MINUTES, answers.focus ?? answers.attention ?? 25);
  const rest = answers.rest ?? (focus >= 45 ? 10 : 5);
  return { ...defaultPlan, ...answers, daily, focus, rest };
}
export function goalDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (!hours) return minutes + ' min';
  return hours + ' hr' + (remainder ? ' ' + remainder + ' min' : '');
}
export function buildPlan(answers) {
  const config = recommendations(answers);
  const plan = Object.fromEntries(Object.keys(defaultPlan).map((key) => [key, config[key]]));
  const subjects = answers.subjects?.length
    ? answers.subjects
    : [{ id: 'general', label: 'General study', color: '#784A92', emoji: '📖' }];
  return {
    ...plan,
    subjectIds: subjects.map((item) => item.id),
    motivation: answers.motivation || 'Build consistency',
    name: answers.name?.trim() || '',
  };
}
export function projection(plan) {
  const weekly = plan.daily * plan.days.length;
  return [weekly, (weekly * 52) / 12, weekly * 52].map((minutes) => Number((minutes / 60).toFixed(2)));
}
export function planProgress(plan, history, queue, now = Date.now()) {
  const week = getStudyWeek(now);
  const saved = Array.isArray(history) ? history : [];
  const seen = new Set(saved.map((row) => row.sessionId));
  const pending = (queue || [])
    .filter((row) => {
      const id = row.entry?.sessionId;
      if (row.error || !id || seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .map(({ entry }) => ({ ...entry, ts: entry.startTs }));
  const seconds = summarize(cleanSessions([...saved, ...pending], now), week.start, now + 1).secs;
  return { minutes: Math.floor(seconds / 60), target: plan.daily * plan.days.length };
}
export function nextBlock(plan, subjects, date = new Date()) {
  const day = (date.getDay() + 6) % 7;
  const index = Math.max(
    0,
    plan.days.findIndex((d) => d >= day),
  );
  const available = plan.subjectIds.map((id) => subjects.find((s) => s.id === id)).filter(Boolean);
  return {
    day: days[plan.days[index]],
    subject: available[index % available.length] || subjects[0],
    minutes: plan.focus,
  };
}
