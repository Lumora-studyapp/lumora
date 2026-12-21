import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { getStudyWeek } from "./studyWeek.js";
import {
  sessionContributionRows, historyContributionRows, addSessionContributionDelta, sessionWithAdjustedDuration,
} from "./studyLeaderboard.js";

const require=createRequire(import.meta.url);
const { contributions, applyDelta, reducedSession }=require("../functions/studyAggregation.js");
const boundary=Date.parse("2026-11-09T04:00:00+11:00");
const entry={
  sessionId:"session-test",subject:"math",secs:1201,
  ts:boundary-600000,startTs:boundary-600000,endTs:boundary+601000,
  subjectSegments:[{subject:"math",secs:601},{subject:"reading",secs:600}],
};
const priorWeek=getStudyWeek(entry.ts).key;
const currentWeek=getStudyWeek(entry.endTs).key;

test("admin resync computes the same cross-week rows as the versioned server writer",()=>{
  for(const record of [entry,{...entry,aggregationVersion:2}]){
    assert.deepEqual(sessionContributionRows(record),contributions(record));
    const rows=historyContributionRows([record]);
    assert.equal(rows.get(priorWeek).totalSecs+rows.get(currentWeek).totalSecs,record.secs);
    assert.equal(rows.get(priorWeek).sessions,1);
    assert.equal(rows.get(currentWeek).sessions,0);
    assert.equal(rows.get("all").sessions,1);
  }
});

test("admin reductions and removals preserve versioned cross-week board deltas",()=>{
  for(const original of [entry,{...entry,aggregationVersion:2}]){
    const edited=sessionWithAdjustedDuration(original,833,boundary);
    const expectedEdit=reducedSession(original,833,boundary);
    assert.deepEqual(edited,expectedEdit);
    for(const next of [edited,null]){
      const deltas=addSessionContributionDelta(new Map(),original,next);
      const before=sessionContributionRows(original);
      const after=sessionContributionRows(next);
      for(const [key,delta] of deltas){
        const expected=applyDelta(before.get(key),before.get(key),after.get(key));
        const corrected=applyDelta(before.get(key),null,delta);
        assert.deepEqual(corrected,expected);
      }
    }
  }
});

test("admin manual history without end times stays entirely in the chosen study week",()=>{
  const manual={subject:"math",secs:7200,ts:boundary-60000,admin:true};
  for(const row of [manual,{...manual,aggregationVersion:2}]){
    const contributions=sessionContributionRows(row);
    assert.deepEqual(contributions.get(priorWeek),{totalSecs:7200,sessions:1,subjects:{math:7200}});
    assert.equal(contributions.has(currentWeek),false);
  }
});
