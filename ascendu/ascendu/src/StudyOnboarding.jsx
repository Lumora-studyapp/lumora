import {useEffect,useState} from "react";
import SwipeRuler from "./SwipeRuler.jsx";
import {createSoundEffects} from "./soundEffects.js";
import {getStudyPlan,getWeeklyMinutes,studyObstacles} from "./studyPlan.js";
import "./studyOnboarding.css";

const obstacleTips = [
  "Begin with a short session you can finish.",
  "Set aside time for one subject at a time.",
  "Give each session a regular place in your week.",
  "Make fewer, longer blocks when your schedule allows.",
];
const clockTime = minutes => {
  const hours = Math.floor(minutes/60);
  const remainder = minutes%60;
  if (!hours) return `${remainder} min`;
  return remainder ? `${hours} hr ${remainder} min` : `${hours} hr`;
};

function useRulerSound(preferences) {
  const [sound]=useState(createSoundEffects);
  useEffect(()=>()=>sound.close(),[sound]);
  useEffect(()=>sound.configure(preferences),[sound,preferences]);
  return sound;
}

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
    {String(value).split("").reverse().map((digit,index)=><span key={index} data-digit={digit!=="."}>
      <span key={digit} className="lm-study-digit" style={{"--lm-digit-delay":`${index*25}ms`}}>{digit}</span>
    </span>).reverse()}
  </span>;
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

export function StudyTime({answers,onBack,onNext,soundPreferences}) {
  const [minutes,setMinutes]=useState(()=>getWeeklyMinutes(answers));
  const sound=useRulerSound(soundPreferences);
  const maximum=getWeeklyMinutes(answers)>240?2400:240;
  const hours=minutes/60;
  return <main className="lm-age-screen" aria-labelledby="lm-weekly-time-title">
    <form className="lm-age-form" onSubmit={event=>{event.preventDefault();onNext(minutes);}}>
      <header>
        <button type="button" className="lm-picker-back" onClick={onBack}>Back</button>
        <h1 id="lm-weekly-time-title">How much time can you make for study?</h1>
      </header>
      <div className="lm-age-picker">
        <div className="lm-age-readout" aria-hidden="true">
          <strong>{hours}</strong>
          <span>{hours===1?"hour":"hours"} per week</span>
        </div>
        <SwipeRuler className="lm-age-ruler" min={15} max={maximum} step={15}
          value={minutes} label="Weekly study time" valueText={`${clockTime(minutes)} per week`} onChange={setMinutes}
          onStart={sound.unlock} onTick={sound.tick}
          labelTick={tick=>tick===15||tick%60===0||tick===maximum ? `${tick/60} h` : null}/>
      </div>
      <div className="lm-age-note"><p>Swipe or tap the ruler to adjust.</p></div>
      <footer><button className="lm-age-continue" type="submit">Continue</button></footer>
    </form>
  </main>;
}

export function StudyPlan({answers,onBack,onTime,onNext,isReplay,soundPreferences}) {
  const plan=getStudyPlan(answers);
  const sound=useRulerSound(soundPreferences);
  const [week,setWeek]=useState(4);
  const [direction,setDirection]=useState("up");
  const hours=Number((plan.weeklyMinutes*week/60).toFixed(2));
  const unit=hours===1?"hour":"hours";
  function previewWeek(next) {
    if(next===week)return;
    setDirection(next>week?"up":"down");
    setWeek(next);
    sound.tick();
  }
  return <Page title="Your first four weeks" onBack={onBack} action={isReplay?"Finish preview":"Use this plan"} onNext={()=>onNext(plan)}>
    <div className="lm-study-plan-hero" data-direction={direction}>
      <div className="lm-study-plan-projection">
        <p className="lm-study-total" aria-hidden="true"><StudyNumber value={hours}/></p>
        <p className="lm-study-total-unit" aria-hidden="true">{unit} of study by week {week}</p>
        <p className="lm-study-sr" role="status">{hours} {unit} of study by the end of week {week}.</p>
      </div>
      <picture aria-hidden="true">
        <source media="(min-width: 530px)" srcSet="/backgrounds/study-corner.webp"/>
        <img src="/backgrounds/study-corner-mobile.webp" alt=""/>
      </picture>
    </div>
    <div className="lm-plan-weeks" role="group" aria-label="Preview accumulated study time">
      {[1,2,3,4].map(index=><button type="button" key={index} aria-pressed={index===week}
        onClick={()=>previewWeek(index)}>Week {index}</button>)}
    </div>
    <div className="lm-study-edit">
      <p className="lm-study-basis">{clockTime(plan.weeklyMinutes)} a week</p>
      <button type="button" onClick={onTime}>Edit study time</button>
    </div>
  </Page>;
}
