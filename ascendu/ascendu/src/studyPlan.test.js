import test from "node:test";
import assert from "node:assert/strict";
import {getStudyPlan,getWeeklyMinutes} from "./studyPlan.js";
import {STANDARD_MAX_SESSION_SECONDS} from "./sessionDuration.js";

test("weekly time produces specific sessions based on the student's goal",()=>{
  assert.deepEqual(getStudyPlan({weeklyMinutes:90,obstacle:"Studying consistently"}),{
    weeklyMinutes:90,sessions:3,firstMinutes:30,sessionMinutes:[30,30,30],
  });
  assert.deepEqual(getStudyPlan({weeklyMinutes:90,obstacle:"Staying focused"}).sessionMinutes,[23,23,22,22]);
  assert.deepEqual(getStudyPlan({weeklyMinutes:15}).sessionMinutes,[15]);
});

test("long weekly goals still add up to the selected time and fit Focus session limits",()=>{
  for(let weeklyMinutes=15;weeklyMinutes<=2400;weeklyMinutes+=15){
    const plan=getStudyPlan({weeklyMinutes});
    assert.equal(plan.sessionMinutes.reduce((sum,minutes)=>sum+minutes,0),weeklyMinutes);
    assert.equal(plan.sessionMinutes[0],plan.firstMinutes);
    assert.ok(plan.sessionMinutes.every(minutes=>minutes>0&&minutes*60<=STANDARD_MAX_SESSION_SECONDS));
  }
});

test("legacy saved study ranges are usable when replaying setup",()=>{
  assert.equal(getWeeklyMinutes({studyHours:"15–25 hours"}),900);
  assert.equal(getWeeklyMinutes({weeklyMinutes:45,studyHours:"15–25 hours"}),45);
});
