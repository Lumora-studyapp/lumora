import {personalBests,shortTime} from "./statsModel.js";

export function studyRecords(history,now=Date.now()){
  const records=personalBests(history,now);
  return [
    {label:"Longest streak",value:records.longestStreak+(records.longestStreak===1?" day":" days"),icon:"🔥"},
    {label:"Best focus day",value:Math.round(records.bestDay/60)+" min",icon:"🌟"},
    {label:"Total focus time",value:shortTime(records.total),icon:"⏳"},
    {label:"Sessions",value:String(records.count),icon:"📚"},
  ];
}
