import {useEffect,useMemo,useState} from 'react';
import {doc,onSnapshot} from 'firebase/firestore';
import {db} from './firebase.js';
import {formatStudyDate,getStudyWeek} from './studyWeek.js';
import {calendarDays,cleanSessions,dateKey,personalBests,periodRange,shortTime,studySuggestions,summarize} from './statsModel.js';
import WeeklyChallenges from './WeeklyChallenges.jsx';
import StudyBarChart from './StudyBarChart.jsx';
import './statsDashboard.css';
import './statsNavigation.css';

export default function StatsPage({user,initialHistory,...props}) {
  const [history,setHistory]=useState(initialHistory),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  useEffect(()=>{
    setError('');
    return onSnapshot(doc(db,'history',user),snap=>{setHistory(snap.data()?.sessions||[]);setError('');},()=>setError('Your latest study history could not be loaded. Retry to refresh these totals.'));
  },[user,retry]);
  if(history==null) return <div className="sg-stats-dashboard">
    <header className="sg-stats-page-heading"><h1>Your progress</h1></header>
    <section className="sg-stats-card sg-stats-hero lm-stats-pending">
      {error ? <div role="alert">{error}<br/><button type="button" onClick={()=>setRetry(n=>n+1)}>Retry</button></div>
        : <><p role="status">Loading your progress…</p><div className="lm-stats-skeleton" aria-hidden="true"><i/><i/><i/></div></>}
    </section>
  </div>;
  return <>
    {error&&<div role="alert" className="sg-stats-error">{error} <button type="button" onClick={()=>setRetry(n=>n+1)}>Retry</button></div>}
    <StatsDashboard {...props} user={user} history={history}/>
  </>;
}

export function StatsDashboard({user,plan,history=[],subjects=[],targets={},milestones=[],friends=[],onPlan,children,challengeService,now=Date.now()}) {
  const [view,setView]=useState('overview'),[period,setPeriod]=useState('week');
  const [monthOffset,setMonthOffset]=useState(0),[selected,setSelected]=useState(null);
  const sessions=useMemo(()=>cleanSessions(history,now),[history,now]);
  const range=periodRange(period,now),summary=summarize(sessions,range.start,now+1);
  const previous=range.previousStart===null?null:summarize(sessions,range.previousStart,
    Math.min(+range.start,+range.previousStart+(now-+range.start)));
  const change=previous?.secs?Math.round((summary.secs/previous.secs-1)*100):null;
  const records=useMemo(()=>personalBests(sessions,now),[sessions,now]);
  const week=getStudyWeek(now),weekSummary=summarize(sessions,week.start,now+1);
  const calendar=useMemo(()=>calendarDays(sessions,now,monthOffset),[sessions,now,monthOffset]);
  const day=calendar.days.find(d=>d.key===selected)||calendar.days.find(d=>d.key===dateKey(now))||calendar.days.filter(d=>!d.future).at(-1);
  const next=milestones.find(stage=>records.total<stage.max*3600);
  const completed=milestones.filter(stage=>Number.isFinite(stage.max)&&records.total>=stage.max*3600);
  const progress=next?Math.max(0,Math.min(100,(records.total/3600-next.min)/(next.max-next.min)*100)):100;
  const suggestions=studySuggestions(sessions,subjects,targets,now,plan);
  const subjectName=id=>subjects.find(s=>s.id===id)?.label||'Archived subject';
  return <div className="sg-stats-dashboard">
    <header className="sg-stats-page-heading"><h1>Your progress</h1></header>
    <div className="sg-stats-segments sg-stats-tabs lm-segmented" role="group" aria-label="Stats section">
      <button aria-pressed={view==='overview'} onClick={()=>setView('overview')}>My progress</button><button aria-pressed={view==='together'} onClick={()=>setView('together')}>Together</button>
    </div>
    {view==='together'?<WeeklyChallenges user={user} friends={friends} weekKey={week.key} myWeekSecs={weekSummary.secs} service={challengeService}/>:<>
      <section className="sg-stats-card sg-stats-hero">
        <div className="sg-stats-segments lm-segmented lm-stats-periods" role="group" aria-label="Study period">{[["day","Today"],["week","This week"],["month","This month"],["allTime","All time"]].map(([p,label])=><button type="button" key={p} aria-pressed={period===p} onClick={()=>setPeriod(p)}>{label}</button>)}</div>
        <div className="sg-stats-total">{shortTime(summary.secs)}</div><div className="sg-stats-caption">Focused time · {period==='allTime'?'All saved sessions':period==='week'?'Monday 4 am reset':period==='day'?'Melbourne calendar day':'Melbourne calendar month'}</div>
        {change!==null?<p>{Math.abs(change)}% {change>=0?"more":"less"} focus than the same elapsed time last {period}.</p>:!sessions.length&&<p>Your saved sessions will appear here.</p>}
        <div className="sg-stats-mini-grid"><div><strong>{summary.count}</strong><span>Sessions</span></div><div><strong>{shortTime(summary.average)}</strong><span>Average session</span></div><div><strong>{shortTime(records.total)}</strong><span>Recorded total</span></div></div>
        {history.length>=2000&&<p className="sg-stats-caption">Totals and milestones reflect your latest 2,000 saved sessions.</p>}
      </section>
      <details className="sg-stats-card sg-stats-foldout">
        <summary><span><strong>Milestones</strong>
          <small>{next?`${shortTime(Math.ceil((next.max*3600-records.total)/60)*60)} to your ${next.max}-hour milestone`:'Every milestone completed'}</small>
        </span></summary>
        <div className="sg-stats-foldout-body">
          {next&&<>
            <p>{next.name} · {Math.round(progress)}% through this stage.</p>
            <progress value={progress} max="100" aria-label="Progress through your current milestone stage"/>
          </>}
          <h3>{completed.length} {completed.length===1?'milestone':'milestones'} completed</h3>
          <div className="sg-stats-milestones">
            {completed.length?completed.map(stage=><div key={stage.max}><strong>✓ {stage.max} hours · {stage.name}</strong></div>):<p>No completed milestones yet.</p>}
          </div>
        </div>
      </details>
      <details className="sg-stats-card sg-stats-foldout">
        <summary><span><strong>Suggested study sessions</strong>
          <small>{suggestions.length} {suggestions.length===1?'session':'sessions'}</small>
        </span></summary>
        <div className="sg-stats-foldout-body">
          {suggestions.map(suggestion=><article className="sg-stats-suggestion" key={suggestion.title}><h3>{suggestion.title}</h3><p>{suggestion.body}</p>
            {onPlan&&suggestion.subjectId&&<button type="button" onClick={()=>onPlan(suggestion)}>Set up {suggestion.minutes} min</button>}
          </article>)}
        </div>
      </details>
      <StudyBarChart history={sessions} subjects={subjects} now={now}/>
      <section className="sg-stats-card"><h2>Your focus calendar</h2>
        <div className="sg-stats-calendar-nav"><button aria-label="Previous month" onClick={()=>{setMonthOffset(n=>n-1);setSelected(null);}}>‹</button><strong>{formatStudyDate(calendar.start,{month:'long',year:'numeric'})}</strong><button aria-label="Next month" disabled={monthOffset===0} onClick={()=>{setMonthOffset(n=>n+1);setSelected(null);}}>›</button></div>
        <div className="sg-stats-calendar"><div className="sg-stats-weekdays" aria-hidden="true">{['M','T','W','T','F','S','S'].map((label,index)=><span key={index}>{label}</span>)}</div>
          <div className="sg-stats-days">{Array.from({length:calendar.leading},(_,i)=><span key={`blank${i}`}/>)}{calendar.days.map(cell=><button key={cell.key} disabled={cell.future} data-level={cell.secs?Math.min(4,Math.ceil(cell.secs/calendar.max*4)):0} aria-pressed={day?.key===cell.key} aria-label={`${formatStudyDate(cell.date,{day:'numeric',month:'long'})}: ${shortTime(cell.secs)}${cell.future?', future date':''}`} onClick={()=>setSelected(cell.key)}>{cell.day}</button>)}</div>
        </div>
        <div className="sg-stats-legend"><span>Less focus</span>{[0,1,2,3,4].map(level=><i key={level} data-level={level}/>)}<span>More</span></div>
        {day&&<div className="sg-stats-day-detail" aria-live="polite"><div className="sg-stats-heading"><strong>{formatStudyDate(day.date,{weekday:'short',day:'numeric',month:'short'})}</strong><strong>{shortTime(day.secs)}</strong></div><p>{day.secs?(day.count?`${day.count} session${day.count===1?'':'s'} started`:'Focus carried over from an earlier session.'):'No recorded focus time.'}</p>{Object.entries(day.subjects).map(([id,secs])=><div className="sg-stats-split" key={id}><span>{subjectName(id)}</span><span>{shortTime(secs)}</span></div>)}</div>}
      </section>
      <section className="sg-stats-card"><h2>Personal bests</h2><div className="sg-stats-records"><div><span>Best focus day</span><strong>{shortTime(records.bestDay)}</strong><small>{records.bestDayKey?formatStudyDate(Date.parse(records.bestDayKey+'T00:00:00Z'),{day:'numeric',month:'short'}):'Your first is ahead'}</small></div><div><span>Longest session</span><strong>{shortTime(records.longestSession)}</strong></div><div><span>Longest streak</span><strong>{records.longestStreak} {records.longestStreak===1?"day":"days"}</strong></div><div><span>Study days</span><strong>{records.activeDays}</strong></div></div></section>

    </>}
  </div>;
}
