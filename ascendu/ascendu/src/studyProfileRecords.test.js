import test from "node:test";
import assert from "node:assert/strict";
import {studyRecords} from "./studyProfileRecords.js";

test("study records keep Melbourne calendar streaks across daylight saving",()=>{
  const records=studyRecords([
    {ts:Date.parse("2026-10-03T15:30:00Z"),secs:3600},
    {ts:Date.parse("2026-10-04T14:30:00Z"),secs:7200},
    {ts:null,secs:9000},
  ]);
  assert.equal(records[0].value,"2 days");
  assert.equal(records[1].value,"120 min");
  assert.equal(records[2].value,"3h");
  assert.equal(records[3].value,"2");
});

test("study profiles show focus time for sessions under an hour",()=>{
  const records=studyRecords([{ts:Date.parse("2026-11-02T05:00:00Z"),secs:1500}]);
  assert.equal(records[2].value,"25m");
});
test('profile and Analytics agree for a session spanning Melbourne midnight',()=>{
  const start=Date.parse('2026-11-13T23:30:00+11:00'),end=Date.parse('2026-11-14T00:30:00+11:00');
  const records=studyRecords([{ts:start,endTs:end,secs:3600,subject:'math'}],end);
  assert.equal(records[0].value,'2 days');
  assert.equal(records[1].value,'30 min');
  assert.equal(records[2].value,'1h');
  assert.equal(records[3].value,'1');
});
