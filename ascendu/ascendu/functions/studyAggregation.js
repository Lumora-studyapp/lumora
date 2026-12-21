// CommonJS equivalent of src/statsModel.js for the callable server.
const {formatStudyDate,startOfStudyDay,shiftStudyDay,getStudyWeek,splitStudySessionByWeek}=require("./studyWeek");
const dateKey=value=>formatStudyDate(value,{year:'numeric',month:'2-digit',day:'2-digit'}).split('/').reverse().join('-');
function cleanSessions(history,now=Date.now()) {
  return (Array.isArray(history)?history:[]).filter(s=>s?.ts!=null&&Number.isFinite(Number(s.ts))&&Number(s.ts)>0&&Number(s.ts)<=now&&Number.isFinite(Number(s.secs))&&Number(s.secs)>0)
    .map(s=>({...s,ts:Number(s.ts),secs:Number(s.secs)}));
}
function subjectParts(session) {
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
function focusBefore(session,time) {
  const start=Number(session.ts),end=Number(session.endTs);
  if(!(end>start))return time>start?session.secs:0;
  return Math.round(session.secs*Math.max(0,Math.min(1,(time-start)/(end-start))));
}
function secondsInRange(session,start,end) {
  return Math.max(0,focusBefore(session,end)-focusBefore(session,start));
}

// Each subject contributes evenly spaced units in the same deterministic
// sequence. Prefix allocations are monotone and preserve both period totals
// and each subject's lifetime total, including odd seconds and many subjects.
function subjectPrefix(parts, amount, total) {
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
function subjectSecondsInRange(session,start,end) {
  const parts=subjectParts(session),before=subjectPrefix(parts,focusBefore(session,start),session.secs);
  const after=subjectPrefix(parts,focusBefore(session,end),session.secs),subjects={};
  parts.forEach((part,index)=>{
    const difference=after[index]-before[index];
    if(difference>0)subjects[part.subject]=(subjects[part.subject]||0)+difference;
  });
  return subjects;
}
function summarize(sessions,start,end) {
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
function studyDayTotals(history,now=Date.now()) {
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
function currentStudyStreak(history,now=Date.now()){
  const days=studyDayTotals(history,now);
  let day=startOfStudyDay(now);
  if(!days.has(dateKey(day)))day=shiftStudyDay(day,-1);
  let count=0;
  while(days.has(dateKey(day))){count++;day=shiftStudyDay(day,-1);}
  return count;
}
function personalBests(history,now=Date.now()) {
  const sessions=cleanSessions(history,+now);
  const days=studyDayTotals(sessions,now);
  const keys=[...days.keys()].sort();let longest=0,run=0;
  keys.forEach((key,index)=>{run=index&&Date.parse(key)-Date.parse(keys[index-1])===86400000?run+1:1;longest=Math.max(longest,run);});
  const best=[...days].sort((a,b)=>b[1]-a[1])[0];
  return {longestStreak:longest,bestDay:best?.[1]||0,bestDayKey:best?.[0],longestSession:Math.max(0,...sessions.map(s=>s.secs)),activeDays:days.size,count:sessions.length,total:sessions.reduce((n,s)=>n+s.secs,0)};
}

const allowedSubject = value => typeof value === "string" && /^[\w-]{1,80}$/.test(value) && !Object.hasOwn(Object.prototype, value);

function contributions(entry) {
  if(entry.aggregationVersion===2){
    const start=Number(entry.startTs||entry.ts),end=Number(entry.endTs)>start?Number(entry.endTs):start+1;
    const split=new Map();
    let cursor=start;
    while(cursor<end){
      const week=getStudyWeek(cursor),boundary=Math.min(end,+week.endExclusive);
      const summary=summarize([entry],cursor,boundary);
      if(summary.secs||summary.count)split.set(week.key,{totalSecs:summary.secs,sessions:summary.count,subjects:summary.subjects});
      cursor=boundary;
    }
    const all=summarize([entry],start,end);
    split.set("all",{totalSecs:all.secs,sessions:1,subjects:all.subjects});
    return split;
  }
  // Keep the prior algorithm for existing entries so edit/delete deltas remove
  // the actual contribution previously recorded in the leaderboard rows.
  const weeks = splitStudySessionByWeek(entry.startTs || entry.ts, entry.endTs || entry.ts + entry.secs * 1000, entry.secs);
  const subjects = entry.subjectSegments?.length ? entry.subjectSegments : [{ subject: entry.subject, secs: entry.secs }];
  const all = { totalSecs: entry.secs, sessions: 1, subjects: {} };
  for (const part of subjects) {
    if (allowedSubject(part.subject)) all.subjects[part.subject] = (all.subjects[part.subject] || 0) + part.secs;
  }
  const split = new Map(weeks.map((week, index) => {
    const row = { totalSecs: week.secs, sessions: week.sessions, subjects: {} };
    for (const [subject, secs] of Object.entries(all.subjects)) {
      const before = weeks.slice(0, index).reduce((sum, part) => sum + part.secs, 0);
      row.subjects[subject] = Math.round(secs * (before + week.secs) / entry.secs) - Math.round(secs * before / entry.secs);
    }
    return [week.weekKey, row];
  }));
  split.set("all", all);
  return split;
}

function applyDelta(current, previous, next) {
  const subjects = { ...current?.subjects };
  for (const subject of new Set([...Object.keys(previous?.subjects || {}), ...Object.keys(next?.subjects || {})])) {
    const total = (Number(subjects[subject]) || 0) - (previous?.subjects[subject] || 0) + (next?.subjects[subject] || 0);
    if (total > 0) subjects[subject] = total;
    else delete subjects[subject];
  }
  return {
    totalSecs: Math.max(0, (Number(current?.totalSecs) || 0) - (previous?.totalSecs || 0) + (next?.totalSecs || 0)),
    sessions: Math.max(0, (Number(current?.sessions) || 0) - (previous?.sessions || 0) + (next?.sessions || 0)),
    subjects,
  };
}

function reducedSession(previous, secs, now) {
  if (secs === 0) return null;
  const next = { ...previous, secs, originalSecs: previous.originalSecs ?? previous.secs, edited: true, editedAt: now };
  if (previous.subjectSegments?.length) {
    let before = 0;
    next.subjectSegments = previous.subjectSegments.map(part => {
      const start = Math.round(before * secs / previous.secs);
      before += part.secs;
      return { subject: part.subject, secs: Math.round(before * secs / previous.secs) - start };
    }).filter(part => part.secs > 0);
  }
  return next;
}

module.exports={allowedSubject,contributions,applyDelta,reducedSession,cleanSessions,subjectParts,subjectPrefix,focusBefore,secondsInRange,subjectSecondsInRange,summarize,studyDayTotals,currentStudyStreak,personalBests};
