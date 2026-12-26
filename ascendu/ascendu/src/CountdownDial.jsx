import { useRef } from 'react';
import { countdownMinuteLimit, MIN_SESSION_SECONDS } from './sessionDuration.js';

const MIN_MINUTES = MIN_SESSION_SECONDS / 60;
const PIXELS_PER_MINUTE = 8;
const SWIPE_THRESHOLD = 6;

export default function CountdownDial({ duration, premium, format, disabled, onChange }) {
  const input = useRef(null);
  const swipe = useRef(null);
  const max = countdownMinuteLimit(premium, duration);
  const minutes = Math.min(max, Math.max(MIN_MINUTES, Math.round(duration / 60)));

  function begin(event) {
    if (disabled || !event.isPrimary || event.button !== 0) return;
    swipe.current = { id: event.pointerId, x: event.clientX, minutes, value: minutes };
    input.current.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event) {
    const gesture = swipe.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    const distance = event.clientX - gesture.x;
    const offset = Math.abs(distance) < SWIPE_THRESHOLD ? 0 : Math.round(distance / PIXELS_PER_MINUTE);
    const value = Math.min(max, Math.max(MIN_MINUTES, gesture.minutes + offset));
    if (value !== gesture.value) {
      gesture.value = value;
      onChange(value * 60);
    }
  }

  function end(event, canceled = false) {
    const gesture = swipe.current;
    if (gesture?.id !== event.pointerId) return;
    if (canceled && gesture.value !== gesture.minutes) onChange(gesture.minutes * 60);
    else if (!canceled) move(event);
    swipe.current = null;
  }

  return (
    <div className="lm-countdown-dial" onPointerDown={begin} onPointerMove={move}
      onPointerUp={event => end(event)} onPointerCancel={event => end(event, true)}
      onLostPointerCapture={event => end(event, true)}>
      <input ref={input} type="range" min={MIN_MINUTES} max={max} step={1} value={minutes}
        disabled={disabled} aria-label="Countdown duration" aria-valuetext={minutes + ' minutes'}
        onChange={event => onChange(Number(event.target.value) * 60)}/>
      <span className="lumora-timer-value" aria-hidden="true">{format(minutes * 60)}</span>
      <span className="lm-countdown-grip" aria-hidden="true"/>
    </div>
  );
}
