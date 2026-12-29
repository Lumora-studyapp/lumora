import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSetupSubjects, uniqueStudySubjects } from './studySubjects.js';

const saved = [
  { id: 'original', label: 'Barbor time', color: 'blue' },
  { id: 'duplicate', label: ' Barbor  time ', color: 'green' },
  { id: 'math', label: 'Mathematics', color: 'orange' },
];

test('onboarding replay reuses matching subjects, preserves history IDs, and adds new subjects once', () => {
  const chosen = [
    { id: 'new-barbor', label: 'BARBOR TIME' },
    { id: 'duplicate', label: 'Barbor time' },
    { id: 'english', label: 'English' },
    { id: 'new-english', label: 'Ｅｎｇｌｉｓｈ' },
  ];
  const result = resolveSetupSubjects(saved, chosen);
  assert.deepEqual(result.subjects, [...saved, chosen[2]]);
  assert.deepEqual(result.subjectIds, ['original', 'english']);
  assert.deepEqual(resolveSetupSubjects(result.subjects, chosen), result);
});

test('subject pickers show each name once and preserve the active session subject', () => {
  assert.deepEqual(uniqueStudySubjects(saved), [saved[0], saved[2]]);
  assert.deepEqual(uniqueStudySubjects(saved, 'duplicate'), [saved[1], saved[2]]);
});
