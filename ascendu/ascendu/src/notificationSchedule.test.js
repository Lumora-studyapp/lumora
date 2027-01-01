import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {NOTIFICATION_TONES} from './notificationTones.js';
import {createPomodoroState} from './pomodoro.js';
import {notificationPreferences, reminderNotifications, timerNotifications} from './notificationSchedule.js';
import {createNotificationQueue} from './nativeNotifications.js';
import {emailCredentialError} from './emailCredentialError.js';

const startTs = new Date('2026-12-18T06:00:00Z').getTime();
const countdown = {sessionId:'test-session', startTs, mode:'timer', duration:300, base:0};
const focus = minutes => minutes * 60_000;

test('countdown scheduling uses the persisted clock and cancels on pause or stop', () => {
  const [goal] = timerNotifications(countdown, startTs);
  assert.equal(goal.at, startTs + focus(5));
  assert.deepEqual(timerNotifications({...countdown, paused:true}, startTs), []);
  assert.deepEqual(timerNotifications(null, startTs), []);
  assert.deepEqual(timerNotifications({...countdown, finalizing:true}, startTs), []);
  assert.deepEqual(timerNotifications({...countdown, mode:'stopwatch'}, startTs), []);
  assert.deepEqual(timerNotifications(countdown, goal.at), []);
  const resumed = startTs + focus(10);
  const [newGoal] = timerNotifications({...countdown, startTs:resumed, base:120}, resumed);
  assert.equal(newGoal.id, goal.id);
  assert.equal(newGoal.at, resumed + focus(3));
});

test('Pomodoro schedules reachable focus and break boundaries across background catch-up', () => {
  const pomodoro = createPomodoroState({focusLengthMinutes:5, breakLengthMinutes:1, plannedRounds:3, autoStartNext:true});
  const snapshot = {...countdown, timerMode:'pomodoro', pomodoro};
  const alerts = timerNotifications(snapshot, startTs);
  assert.deepEqual(alerts.map(item => (item.at - startTs) / focus(1)), [5,6,11,12,17]);
  assert.equal(alerts.at(-1).title, 'Pomodoro complete');
  assert.deepEqual(timerNotifications(snapshot, startTs + focus(7)), alerts.slice(2));
  const manual = timerNotifications({...snapshot, pomodoro:{...pomodoro,autoStartNext:false}}, startTs);
  assert.equal(manual.length, 2);
  assert.match(manual.at(-1).body, /when you’re ready/);
  assert.deepEqual(timerNotifications({...snapshot,pomodoro:{...pomodoro,awaitingNext:true}}, startTs), []);
});

test('study settings are opt-in with editable times and reminders respect the study-day cutoff', () => {
  const original = process.env.TZ;
  process.env.TZ = 'Australia/Melbourne';
  try {
    const defaults = notificationPreferences({dailyTime:'25:00'});
    assert.equal(defaults.dailyTime, '19:00');
    assert.deepEqual(reminderNotifications(defaults, {}, startTs), []);
    const prefs = notificationPreferences({daily:true,streak:true,dailyTime:'07:10'});
    const now = new Date(2026,11,18,17).getTime();
    const [daily, streak] = reminderNotifications(prefs, {studyDates:['2026-12-17']}, now);
    assert.deepEqual(daily.on, {hour:7,minute:10,second:0});
    assert.equal(streak.at, new Date(2026,11,18,21).getTime());
    const next = reminderNotifications(prefs, {studyDates:['2026-12-18']}, now);
    assert.equal(next[1].at, new Date(2026,11,19,21).getTime());
    assert.equal(reminderNotifications(prefs, {studyDates:['2026-12-16']}, now).length, 1);
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
});

test('Planner calculates exam and task deadlines, ignores completed items and caps pending reminders', () => {
  const original = process.env.TZ;
  process.env.TZ = 'Australia/Melbourne';
  try {
    const prefs = notificationPreferences({exams:true, plans:true, examsReminderDays:[1], plansReminderDays:[0]});
    const now = new Date(2026,9,2,10).getTime();
    const timed = {id:'exam',date:'2026-10-04',time:'9:30'};
    const dateOnly = {id:'test',date:'2026-10-04'};
    const tasks = [{id:'task',dueDate:'2026-10-04'}, {id:'done',dueDate:'2026-10-03',completed:true}];
    const alerts = reminderNotifications(prefs, {exams:[timed,dateOnly],tasks}, now);
    assert.equal(alerts[0].at, new Date(2026,9,3,9).getTime());
    assert.equal(alerts[1].at, new Date(2026,9,3,9,30).getTime()); // Keep local wall time across DST.
    assert.equal(alerts[2].at, new Date(2026,9,4,9).getTime());
    const manyTasks = Array.from({length:50}, (_, id) => ({id,dueDate:'2026-10-04'}));
    assert.equal(reminderNotifications(prefs, {tasks:manyTasks}, now).length, 40);
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
});

test('Planner reminder offsets default to 7, 3 and 1 and can be changed independently', () => {
  const now = new Date(2026, 8, 20).getTime();
  const exams = [{id:'exam', date:'2026-10-04'}];
  const tasks = [{id:'task', dueDate:'2026-10-04'}];
  const prefs = notificationPreferences({exams:true, plans:true});
  const alerts = reminderNotifications(prefs, {exams, tasks}, now);
  assert.deepEqual(alerts.filter(alert => alert.kind === 'exams').map(alert => new Date(alert.at).getDate()), [27,1,3]);
  assert.deepEqual(alerts.filter(alert => alert.kind === 'plans').map(alert => new Date(alert.at).getDate()), [27,1,3,4]);
  const custom = notificationPreferences({...prefs, examsReminderDays:[], plansReminderDays:[3,3,10]});
  assert.deepEqual(reminderNotifications(custom, {exams, tasks}, now).map(alert => alert.key), ['task:task:3']);
  assert.equal(reminderNotifications({...custom, plans:false}, {exams, tasks}, now).length, 0);
  const edited = reminderNotifications(custom, {tasks:[{...tasks[0], dueDate:'2026-10-06'}]}, now);
  assert.equal(new Date(edited[0].at).getDate(), 3);
});

function mockDevice() {
  const pending = new Map();
  const delivered = new Map();
  const channels = new Map();
  let schedules = 0;
  let waitForSchedule;
  const plugin = {
    async createChannel(channel) { channels.set(channel.id, channel); },
    async getPending() { return {notifications:[...pending.values()]}; },
    async schedule({notifications}) {
      schedules++;
      if (waitForSchedule) await waitForSchedule;
      for (const item of notifications) pending.set(item.id, item);
    },
    async cancel({notifications}) { for (const item of notifications) pending.delete(item.id); },
    async getDeliveredNotifications() { return {notifications:[...delivered.values()]}; },
    async removeDeliveredNotifications({notifications}) { for (const item of notifications) delivered.delete(item.id); },
  };
  return {plugin, pending, delivered, channels, count:()=>schedules, block:gate=>{waitForSchedule=gate;}};
}

test('the native queue reconciles unchanged alarms and replaces them after resume or precision changes', async () => {
  const device = mockDevice();
  const sync = createNotificationQueue(device.plugin, {android:true,now:()=>startTs});
  const desired = timerNotifications(countdown, startTs);
  await sync({owner:'account-a',desired,exact:true});
  const id = desired[0].id;
  assert.equal(device.pending.get(id).isExactNotification, true);
  device.delivered.set(id, {id}); // Android does not return owner metadata for delivered alerts.
  await sync({owner:'account-a',desired,exact:true});
  assert.equal(device.count(), 1);
  assert.equal(device.delivered.size, 1);
  const resumed = timerNotifications({...countdown,startTs:startTs+focus(1),base:30}, startTs);
  await sync({owner:'account-a',desired:resumed,exact:false});
  assert.equal(device.pending.get(id).isExactNotification, false);
  assert.equal(device.pending.get(id).schedule.at.getTime(), resumed[0].at);
  device.pending.set(999, {id:999});
  await sync({owner:'account-b'});
  assert.equal(device.delivered.size, 0);
  assert.deepEqual([...device.pending.keys()], [999]);
});

test('a pause cancels the alarm even when an older native schedule call is still in flight', async () => {
  const device = mockDevice();
  const sync = createNotificationQueue(device.plugin, {now:()=>startTs});
  let release;
  device.block(new Promise(resolve => { release = resolve; }));
  const starting = sync({owner:'account-a', desired:timerNotifications(countdown, startTs)});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(device.count(), 1);
  const paused = sync({owner:'account-a', desired:[]});
  release();
  await Promise.all([starting, paused]);
  assert.equal(device.pending.size, 0);
});

test('email errors distinguish Firebase responses without guessing for masked errors', () => {
  assert.equal(emailCredentialError('auth/user-not-found'), 'This email isn’t registered.');
  assert.equal(emailCredentialError('auth/wrong-password'), 'That password is incorrect.');
  assert.equal(emailCredentialError('auth/invalid-credential'), 'That email or password isn’t correct.');
  assert.equal(emailCredentialError('auth/too-many-requests'), null);
});

test('changing one category tone reschedules its alerts at the original deadline', async () => {
  for (const android of [false, true]) {
    const device = mockDevice();
    const sync = createNotificationQueue(device.plugin, {android, now:()=>startTs});
    const [timer] = timerNotifications(countdown, startTs);
    const [daily] = reminderNotifications(notificationPreferences({daily:true}), {}, startTs);
    const desired = [timer,daily];
    await sync({owner:'account',desired});
    assert.equal(device.pending.get(timer.id).sound, 'sparkle.wav');
    const reminder = device.pending.get(daily.id);
    assert.equal(reminder.sound, android ? 'water_drop.wav' : 'water-drop.wav');

    await sync({owner:'account',desired,tones:{timer:'silent'}});
    const updated = device.pending.get(timer.id);
    assert.equal(updated.schedule.at.getTime(), timer.at);
    assert.equal(updated.sound, android ? 'lumora_silent.wav' : undefined);
    assert.equal(device.pending.get(daily.id), reminder);
    if (android) assert.equal(device.channels.get(updated.channelId).sound,'lumora_silent.wav');

    await sync({owner:'account',desired,tones:{timer:'confirm',reminder:'achievement'}});
    assert.equal(device.pending.get(timer.id).sound, 'confirm.wav');
    assert.equal(device.pending.get(daily.id).sound, 'achievement.wav');
    assert.deepEqual(device.pending.get(daily.id).schedule.on, daily.on);
  }
});

test('native projects package the existing preview WAVs and the Android silent tone', () => {
  const xcode = readFileSync(new URL('../ios/App/App.xcodeproj/project.pbxproj',import.meta.url),'utf8');
  for (const {file} of NOTIFICATION_TONES.filter(tone => tone.file)) {
    const wav = readFileSync(new URL('../public/sounds/'+file,import.meta.url));
    const bundled = readFileSync(new URL('../android/app/src/main/res/raw/'+file.replaceAll('-','_'),import.meta.url));
    assert.deepEqual(bundled, wav);
    const reference = xcode.split('\n').find(line => line.includes(`path = "../../public/sounds/${file}"`));
    assert.ok(reference?.includes('sourceTree = SOURCE_ROOT'));
    assert.ok(xcode.split('/* Begin PBXResourcesBuildPhase section */')[1].includes(`/* ${file} in Resources */`));
  }
  const silent = readFileSync(new URL('../android/app/src/main/res/raw/lumora_silent.wav',import.meta.url));
  assert.equal(silent.toString('ascii',0,4),'RIFF');
  assert.ok(silent.subarray(44).every(value=>value===0));
});
