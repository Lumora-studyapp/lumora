import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeTaskRecurrence, getDueSoonTasks, hasOverdueTasks } from './taskRecurrence.js';

test('Focus deadlines include overdue and the seven-day boundary, with at most three tasks', () => {
  const today = '2026-12-29';
  const tasks = [
    { id: 'within', dueDate: '2027-01-05' },
    { id: 'after', dueDate: '2027-01-06' },
    { id: 'undated', dueDate: '' },
    { id: 'invalid', dueDate: '2026-02-30' },
    { id: 'done', dueDate: today, completed: true },
    { id: 'today', dueDate: today },
    { id: 'overdue', dueDate: '2026-12-28' },
  ];
  assert.deepEqual(getDueSoonTasks(tasks, today).map(task => task.id), ['overdue', 'today', 'within']);
  assert.deepEqual(getDueSoonTasks([...tasks, { id: 'tomorrow', dueDate: '2026-12-30' }], today)
    .map(task => task.id), ['overdue', 'today', 'tomorrow']);
});

test('clearing any existing recurrence takes precedence over the legacy flag', () => {
  for (const recurrence of ['daily', 'weekly', 'monthly']) {
    const task = { recurrence, recurring: true };
    assert.equal(normalizeTaskRecurrence(task), recurrence);
    assert.equal(normalizeTaskRecurrence({ ...task, recurrence: '' }), '');
  }
});

test('legacy tasks without a recurrence field keep their existing daily recurrence', () => {
  assert.equal(normalizeTaskRecurrence({ recurring: true }), 'daily');
  assert.equal(normalizeTaskRecurrence({ recurring: false }), '');
  assert.equal(normalizeTaskRecurrence({}), '');
  assert.equal(normalizeTaskRecurrence({ recurrence: 'invalid', recurring: true }), '');
});
import {resolveTaskOccurrence,applyTaskOccurrencePatch,taskEditPatch} from './taskRecurrence.js';
const local=(date)=>new Date(date+'T12:00:00').getTime();
test('daily completion, undo, stale mutations and rollover remain one occurrence',()=>{
  const date=local('2026-01-12'),tomorrow=local('2026-01-13');
  const task=resolveTaskOccurrence({recurrence:'daily',createdAtMs:date},date);
  const completed=applyTaskOccurrencePatch(task,{completed:true,expectedOccurrence:task.occurrenceDate},date);
  assert.equal(completed.completed,true);
  assert.equal(applyTaskOccurrencePatch(completed,{completed:true,expectedOccurrence:task.occurrenceDate},date+1000).completedAtMs,date);
  assert.equal(applyTaskOccurrencePatch(completed,{completed:false,expectedOccurrence:task.occurrenceDate},date).completed,false);
  const reopened=resolveTaskOccurrence(completed,tomorrow);
  assert.equal(reopened.completed,false);
  assert.equal(reopened.dueDate,'2026-01-13');
  assert.throws(()=>applyTaskOccurrencePatch(reopened,{completed:true,expectedOccurrence:task.occurrenceDate},tomorrow),/next occurrence/);
});
test('monthly calendar anchor survives short months, leap years and missed periods',()=>{
  const task=resolveTaskOccurrence({recurrence:'monthly',dueDate:'2028-01-31',createdAtMs:local('2028-01-01')},local('2028-01-31'));
  const completed=applyTaskOccurrencePatch(task,{completed:true},local('2028-01-31'));
  const feb=resolveTaskOccurrence(completed,local('2028-02-29'));
  assert.equal(feb.dueDate,'2028-02-29');
  assert.equal(feb.completed,false);
  assert.equal(resolveTaskOccurrence(feb,local('2028-03-31')).dueDate,'2028-03-31');
  assert.equal(resolveTaskOccurrence(feb,local('2028-06-08')).dueDate,'2028-05-31');
});
test('weekly overdue occurrences advance on scheduled weekday and legacy recurrence resolves',()=>{
  const task=resolveTaskOccurrence({recurring:true,completed:true,createdAtMs:local('2026-04-04'),completedAtMs:local('2026-04-04')},local('2026-04-05'));
  assert.equal(task.completed,false);
  assert.equal(task.recurrence,'daily');
  const weekly=resolveTaskOccurrence({recurrence:'weekly',dueDate:'2026-04-04'},local('2026-04-27'));
  assert.equal(weekly.dueDate,'2026-04-25');
  assert.equal(applyTaskOccurrencePatch(weekly,{recurrence:''},local('2026-04-27')).recurring,false);
});
test('non-recurring tasks preserve completion when editing a due date',()=>{
  const task={recurrence:'',completed:true,completedAtMs:local('2026-01-01')};
  const edited=applyTaskOccurrencePatch(task,{dueDate:'2026-02-01'},local('2026-01-02'));
  assert.equal(edited.completed,true);
});

test('a title edit that spans a monthly rollover leaves the original calendar anchor intact',()=>{
  const feb=local('2026-02-28'),march=local('2026-03-31');
  const original=resolveTaskOccurrence({title:'Math',subject:'',recurrence:'monthly',dueDate:'2026-01-31'},feb);
  const marchTask=applyTaskOccurrencePatch(resolveTaskOccurrence(original,march),{completed:true},march);
  const patch=taskEditPatch(original,{...original,title:'Statistics'});
  assert.deepEqual(patch,{expectedOccurrence:'2026-02-28',title:'Statistics'});
  const edited=applyTaskOccurrencePatch(marchTask,patch,march);
  assert.equal(edited.title,'Statistics');
  assert.equal(edited.recurrenceAnchor,'2026-01-31');
  assert.equal(edited.dueDate,'2026-03-31');
  assert.equal(edited.completed,true);
  assert.equal(resolveTaskOccurrence(edited,local('2026-05-31')).dueDate,'2026-05-31');
});
test('stale schedule changes and completions cannot affect a later occurrence',()=>{
  const today=local('2026-04-10'),tomorrow=local('2026-04-11');
  const original=resolveTaskOccurrence({title:'Read',subject:'',recurrence:'daily',dueDate:'2026-04-10'},today);
  const reopened=resolveTaskOccurrence(original,tomorrow);
  assert.throws(()=>applyTaskOccurrencePatch(reopened,
    taskEditPatch(original,{...original,recurrence:'weekly'}),tomorrow),/next occurrence/);
  assert.throws(()=>applyTaskOccurrencePatch(reopened,
    taskEditPatch(original,{...original,dueDate:'2026-04-12'}),tomorrow),/next occurrence/);
  assert.throws(()=>applyTaskOccurrencePatch(reopened,
    {completed:true,expectedOccurrence:original.occurrenceDate},tomorrow),/next occurrence/);
  assert.equal(applyTaskOccurrencePatch(reopened,
    {completed:true,expectedOccurrence:reopened.occurrenceDate},tomorrow).completed,true);
});

test('Planner overdue dot depends on an incomplete, valid due date before the local day', () => {
  const tasks = [
    {dueDate:'2027-01-01', completed:true},
    {dueDate:'2027-01-02', completed:false},
    {dueDate:'', completed:false},
    {dueDate:'2026-02-30', completed:false},
  ];
  assert.equal(hasOverdueTasks(tasks,'2027-01-02'),false);
  assert.equal(hasOverdueTasks(tasks,'2027-01-03'),true);
  assert.equal(hasOverdueTasks(tasks.map(task=>({...task,completed:true})),'2027-01-03'),false);
});
