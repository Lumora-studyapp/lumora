import SwipeRuler from "./SwipeRuler.jsx";

const startingAge = 25;

export default function AgeRuler({age,onChange,onStart,onTick,disabled}) {
  return <div className="lm-age-picker">
    <div className="lm-age-readout" aria-hidden="true">
      <strong key={age}>{age ?? "—"}</strong>
      <span>years old</span>
    </div>
    <SwipeRuler className="lm-age-ruler" value={age} initialValue={startingAge} min={0} max={125}
      label="Age" valueText={age===null ? "Choose an age. Starting at 25." : `${age} years old`}
      labelTick={year=>year%5===0 ? year : null} disabled={disabled}
      onChange={onChange} onStart={onStart} onTick={onTick}/>
  </div>;
}
