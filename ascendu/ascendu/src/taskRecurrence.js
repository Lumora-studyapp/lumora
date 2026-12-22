export const TASK_RECURRENCE_OPTIONS = Object.freeze([
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
]);

export const cleanTaskRecurrence = value => TASK_RECURRENCE_OPTIONS.some(option => option.value === value) ? value : '';

export function normalizeTaskRecurrence(task) {
  if (Object.prototype.hasOwnProperty.call(task, 'recurrence')) return cleanTaskRecurrence(task.recurrence);
  return task.recurring === true ? 'daily' : '';
}
export function localTaskDate(value = Date.now()) {
  const date = new Date(value);
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
}

function dateNumber(key) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(key))) return NaN;
  const timestamp = Date.parse(key + 'T00:00:00Z');
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0,10) === key ? timestamp : NaN;
}

export function hasOverdueTasks(tasks, today = localTaskDate()) {
  const day = dateNumber(today);
  return tasks.some(task => task && !task.completed && dateNumber(task.dueDate) < day);
}

export function getDueSoonTasks(tasks, today) {
  const windowEnd = dateNumber(today) + 7 * 86400000;
  return tasks
    .filter(task => !task.completed && dateNumber(task.dueDate) <= windowEnd)
    .sort((first, second) => first.dueDate.localeCompare(second.dueDate))
    .slice(0, 3);
}

function occurrenceAt(anchor, recurrence, today) {
  const start = dateNumber(anchor), end = dateNumber(today);
  if (end < start) return anchor;
  if (recurrence !== 'monthly') {
    const interval = (recurrence === 'weekly' ? 7 : 1) * 86400000;
    return new Date(start + Math.floor((end-start)/interval)*interval).toISOString().slice(0,10);
  }
  const original = new Date(start), current = new Date(end);
  function inMonth(year, month) {
    const last = new Date(Date.UTC(year,month+1,0)).getUTCDate();
    return new Date(Date.UTC(year,month,Math.min(original.getUTCDate(),last))).toISOString().slice(0,10);
  }
  const candidate = inMonth(current.getUTCFullYear(),current.getUTCMonth());
  return candidate <= today ? candidate : inMonth(current.getUTCFullYear(),current.getUTCMonth()-1);
}

// A series has one visible occurrence. Calendar rollover is derived on read
// and persisted in the next mutation, with no background writes or backlog.
export function resolveTaskOccurrence(task, now = Date.now()) {
  const recurrence = normalizeTaskRecurrence(task);
  if (!recurrence) return {...task, recurrence, recurring:false, recurrenceAnchor:'', occurrenceDate:'', completedOccurrence:''};
  const today = localTaskDate(now);
  const anchor = [task.recurrenceAnchor,task.dueDate,localTaskDate(task.createdAtMs || now)]
    .find(key => Number.isFinite(dateNumber(key)));
  const scheduled = occurrenceAt(anchor,recurrence,today);
  const stored = Number.isFinite(dateNumber(task.occurrenceDate)) ? task.occurrenceDate : "";
  const occurrenceDate = stored > scheduled ? stored : scheduled;
  const completedOccurrence = task.completedOccurrence || (task.completed
    ? occurrenceAt(anchor,recurrence,localTaskDate(task.completedAtMs || task.updatedAtMs || task.createdAtMs || now))
    : '');
  const completed = completedOccurrence === occurrenceDate;
  return {...task, recurrence, recurring:true, recurrenceAnchor:anchor, occurrenceDate, completedOccurrence,
    dueDate:occurrenceDate, completed, completedAtMs:completed ? task.completedAtMs : 0};
}

// Omit untouched schedule fields so editing a title after a calendar rollover
// cannot reset the recurrence anchor to the occurrence shown when editing began.
export function taskEditPatch(original, draft) {
  return {
    expectedOccurrence: original.occurrenceDate || '',
    ...Object.fromEntries(['title', 'subject', 'dueDate', 'recurrence']
      .filter(field => draft[field] !== original[field])
      .map(field => [field, draft[field]])),
  };
}

export function applyTaskOccurrencePatch(current, patch, now = Date.now()) {
  const task = resolveTaskOccurrence(current, now);
  const changesOccurrence = ['completed', 'dueDate', 'recurrence'].some(field => Object.hasOwn(patch, field));
  if (changesOccurrence && patch.expectedOccurrence !== undefined &&
      patch.expectedOccurrence !== task.occurrenceDate) {
    throw new Error('This task has moved to its next occurrence. Please try again.');
  }
  const recurrenceChanged = Object.hasOwn(patch,'recurrence') && patch.recurrence !== task.recurrence;
  const dateChanged = Object.hasOwn(patch,'dueDate') && patch.dueDate !== task.dueDate;
  const {expectedOccurrence,...changes}=patch;
  const next = {...task,...changes};
  if (normalizeTaskRecurrence(next) && (recurrenceChanged || dateChanged)) {
    next.recurrenceAnchor = next.dueDate || localTaskDate(now);
    next.occurrenceDate = '';
    next.completedOccurrence = '';
    next.completed = false;
    next.completedAtMs = 0;
  }
  const resolved = resolveTaskOccurrence(next, now);
  if (Object.hasOwn(patch,'completed')) {
    resolved.completed = patch.completed === true;
    resolved.completedAtMs = resolved.completed ? (task.completedAtMs || now) : 0;
    resolved.completedOccurrence = resolved.completed ? resolved.occurrenceDate : '';
  }
  return resolved;
}
