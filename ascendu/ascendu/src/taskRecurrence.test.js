import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeTaskRecurrence } from './taskRecurrence.js';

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
