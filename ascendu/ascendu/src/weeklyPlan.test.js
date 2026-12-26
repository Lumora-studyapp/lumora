import test from 'node:test';
import { studySuggestions } from './statsModel.js';
import assert from 'node:assert/strict';
import { buildPlan, nextBlock, planProgress, projection, validPlan } from './weeklyPlan.js';
import { notificationPreferences, reminderNotifications, ownsNotification } from './notificationSchedule.js';
import { currentPlans, matchingStorePlan } from './monetizationBilling.js';

test('a plan uses the baseline and attention span, excluding sensitive survey answers', () => {
  const plan = buildPlan({
    baseline: 60,
    attention: 45,
    name: ' Rae ',
    obstacles: ['Burnout'],
    education: 4,
  });
  assert.deepEqual([plan.daily, plan.focus, plan.rest, plan.name], [70, 45, 10, 'Rae']);
  assert.equal(plan.obstacles, undefined);
  assert.equal(plan.education, undefined);
  assert.ok(validPlan(plan));
  assert.ok(validPlan(buildPlan({})));
  assert.equal(buildPlan({ attention: 60, daily: 20 }).focus, 20);
  for (const patch of [
    { days: [] },
    { days: [0, 0] },
    { days: [7] },
    { time: '25:00' },
    { focus: 75 },
    { rest: 61 },
    { daily: -5 },
    { name: {} },
    { subjectIds: [] },
  ]) {
    assert.equal(validPlan({ ...plan, ...patch }), false);
  }
});
test('day edits immediately recalculate all projections and change the next session', () => {
  const subjects = [{ id: 'chem' }, { id: 'music' }];
  const plan = buildPlan({ daily: 60, days: [0, 2, 4], subjects, focus: 35 });
  assert.deepEqual(projection(plan), [3, 13, 156]);
  assert.deepEqual(projection({ ...plan, days: [0, 1, 2, 3, 4, 5, 6] }), [7, 30.33, 364]);
  assert.deepEqual(nextBlock(plan, subjects, new Date(2026, 0, 6)), {
    day: 'Wed',
    subject: subjects[1],
    minutes: 35,
  });
  assert.equal(nextBlock(plan, subjects, new Date(2026, 0, 10)).day, 'Mon');
  assert.equal(nextBlock(plan, [subjects[0]], new Date(2026, 0, 6)).subject.id, 'chem');
});
test('weekly progress counts each synced or pending session once and excludes failed or past sessions', () => {
  const now = Date.UTC(2026, 5, 10, 10);
  const startTs = now - 1800000;
  const row = { sessionId: 'saved', secs: 600, ts: startTs };
  const pending = { entry: { startTs, secs: 300, sessionId: 'next' } };
  const queue = [
    pending,
    pending,
    { entry: { ...row, startTs } },
    { ...pending, entry: { ...pending.entry, sessionId: 'error' }, error: 'invalid' },
  ];
  assert.deepEqual(planProgress(buildPlan({}), [row, { ...row, ts: startTs - 7 * 86400000 }], queue, now), {
    minutes: 15,
    target: 125,
  });
});
test('weekly reminders use device weekdays and stay clear of timer and task IDs', () => {
  const now = Date.UTC(2026, 5, 10);
  const preferences = notificationPreferences({
    daily: true,
    studyDays: [0, 1, 3, 4, 5, 6, 6, 8],
    dailyTime: '08:35',
    plans: true,
  });
  const tasks = Array.from({ length: 50 }, (_, id) => ({ id, dueDate: '2026-06-19' }));
  const alerts = reminderNotifications(preferences, { tasks }, now);
  assert.deepEqual(
    alerts.slice(0, 6).map((a) => a.on.weekday),
    [2, 3, 5, 6, 7, 1],
  );
  assert.equal(alerts[0].on.minute, 35);
  assert.equal(new Set(alerts.map((a) => a.id)).size, alerts.length);
  assert.ok(alerts.every((a) => ownsNotification(a.id) && a.id !== 52818));
  const daily = reminderNotifications({ ...preferences, studyDays: [0, 1, 2, 3, 4, 5, 6] }, {}, now);
  assert.equal(daily.length, 1);
  assert.equal(daily[0].on.weekday, undefined);
});
const product = {
  identifier: 'monthly',
  priceString: '$5.00',
  price: 5,
  currencyCode: 'USD',
  subscriptionPeriod: 'P1M',
};
const store = (patch, status = 2) => ({
  getOfferings: async () => ({
    current: { identifier: 'current', monthly: { identifier: 'monthly', product: { ...product, ...patch } } },
  }),
  checkTrialOrIntroductoryPriceEligibility: async () => ({ monthly: { status } }),
});
test('iOS displays the actual 7-day or 1-month offer and rejects eligibility or duration changes', async () => {
  const introPrice = {
    price: 0,
    priceString: '$0.00',
    periodUnit: 'WEEK',
    periodNumberOfUnits: 1,
    cycles: 1,
  };
  const [short] = await currentPlans(store({ introPrice }), 'ios');
  const [long] = await currentPlans(store({ introPrice: { ...introPrice, periodUnit: 'MONTH' } }), 'ios');
  assert.equal(short.offers[0].duration, '7 days');
  assert.equal(long.offers[0].duration, '1 month');
  assert.equal(short.price, long.price);
  assert.equal(matchingStorePlan(short, long), false);
  for (const status of [0, 1, 3]) {
    const [regular] = await currentPlans(store({ introPrice }, status), 'ios');
    assert.deepEqual(regular.offers, []);
    assert.equal(matchingStorePlan(short, regular), false);
  }
  const offline = store({ introPrice });
  offline.checkTrialOrIntroductoryPriceEligibility = async () => {
    throw Error('offline');
  };
  assert.deepEqual((await currentPlans(offline, 'ios'))[0].offers, []);
  const [paid] = await currentPlans(
    store({ introPrice: { ...introPrice, price: 2, priceString: '$2' } }),
    'ios',
  );
  assert.equal(paid.offers[0].free, false);
  assert.equal(matchingStorePlan(short, paid), false);
});
test('Play checkout binds each displayed phase to the exact store option', async () => {
  const recurring = {
    billingPeriod: { unit: 'MONTH', value: 1 },
    price: { amountMicros: 5000000, formatted: '$5.00' },
  };
  const free = { billingPeriod: { unit: 'DAY', value: 7 }, price: { amountMicros: 0, formatted: '$0' } };
  const defaultOption = { id: 'first', pricingPhases: [free, recurring], fullPricePhase: recurring };
  const [plan] = await currentPlans(store({ defaultOption }), 'android');
  assert.equal(plan.option, defaultOption);
  assert.equal(plan.offers[0].duration, '7 days');
  const [changed] = await currentPlans(
    store({ defaultOption: { ...defaultOption, id: 'second' } }),
    'android',
  );
  assert.equal(matchingStorePlan(plan, changed), false);
  assert.equal(matchingStorePlan(plan, (await currentPlans(store({ defaultOption }), 'android'))[0]), true);
});

test('Stats suggests the configured block and a planned subject without overwriting subject goals', () => {
  const subjects = [
    { id: 'chem', label: 'Chemistry' },
    { id: 'music', label: 'Music' },
  ];
  const plan = buildPlan({ daily: 40, focus: 35, subjects: [subjects[1]] });
  const now = Date.UTC(2026, 4, 15);
  const history = [{ subject: 'music', ts: now - 3600000, secs: 600 }];
  for (const rows of [[], history]) {
    const [suggestion] = studySuggestions(rows, subjects, {}, now, plan);
    assert.equal(suggestion.subjectId, 'music');
    assert.equal(suggestion.minutes, 35);
  }
  assert.equal(studySuggestions(history, subjects, { chem: 1 }, now, plan)[0].subjectId, 'chem');
});

test('a ten-hour daily goal saves with a separate three-hour focus limit', () => {
  const plan = buildPlan({ daily: 600, focus: 240, days: [0, 1, 2, 3, 4, 5, 6] });
  assert.equal(plan.focus, 180);
  assert.ok(validPlan(plan));
  assert.equal(validPlan({ ...plan, daily: 605 }), false);
  assert.equal(validPlan({ ...plan, focus: 185 }), false);
  assert.deepEqual(projection(plan), [70, 303.33, 3640]);
  assert.deepEqual(projection({ ...plan, daily: 160 }).map(Math.round), [19, 81, 971]);
});
