import {useRef, useState} from 'react';

const maxAge = 125;
const startingAge = 25;
const tickSpacing = 21;
const bound = value => Math.max(0, Math.min(maxAge, value));

export default function AgeRuler({age, onChange, onStart, onTick, disabled}) {
  const input = useRef(null);
  const drag = useRef(null);
  const current = useRef(age);
  const [dragPosition, setDragPosition] = useState(null);
  const value = age ?? startingAge;
  const position = dragPosition ?? value;
  const center = Math.round(position);

  function select(next) {
    if (next === current.current) return;
    current.current = next;
    onChange(next);
    onTick();
  }

  function begin(event) {
    if (disabled || !event.isPrimary || event.button !== 0) return;
    onStart();
    input.current.focus({preventScroll: true});
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {id: event.pointerId, x: event.clientX, value, initial:current.current, moved:false};
  }

  function move(event) {
    const origin = drag.current;
    if (!origin || origin.id !== event.pointerId) return;
    const delta = event.clientX - origin.x;
    if (!origin.moved && Math.abs(delta) < 4) return;
    origin.moved = true;
    const nextPosition = bound(origin.value - delta / tickSpacing);
    setDragPosition(nextPosition);
    select(Math.round(nextPosition));
  }

  function release(event, canceled = false) {
    const origin = drag.current;
    if (!origin || origin.id !== event.pointerId) return;
    if (canceled && origin.moved) {
      current.current = origin.initial;
      onChange(origin.initial);
    } else if (!origin.moved && !canceled) {
      const rect = event.currentTarget.getBoundingClientRect();
      select(bound(value + Math.round((event.clientX - rect.left - rect.width / 2) / tickSpacing)));
    }
    drag.current = null;
    setDragPosition(null);
  }

  return <div className="lm-age-picker">
    <div className="lm-age-readout" aria-hidden="true">
      <strong key={value}>{age ?? '—'}</strong>
      <span>years old</span>
    </div>
    <div className="lm-age-ruler" data-dragging={dragPosition !== null} data-disabled={disabled}
      onPointerDown={begin} onPointerMove={move} onPointerUp={event => release(event)}
      onPointerCancel={event => release(event, true)} onLostPointerCapture={event => release(event, true)}>
      <input ref={input} className="lm-age-range" type="range" aria-label="Age"
        aria-valuetext={age === null ? 'Choose an age. Starting at 25.' : `${age} years old`}
        min="0" max={maxAge} step="1" value={value} disabled={disabled}
        onKeyDown={event => {
          onStart();
          if (age === null && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            select(startingAge);
          }
        }} onChange={event => select(Number(event.target.value))}/>
      <div className="lm-age-ticks" aria-hidden="true">
        {Array.from({length: 25}, (_, index) => center + index - 12)
          .filter(year => year >= 0 && year <= maxAge)
          .map(year => <div key={year} className="lm-age-tick" data-major={year % 5 === 0}
            style={{'--tick-offset': `${(year - position) * tickSpacing}px`}}>
            {year % 5 === 0 && <span>{year}</span>}
          </div>)}
      </div>
      <span className="lm-age-marker" aria-hidden="true"/>
    </div>
  </div>;
}
