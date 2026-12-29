export const subjectKey = label => label.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

// Keep the first saved subject as the default choice. A session already
// using an older alias can still display that subject as its selected row.
export function uniqueStudySubjects(subjects, selectedId) {
  const byName = new Map();
  for (const subject of subjects) {
    const key = subjectKey(subject.label);
    if (!byName.has(key) || subject.id === selectedId) byName.set(key, subject);
  }
  return [...byName.values()];
}

export function resolveSetupSubjects(saved, chosen) {
  const subjects = [...saved];
  const byId = new Map(saved.map(subject => [subject.id, subject]));
  const byName = new Map(uniqueStudySubjects(saved).map(subject => [subjectKey(subject.label), subject]));
  const selected = new Set();
  for (const subject of chosen) {
    const key = subjectKey(subject.label);
    let existing = byName.get(key) ?? byId.get(subject.id);
    if (!existing) {
      existing = subject;
      subjects.push(subject);
      byId.set(subject.id, subject);
      byName.set(key, subject);
    }
    selected.add(existing.id);
  }
  return { subjects, subjectIds: [...selected] };
}
