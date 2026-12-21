import { summarize, subjectParts } from "./statsModel.js";
import { getStudyWeek, splitStudySessionByWeek } from "./studyWeek.js";

const allowedSubject = value => typeof value === "string" && /^[\w-]{1,80}$/.test(value) && !Object.hasOwn(Object.prototype, value);
const emptyRow = () => ({ totalSecs: 0, sessions: 0, subjects: {} });

// Admin corrections must use the same allocation version as the callable.
// Otherwise resync/edit can move the carried-over part of a session into its
// start week and later subtraction will remove the wrong contribution.
export function sessionContributionRows(entry) {
  const rows = new Map();
  const start = Number(entry?.startTs || entry?.ts);
  const secs = Math.round(Number(entry?.secs) || 0);
  if (!Number.isFinite(start) || start <= 0 || secs <= 0) return rows;
  const normalized = { ...entry, ts: start, secs };
  if (entry.aggregationVersion === 2 || (entry.admin && !entry.endTs)) {
    const end = Number(entry.endTs) > start ? Number(entry.endTs) : start + 1;
    let cursor = start;
    while (cursor < end) {
      const week = getStudyWeek(cursor);
      const boundary = Math.min(end, +week.endExclusive);
      const summary = summarize([normalized], cursor, boundary);
      if (summary.secs || summary.count) {
        rows.set(week.key, { totalSecs: summary.secs, sessions: summary.count, subjects: summary.subjects });
      }
      cursor = boundary;
    }
    rows.set("all", { totalSecs: secs, sessions: 1, subjects: summarize([normalized], start, end).subjects });
    return rows;
  }

  // Version 1 callable sessions retain their original proportional rounding,
  // so deltas and rebuilt rows remain compatible with existing saved boards.
  const weeks = splitStudySessionByWeek(start, entry.endTs || start + secs * 1000, secs);
  const parts = entry.subjectSegments?.length ? entry.subjectSegments : [{ subject: entry.subject, secs }];
  const all = { totalSecs: secs, sessions: 1, subjects: {} };
  for (const part of parts) {
    if (allowedSubject(part.subject)) {
      all.subjects[part.subject] = (all.subjects[part.subject] || 0) + Number(part.secs || 0);
    }
  }
  let before = 0;
  for (const week of weeks) {
    const subjects = {};
    for (const [subject, focusSecs] of Object.entries(all.subjects)) {
      subjects[subject] = Math.round(focusSecs * (before + week.secs) / secs)
        - Math.round(focusSecs * before / secs);
    }
    rows.set(week.weekKey, { totalSecs: week.secs, sessions: week.sessions, subjects });
    before += week.secs;
  }
  rows.set("all", all);
  return rows;
}

function accumulate(rows, contributions, sign = 1) {
  for (const [key, contribution] of contributions) {
    const row = rows.get(key) || emptyRow();
    row.totalSecs += sign * contribution.totalSecs;
    row.sessions += sign * contribution.sessions;
    for (const [subject, secs] of Object.entries(contribution.subjects)) {
      const total = (row.subjects[subject] || 0) + sign * secs;
      if (total) row.subjects[subject] = total;
      else delete row.subjects[subject];
    }
    rows.set(key, row);
  }
  return rows;
}

export function historyContributionRows(history) {
  const rows = new Map();
  for (const entry of history || []) accumulate(rows, sessionContributionRows(entry));
  return rows;
}

export function addSessionContributionDelta(deltas, before, after) {
  accumulate(deltas, sessionContributionRows(before), -1);
  return accumulate(deltas, sessionContributionRows(after));
}

// Keep subject totals consistent with the duration after an admin adjustment,
// including version 1 records whose original segment lengths are persisted.
export function sessionWithAdjustedDuration(entry, secs, now = Date.now()) {
  if (!secs) return null;
  const next = {
    ...entry, secs, originalSecs: entry.originalSecs ?? entry.secs,
    edited: true, editedAt: now,
  };
  if (entry.subjectSegments?.length) {
    next.subjectSegments = subjectParts(next).filter(part => part.secs > 0);
  }
  return next;
}
