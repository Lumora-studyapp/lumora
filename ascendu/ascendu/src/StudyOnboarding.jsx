import {useState} from "react";
import SwipeRuler from "./SwipeRuler.jsx";
import {getStudyPlan,getWeeklyMinutes,studyObstacles} from "./studyPlan.js";
import "./studyOnboarding.css";

const obstacleTips = [
  "Begin with a short session you can finish.",
  "Set aside time for one subject at a time.",
  "Give each session a regular place in your week.",
  "Make fewer, longer blocks when your schedule allows.",
];
const countSessions = count => `${count} ${count===1?"session":"sessions"}`;
const clockTime = minutes => {
  const hours = Math.floor(minutes/60);
  const remainder = minutes%60;
  if (!hours) return `${remainder} min`;
  return remainder ? `${hours} hr ${remainder} min` : `${hours} hr`;
};

function Page({title,onBack,action,onNext,children}) {
  return <main className="lm-study-setup" aria-labelledby="lm-study-setup-title">
    <header className="lm-study-header">
      <button type="button" className="lm-study-setup-back" onClick={onBack}>Back</button>
      <h1 id="lm-study-setup-title">{title}</h1>
    </header>
    {children}
    <footer><button type="button" className="lm-study-setup-next" onClick={onNext}>{action}</button></footer>
  </main>;
}

function StudyNumber({value}) {
  return <span className="lm-study-number">
    {String(value).split("").reverse().map((digit,index)=><span key={index}>
      <span key={digit} className="lm-study-digit">{digit}</span>
    </span>).reverse()}
  </span>;
}

function WeekPreview({plan}) {
  return <section className="lm-study-week" aria-label="Suggested week">
    <div className="lm-study-week-heading">
      <h2>A week of study</h2>
      <span>{countSessions(plan.sessions)}</span>
    </div>
    <ol className="lm-study-sessions">
      {plan.sessionMinutes.map((minutes,index)=><li key={index}>
        <span>{index===0 ? "First session" : `Session ${index+1}`}</span>
        <strong>{clockTime(minutes)}</strong>
      </li>)}
    </ol>
  </section>;
}

export function StudyObstacle({initialValue,onBack,onNext}) {
  const [choice,setChoice]=useState(studyObstacles.includes(initialValue)?initialValue:studyObstacles[2]);
  return <Page title="What gets in the way of studying?" onBack={onBack} action="Continue" onNext={()=>onNext(choice)}>
    <div role="radiogroup" aria-label="Study obstacle" className="lm-study-choices">
      {studyObstacles.map(item=><label key={item}>
        <input type="radio" name="study-obstacle" checked={choice===item} onChange={()=>setChoice(item)}/>{item}
      </label>)}
    </div>
    <p className="lm-study-obstacle-tip" role="status">{obstacleTips[studyObstacles.indexOf(choice)]}</p>
  </Page>;
}

export function StudyTime({answers,onBack,onNext}) {
  const [minutes,setMinutes]=useState(()=>getWeeklyMinutes(answers));
  const plan=getStudyPlan({...answers,weeklyMinutes:minutes});
  const maximum=getWeeklyMinutes(answers)>240?2400:240;
  return <Page title="How much time can you make for study?" onBack={onBack} action="Continue" onNext={()=>onNext(minutes)}>
    <div className="lm-study-time">
      <div className="lm-study-readout" aria-hidden="true"><StudyNumber value={minutes}/><span>min per week</span></div>
      <SwipeRuler className="lm-study-ruler" min={15} max={maximum} step={15}
        value={minutes} label="Weekly study time" valueText={`${clockTime(minutes)} per week`} onChange={setMinutes}
        labelTick={tick=>tick===15||tick%60===0 ? clockTime(tick) : null}/>
      <p className="lm-study-ruler-hint">Swipe or tap to adjust.</p>
    </div>
    <WeekPreview plan={plan}/>
  </Page>;
}

export function StudyPlan({answers,onBack,onTime,onNext,isReplay}) {
  const plan=getStudyPlan(answers);
  const fourWeekMinutes=plan.weeklyMinutes*4;
  const hours=fourWeekMinutes/60;
  const inHours=Number.isInteger(hours);
  const unit=inHours ? (hours===1?"hour":"hours") : "minutes";
  return <Page title="Your first four weeks" onBack={onBack} action={isReplay?"Finish preview":"Use this plan"} onNext={()=>onNext(plan)}>
    <div className="lm-study-plan-hero">
      <picture aria-hidden="true">
        <source media="(min-width: 530px)" srcSet="/backgrounds/study-corner.webp"/>
        <img src="/backgrounds/study-corner-mobile.webp" alt=""/>
      </picture>
      <div className="lm-study-plan-projection">
        <p className="lm-study-total"><StudyNumber value={inHours?hours:fourWeekMinutes}/> <strong>{unit} of study</strong></p>
        <p className="lm-study-basis">At {clockTime(plan.weeklyMinutes)} a week.</p>
      </div>
    </div>
    <WeekPreview plan={plan}/>
    <div className="lm-study-edit"><button type="button" onClick={onTime}>Edit study time</button></div>
  </Page>;
}
