import {formatStudyDate,startOfStudyDay,shiftStudyDay,getStudyWeek,shiftStudyWeek} from './studyWeek.js';

export const shortTime=secs=>{
  const minutes=Math.floor(Math.max(0,Number(secs)||0)/60);
  return minutes>=60?`${Math.floor(minutes/60)}h${minutes%60?` ${minutes%60}m`:''}`:`${minutes}m`;
};
export const dateKey=value=>formatStudyDate(value,{year:'numeric',month:'2-digit',day:'2-digit'}).split('/').reverse().join('-');
export function cleanSessions(history,now=Date.now()) {
  return (Array.isArray(history)?history:[]).filter(s=>s?.ts!=null&&Number.isFinite(Number(s.ts))&&Number(s.ts)>0&&Number(s.ts)<=now&&Number.isFinite(Number(s.secs))&&Number(s.secs)>0)
    .map(s=>({...s,ts:Number(s.ts),secs:Number(s.secs)}));
}
export function subjectParts(session) {
  const parts=(Array.isArray(session.subjectSegments)?session.subjectSegments:[]).filter(p=>typeof p?.subject==='string'&&Number.isFinite(Number(p.secs))&&Number(p.secs)>0);
  const total=parts.reduce((n,p)=>n+Number(p.secs),0);
  let assigned=0,weight=0;
  return total?parts.map((part,index)=>{
    weight+=Number(part.secs);
    const secs=(index===parts.length-1?session.secs:Math.round(session.secs*weight/total))-assigned;
    assigned+=secs;return {subject:part.subject,secs};
  }):[{subject:session.subject||'unknown',secs:session.secs}];
}
// Allocate whole focused seconds across the wall-clock span with cumulative
// rounding. Legacy records without an end timestamp belong to their start.
export function focusBefore(session,time) {
  const start=Number(session.ts),end=Number(session.endTs);
  if(!(end>start))return time>start?session.secs:0;
  return Math.round(session.secs*Math.max(0,Math.min(1,(time-start)/(end-start))));
}
export function secondsInRange(session,start,end) {
  return Math.max(0,focusBefore(session,end)-focusBefore(session,start));
}

// Each subject contributes evenly spaced units in the same deterministic
// sequence. Prefix allocations are monotone and preserve both period totals
// and each subject's lifetime total, including odd seconds and many subjects.
export function subjectPrefix(parts, amount, total) {
  const counts=parts.map(part=>Math.floor(amount*part.secs/total));
  let remaining=amount-counts.reduce((sum,value)=>sum+value,0);
  while(remaining>0){
    let next=-1;
    for(let index=0;index<parts.length;index++){
      if(counts[index]>=parts[index].secs)continue;
      if(next<0||(counts[index]+1)*parts[next].secs<(counts[next]+1)*parts[index].secs)next=index;
    }
    if(next<0)break;
    counts[next]++;
    remaining--;
  }
  return counts;
}
export function subjectSecondsInRange(session,start,end) {
  const parts=subjectParts(session),before=subjectPrefix(parts,focusBefore(session,start),session.secs);
  const after=subjectPrefix(parts,focusBefore(session,end),session.secs),subjects={};
  parts.forEach((part,index)=>{
    const difference=after[index]-before[index];
    if(difference>0)subjects[part.subject]=(subjects[part.subject]||0)+difference;
  });
  return subjects;
}
export function summarize(sessions,start,end) {
  const subjects={};let secs=0,count=0;
  sessions.forEach(s=>{
    if(s.ts>=+start&&s.ts<+end)count++;
    const amount=secondsInRange(s,+start,+end);
    if(!amount)return;
    secs+=amount;
    Object.entries(subjectSecondsInRange(s,+start,+end)).forEach(([subject,seconds])=>{
      subjects[subject]=(subjects[subject]||0)+seconds;
    });
  });
  return {secs,count,subjects,average:count?secs/count:0};
}
export function monthRange(now,offset=0) {
  const [year,month]=dateKey(now).split('-').map(Number);
  const start=startOfStudyDay(Date.UTC(year,month-1+offset,1));
  const end=startOfStudyDay(Date.UTC(year,month+offset,1));
  return {start,end};
}
export function periodRange(period,now) {
  if(period==='allTime')return {start:0,end:+now+1,previousStart:null};
  if(period==='day'){const start=startOfStudyDay(now);return {start,end:shiftStudyDay(start,1),previousStart:shiftStudyDay(start,-1)};}
  if(period==='month'){const range=monthRange(now);return {...range,previousStart:monthRange(now,-1).start};}
  const week=getStudyWeek(now);return {start:week.start,end:week.endExclusive,previousStart:shiftStudyWeek(now,-1).start};
}
export function calendarDays(history,now,offset=0) {
  const sessions=cleanSessions(history,+now),range=monthRange(now,offset);
  const weekday=new Date(dateKey(range.start)+'T12:00:00Z').getUTCDay();
  const leading=(weekday+6)%7,days=[];
  for(let day=range.start;day<range.end;day=shiftStudyDay(day,1)){
    const end=shiftStudyDay(day,1),summary=summarize(sessions,day,end);
    days.push({key:dateKey(day),date:+day,day:Number(dateKey(day).slice(-2)),future:day>now,...summary});
  }
  return {...range,leading,days,max:Math.max(1,...days.map(d=>d.secs))};
}
export function studyDayTotals(history,now=Date.now()) {
  const sessions=cleanSessions(history,+now),days=new Map();
  for(const s of sessions){
    let day=startOfStudyDay(s.ts);
    const end=Math.min(+now,Number(s.endTs)>s.ts?Number(s.endTs):s.ts);
    for(let guard=0;day<=end&&guard<370;guard++,day=shiftStudyDay(day,1)){
      const amount=secondsInRange(s,+day,Math.min(+shiftStudyDay(day,1),+now+1));
      if(amount)days.set(dateKey(day),(days.get(dateKey(day))||0)+amount);
    }
  }
  return days;
}
export function currentStudyStreak(history,now=Date.now()){
  const days=studyDayTotals(history,now);
  let day=startOfStudyDay(now);
  if(!days.has(dateKey(day)))day=shiftStudyDay(day,-1);
  let count=0;
  while(days.has(dateKey(day))){count++;day=shiftStudyDay(day,-1);}
  return count;
}
export function personalBests(history,now=Date.now()) {
  const sessions=cleanSessions(history,+now);
  const days=studyDayTotals(sessions,now);
  const keys=[...days.keys()].sort();let longest=0,run=0;
  keys.forEach((key,index)=>{run=index&&Date.parse(key)-Date.parse(keys[index-1])===86400000?run+1:1;longest=Math.max(longest,run);});
  const best=[...days].sort((a,b)=>b[1]-a[1])[0];
  return {longestStreak:longest,bestDay:best?.[1]||0,bestDayKey:best?.[0],longestSession:Math.max(0,...sessions.map(s=>s.secs)),activeDays:days.size,count:sessions.length,total:sessions.reduce((n,s)=>n+s.secs,0)};
}
export function studySuggestions(history,subjects,targets={},now=Date.now(),plan=null) {
  const sessions=cleanSessions(history,now),week=getStudyWeek(now);
  const summary=summarize(sessions,week.start,Math.min(+week.endExclusive,now+1));
  const minutes=plan?.focus||20;
  if(plan&&!sessions.length){
    const first=subjects.find(s=>plan.subjectIds.includes(s.id))||subjects[0];
    return [{title:plan.motivation||'Your first session',body:`Start with ${minutes} minutes of ${first?.label||'study'} toward your ${plan.daily}-minute goal.`,subjectId:first?.id,minutes}];
  }
  if(!sessions.length)return [{title:'Start with a small win',body:'Choose one subject and try a 15-minute focus session.',subjectId:subjects[0]?.id,minutes:15}];
  const ranked=subjects.map(s=>({...s,done:summary.subjects[s.id]||0,goal:Math.max(0,Number(targets[s.id])||0)*3600}));
  const gap=ranked.filter(s=>s.goal>s.done).sort((a,b)=>(b.goal-b.done)-(a.goal-a.done))[0];
  const planned=ranked.filter(s=>plan?.subjectIds.includes(s.id));
  const least=(planned.length?planned:[...ranked]).sort((a,b)=>a.done-b.done)[0];
  const chosen=gap||least;const out=[];
  if(chosen)out.push({title:gap?`A little closer in ${chosen.label}`:`Make room for ${chosen.label}`,body:gap?`${shortTime(gap.goal-gap.done)} remains on your weekly subject goal. Try one ${minutes}-minute block.`:`You've logged ${shortTime(chosen.done)} in this subject this week. Try a ${minutes}-minute review if it fits your priorities.`,subjectId:chosen.id,minutes});
  const today=summarize(sessions,startOfStudyDay(now),now+1);
  out.push(today.secs?{title:'Turn today’s work into recall',body:'Try a 10-minute recap: close your notes and write three things you remember.',subjectId:chosen?.id,minutes:10}:{title:'Keep the next step manageable',body:'A 15-minute session is a useful start. Pick one task you can finish today.',subjectId:chosen?.id,minutes:15});
  return out;
}
