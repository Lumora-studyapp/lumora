import {useRef,useState} from "react";
import "./swipeRuler.css";
import {useRulerFeedback} from "./rulerFeedback.js";

export default function SwipeRuler({
  value, initialValue=value, min=0, max, step=1, label, valueText, describedBy,
  tickSpacing=22, labelTick, onChange, soundPreferences, disabled=false, className="",
}) {
  const feedback = useRulerFeedback(soundPreferences);
  const input = useRef(null);
  const drag = useRef(null);
  const [dragPosition,setDragPosition] = useState(null);
  const selected = value ?? initialValue;
  const lastIndex = Math.floor((max-min)/step);
  const bound = index => Math.max(0,Math.min(lastIndex,index));
  const selectedIndex = bound(Math.round((selected-min)/step));
  const position = dragPosition ?? selectedIndex;
  const center = Math.round(position);

  function select(next, previous) {
    if (next === previous) return;
    onChange(next);
    feedback.tick();
  }

  function begin(event) {
    if (disabled || !event.isPrimary || event.button !== 0) return;
    const target = event.currentTarget;
    feedback.start();
    input.current.focus({preventScroll:true});
    target.setPointerCapture(event.pointerId);
    drag.current = {id:event.pointerId,x:event.clientX,index:selectedIndex,initial:value,current:value,moved:false};
  }

  function move(event) {
    const origin = drag.current;
    if (!origin || origin.id !== event.pointerId) return;
    const distance = event.clientX-origin.x;
    if (!origin.moved && Math.abs(distance)<4) return;
    origin.moved=true;
    const nextPosition=bound(origin.index-distance/tickSpacing);
    setDragPosition(nextPosition);
    const next=min+Math.round(nextPosition)*step;
    select(next,origin.current);
    origin.current=next;
  }

  function release(event,canceled=false) {
    const origin=drag.current;
    if (!origin || origin.id!==event.pointerId) return;
    drag.current=null;
    setDragPosition(null);
    if (canceled) {
      if (origin.moved && origin.initial!==origin.current) onChange(origin.initial);
      return;
    }
    if (origin.moved) {
      const offset=(event.clientX-origin.x)/tickSpacing;
      select(min+bound(Math.round(origin.index-offset))*step,origin.current);
    } else {
      const rect=event.currentTarget.getBoundingClientRect();
      const offset=(event.clientX-rect.left-rect.width/2)/tickSpacing;
      select(min+bound(Math.round(origin.index+offset))*step,origin.current);
    }
  }

  return <div className={`lm-swipe-ruler ${className}`} data-dragging={dragPosition!==null} data-disabled={disabled}
    onPointerDown={begin} onPointerMove={move} onPointerUp={event=>release(event)}
    onPointerCancel={event=>release(event,true)} onLostPointerCapture={event=>release(event,true)}>
    <input ref={input} type="range" aria-label={label} aria-valuetext={valueText} aria-describedby={describedBy}
      min={min} max={max} step={step} value={selected} disabled={disabled}
      onKeyDown={event=>{
        feedback.start();
        if(value===null && (event.key==="Enter" || event.key===" ")) {
          event.preventDefault();
          select(initialValue,value);
        }
      }} onChange={event=>{feedback.start();select(Number(event.target.value),value);}}/>
    <div className="lm-ruler-window" aria-hidden="true">
      <div className="lm-ruler-track" style={{"--lm-ruler-offset":`${(center-position)*tickSpacing}px`}}>
        {Array.from({length:25},(_,index)=>center+index-12).filter(index=>index>=0&&index<=lastIndex).map(index=>{
          const tick=min+index*step;
          const caption=labelTick(tick);
          return <span key={index} className="lm-ruler-tick" data-major={caption!==null}
            style={{"--lm-ruler-tick-offset":`${(index-center)*tickSpacing}px`}}>
            {caption!==null&&<span>{caption}</span>}
          </span>;
        })}
      </div>
    </div>
    <span className="lm-ruler-marker" aria-hidden="true"/>
  </div>;
}
