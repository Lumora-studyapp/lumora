import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { countdownMinuteLimit, MIN_SESSION_SECONDS } from './sessionDuration.js';
import './countdownDial.css';
import { useRulerFeedback } from './rulerFeedback.js';

const MIN_MINUTES = MIN_SESSION_SECONDS / 60;
const PIXELS_PER_MINUTE = 4;
const SWIPE_THRESHOLD = 6;
const SWIPE_IDLE_MS = 1100;

export default function CountdownDial({ duration, premium, format, disabled, onChange, soundPreferences }) {
  const feedback = useRulerFeedback(soundPreferences);
  const [reveal, setReveal] = useState('');
  const open = !disabled && Boolean(reveal);
  const rulerId = useId();
  const dial = useRef(null);
  const clock = useRef(null);
  const scroller = useRef(null);
  const drag = useRef(null);
  const ignoreClick = useRef(false);
  const closeTimer = useRef(null);
  const lastValue = useRef(null);
  const max = countdownMinuteLimit(premium, duration);
  const minutes = Math.min(max, Math.max(MIN_MINUTES, Math.round(duration / 60)));

  // Ignore our own controlled-value echo so React never interrupts a touch fling.
  useLayoutEffect(() => {
    const target = (minutes - MIN_MINUTES) * PIXELS_PER_MINUTE;
    if (lastValue.current !== minutes || disabled) {
      lastValue.current = minutes;
      scroller.current.scrollLeft = target;
    }
  }, [minutes, max, disabled]);

  useEffect(() => {
    if (!open) return;
    function outside(event) {
      if (!dial.current?.contains(event.target)) setReveal('');
    }
    document.addEventListener('pointerdown', outside);
    return () => {
      clearTimeout(closeTimer.current);
      document.removeEventListener('pointerdown', outside);
    };
  }, [open]);

  useEffect(() => {
    if (disabled) {
      drag.current = null;
      setReveal('');
    }
  }, [disabled]);

  function dismissAfterSwipe() {
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setReveal(current => current === 'swipe' ? '' : current), SWIPE_IDLE_MS);
  }

  function scroll() {
    if (disabled) return;
    const next = Math.min(max, Math.max(MIN_MINUTES,
      MIN_MINUTES + Math.round(scroller.current.scrollLeft / PIXELS_PER_MINUTE)));
    if (next !== lastValue.current) {
      lastValue.current = next;
      onChange(next * 60);
      feedback.tick();
    }
    if (reveal === 'swipe' && !drag.current) dismissAfterSwipe();
  }

  function begin(event, fromClock) {
    if (disabled || !event.isPrimary || event.button !== 0) return;
    clearTimeout(closeTimer.current);
    feedback.start();
    // Direct touch on the ruler uses the browser's scrolling and momentum.
    if (!fromClock && event.pointerType === 'touch') {
      if (reveal === 'swipe') setReveal('tap');
      return;
    }
    if (fromClock) ignoreClick.current = false;
    else if (reveal === 'swipe') setReveal('tap');
    const {pointerId, clientX, clientY, currentTarget} = event;
    currentTarget.setPointerCapture(pointerId);
    drag.current = {id:pointerId, x:clientX, y:clientY, left:scroller.current.scrollLeft, fromClock, swiping:!fromClock};
  }

  function move(event) {
    const origin = drag.current;
    if (disabled || origin?.id !== event.pointerId) return;
    const dx = event.clientX - origin.x;
    if (!origin.swiping) {
      if (Math.abs(dx) < SWIPE_THRESHOLD || Math.abs(dx) <= Math.abs(event.clientY - origin.y)) return;
      origin.swiping = true;
      ignoreClick.current = true;
      setReveal(current => current || 'swipe');
    }
    scroller.current.scrollLeft = origin.left - dx;
  }

  function end(event) {
    const origin = drag.current;
    if (origin?.id !== event.pointerId) return;
    drag.current = null;
    if (origin.fromClock && origin.swiping) dismissAfterSwipe();
  }

  function toggle(event) {
    if (ignoreClick.current && event.detail) {
      ignoreClick.current = false;
      return;
    }
    clearTimeout(closeTimer.current);
    setReveal(reveal === 'tap' ? '' : 'tap');
  }

  return <div ref={dial} className="lm-countdown-dial lm-countdown-ruler" data-open={open}
    onKeyDown={event=>{
      if (event.key !== 'Escape' || !open) return;
      event.preventDefault();
      event.stopPropagation();
      setReveal('');
      clock.current?.focus({preventScroll:true});
    }}>
    <button ref={clock} className="lm-countdown-clock" type="button" disabled={disabled}
      aria-label={`Change countdown duration, ${minutes} minutes`} aria-expanded={open} aria-controls={rulerId}
      onClick={toggle} onPointerDown={event=>begin(event,true)} onPointerMove={move}
      onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      <span className="lumora-timer-value" aria-hidden="true">{format(minutes * 60)}</span>
    </button>
    <div id={rulerId} className="lm-countdown-scale" aria-hidden={!open || undefined}>
      <input type="range" min={MIN_MINUTES} max={max} step={1} value={minutes}
        disabled={!open} aria-label="Countdown duration" aria-valuetext={minutes + ' minutes'}
        onFocus={()=>{clearTimeout(closeTimer.current);setReveal('tap');}}
        onKeyDown={feedback.start}
        onChange={event=>{onChange(Number(event.target.value) * 60);feedback.tick();}}/>
      <div ref={scroller} className="lm-countdown-scroll" aria-hidden="true" onScroll={scroll}
        onPointerDown={event=>begin(event,false)} onPointerMove={move} onPointerUp={end}
        onPointerCancel={end} onLostPointerCapture={end}>
        <div className="lm-countdown-track" style={{width:`${(max - MIN_MINUTES) * PIXELS_PER_MINUTE}px`}}>
          {Array.from({length:Math.floor(max / 5) - Math.ceil(MIN_MINUTES / 5) + 1}, (_, index) => {
            const minute = (Math.ceil(MIN_MINUTES / 5) + index) * 5;
            return <span key={minute} className="lm-countdown-tick" style={{left:`${(minute - MIN_MINUTES) * PIXELS_PER_MINUTE}px`}}/>;
          })}
        </div>
      </div>
      <span className="lm-countdown-marker" aria-hidden="true"/>
    </div>
  </div>;
}
