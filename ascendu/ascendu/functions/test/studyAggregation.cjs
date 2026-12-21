const test=require('node:test');
const assert=require('node:assert/strict');
const {getStudyWeek}=require('../studyWeek');
const {summarize}=require('../studyAggregation');
test('callable contribution totals preserve versioned legacy deltas while new rows agree with progress',()=>{
  const {contributions,applyDelta}=require('../launchSessions.js');
  const entry={sessionId:'session-test',subject:'a',ts:Date.parse('2026-11-09T03:50:00+11:00'),endTs:Date.parse('2026-11-09T04:10:00+11:00'),secs:3,
    subjectSegments:[{subject:'a',secs:1},{subject:'b',secs:1},{subject:'c',secs:1}]};
  const currentWeek=getStudyWeek(entry.endTs).key,priorWeek=getStudyWeek(entry.ts).key;
  const oldRows=contributions(entry),newRows=contributions({...entry,aggregationVersion:2});
  const boundary=+getStudyWeek(entry.endTs).start;
  for(const [key,start,end] of [[priorWeek,entry.ts,boundary],[currentWeek,boundary,entry.endTs]]){
    const summary=summarize([entry],start,end),row=newRows.get(key);
    assert.deepEqual(row,{totalSecs:summary.secs,sessions:summary.count,subjects:summary.subjects});
    assert.deepEqual(applyDelta(oldRows.get(key),oldRows.get(key),row),row);
  }
});
