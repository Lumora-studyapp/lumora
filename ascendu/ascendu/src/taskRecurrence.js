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
