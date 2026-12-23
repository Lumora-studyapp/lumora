import {useEffect,useState} from "react";
import "./studyOnboarding.css";

export const studyObstacles = ["Getting started", "Staying focused", "Studying consistently", "Finding more study time"];
const preferredMinutes = [15,25,30,45];
export const getWeeklyMinutes = answers => {
  const saved = answers.weeklyMinutes;
  if (Number.isInteger(saved) && saved >= 15 && saved <= 2400) return saved;
  const legacyHours = Number.parseInt(answers.studyHours, 10);
  return Number.isFinite(legacyHours) && legacyHours > 0 ? Math.min(2400, legacyHours * 60) : 90;
};
export function getStudyPlan(answers) {
  const weeklyMinutes = getWeeklyMinutes(answers);
  const suggested = preferredMinutes[studyObstacles.indexOf(answers.obstacle)] || 30;
  const sessions = Math.min(7, Math.ceil(weeklyMinutes / suggested));
  return { weeklyMinutes, sessions, firstMinutes:Math.ceil(weeklyMinutes / sessions) };
}

function Page({title,onBack,action,onNext,children}) {
  return <main className="lm-study-setup" aria-labelledby="lm-study-setup-title">
    <h1 id="lm-study-setup-title">{title}</h1>
    {children}
    <footer><button type="button" className="lm-study-setup-back" onClick={onBack}>Back</button>
      <button type="button" className="lm-study-setup-next" onClick={onNext}>{action}</button></footer>
  </main>;
}

function StudyNumber({value}) {
  const [settled,setSettled]=useState(value);
  useEffect(()=>{
    const id=setTimeout(()=>setSettled(value),120);
    return ()=>clearTimeout(id);
  },[value]);
  return <span className="lm-study-number" aria-label={String(value)}>
    {String(settled).split("").reverse().map((digit,index)=><span key={index} aria-hidden="true">
      <span key={digit} className="lm-study-digit">{digit}</span>
    </span>).reverse()}
  </span>;
}

function Weeks({sessions}) {
  return <ol className="lm-study-weeks" aria-label={`Four weeks, ${sessions} suggested sessions per week`}>
    {[1,2,3,4].map(week=><li key={week}><span>Week {week}</span>
      <span className="lm-study-week-marks" aria-hidden="true">
        {Array.from({length:7},(_,i)=><i key={i} data-filled={i<sessions}/>)}
      </span>
    </li>)}
  </ol>;
}

export function StudyObstacle({initialValue,onBack,onNext}) {
  const [choice,setChoice]=useState(studyObstacles.includes(initialValue)?initialValue:studyObstacles[2]);
  return <Page title="What gets in the way of studying?" onBack={onBack} action="Continue" onNext={()=>onNext(choice)}>
    <div role="radiogroup" aria-label="Study obstacle" className="lm-study-choices">
      {studyObstacles.map(item=><label key={item}>
        <input type="radio" name="study-obstacle" checked={choice===item} onChange={()=>setChoice(item)}/>{item}
      </label>)}
    </div>
  </Page>;
}

export function StudyTime({answers,onBack,onNext}) {
  const [minutes,setMinutes]=useState(()=>getWeeklyMinutes(answers));
  const plan=getStudyPlan({...answers,weeklyMinutes:minutes});
  const maximum=getWeeklyMinutes(answers)>240?2400:240;
  return <Page title="How much time can you make for study?" onBack={onBack} action="Continue" onNext={()=>onNext(minutes)}>
    <label className="lm-study-time">
      <StudyNumber value={minutes}/> min per week
      <input type="range" aria-label="Weekly study time" aria-valuetext={`${minutes} minutes per week`}
        min="15" max={maximum} step="15" value={minutes} onChange={e=>setMinutes(Number(e.target.value))}/>
    </label>
    <div className="lm-study-scale" aria-hidden="true"><span>15 min</span><span>{maximum/60} hours</span></div>
    <p>{plan.sessions} {plan.sessions===1?"session":"sessions"} a week · start with {plan.firstMinutes} min</p>
    <Weeks sessions={plan.sessions}/>
  </Page>;
}

export function StudyPlan({answers,onBack,onTime,onNext,isReplay}) {
  const plan=getStudyPlan(answers);
  const total=plan.weeklyMinutes*4;
  const hours=total/60;
  const useHours=Number.isInteger(hours);
  return <Page title="Your first four weeks" onBack={onBack} action={isReplay?"Finish preview":"Use this plan"} onNext={()=>onNext(plan)}>
    <p className="lm-study-total"><StudyNumber value={useHours?hours:total}/> {useHours?"hours":"minutes"} of study</p>
    <p>At {plan.weeklyMinutes} minutes a week.</p>
    <Weeks sessions={plan.sessions}/>
    <div className="lm-study-first"><strong>First session · {plan.firstMinutes} min</strong>
      <button type="button" onClick={onTime}>Edit study time</button>
    </div>
  </Page>;
}
