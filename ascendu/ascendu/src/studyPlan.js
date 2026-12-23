import {STANDARD_MAX_SESSION_SECONDS} from "./sessionDuration.js";

export const studyObstacles = [
  "Getting started", "Staying focused", "Studying consistently", "Finding more study time",
];
const preferredMinutes = [15,25,30,45];

export function getWeeklyMinutes(answers) {
  const saved = answers.weeklyMinutes;
  if (Number.isInteger(saved) && saved >= 15 && saved <= 2400) return saved;
  const legacyHours = Number.parseInt(answers.studyHours,10);
  return Number.isFinite(legacyHours) && legacyHours > 0 ? Math.min(2400,legacyHours*60) : 90;
}

export function getStudyPlan(answers) {
  const weeklyMinutes = getWeeklyMinutes(answers);
  const suggested = preferredMinutes[studyObstacles.indexOf(answers.obstacle)] ?? 30;
  // Higher weekly targets can use more than seven sessions so the suggested
  // first countdown always fits the free Focus limit.
  const maxMinutes = STANDARD_MAX_SESSION_SECONDS/60;
  const sessions = Math.max(Math.min(7,Math.ceil(weeklyMinutes/suggested)),Math.ceil(weeklyMinutes/maxMinutes));
  const base = Math.floor(weeklyMinutes/sessions);
  const remainder = weeklyMinutes%sessions;
  const sessionMinutes = Array.from({length:sessions},(_,index)=>base+Number(index<remainder));
  return {weeklyMinutes,sessions,firstMinutes:sessionMinutes[0],sessionMinutes};
}
