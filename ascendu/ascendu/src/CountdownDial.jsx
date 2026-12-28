import { useEffect, useLayoutEffect, useRef } from 'react';
import { countdownMinuteLimit, MIN_SESSION_SECONDS } from './sessionDuration.js';
import './countdownDial.css';
import { useRulerFeedback } from './rulerFeedback.js';

const MIN_MINUTES = MIN_SESSION_SECONDS / 60;
const PIXELS_PER_MINUTE = 4;

export default function CountdownDial({ duration, premium, format, disabled, onChange, soundPreferences }) {
  const feedback = useRulerFeedback(soundPreferences);
  const input = useRef(null);
  const scroller = useRef(null);
  const drag = useRef(null);
  const lastValue = useRef(null);
  const max = countdownMinuteLimit(premium, duration);
  const minutes = Math.min(max, Math.max(MIN_MINUTES, Math.round(duration / 60)));

  // Ignore our own controlled-value echo so React never interrupts a touch fling.
  useLayoutEffect(() => {
    const target = (minutes - MIN_MINUTES) * PIXELS_PER_MINUTE;
    if (lastValue.current !== minutes || disabled) {
      scroller.current.scrollLeft = target;
      lastValue.current = minutes;
    }
  }, [minutes, max, disabled]);

  useEffect(() => {
    if (disabled) drag.current = null;
  }, [disabled]);

  function scroll() {
    if (disabled) return;
    const next = Math.min(max, Math.max(MIN_MINUTES,
      MIN_MINUTES + Math.round(scroller.current.scrollLeft / PIXELS_PER_MINUTE)));
    if (next === lastValue.current) return;
    lastValue.current = next;
    onChange(next * 60);
    feedback.tick();
  }

  function begin(event) {
    // Touch uses the browser's own scrolling and momentum.
    if (disabled || !event.isPrimary || event.button !== 0) return;
    feedback.start();
    if (event.pointerType === 'touch') return;
    input.current.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX, left: scroller.current.scrollLeft };
  }

  function move(event) {
    const origin = drag.current;
    if (disabled || origin?.id !== event.pointerId) return;
    scroller.current.scrollLeft = origin.left - (event.clientX - origin.x);
  }

  function end(event) {
    if (drag.current?.id === event.pointerId) drag.current = null;
  }

  return <div className="lm-countdown-dial lm-countdown-ruler" data-disabled={!!disabled}>
    <input ref={input} type="range" min={MIN_MINUTES} max={max} step={1} value={minutes}
      disabled={disabled} aria-label="Countdown duration" aria-valuetext={minutes + ' minutes'}
      onKeyDown={feedback.start} onChange={event => {onChange(Number(event.target.value) * 60);feedback.tick();}}/>
    <span className="lumora-timer-value" aria-hidden="true">{format(minutes * 60)}</span>
    <div className="lm-countdown-scale">
      <div ref={scroller} className="lm-countdown-scroll" aria-hidden="true" onScroll={scroll}
        onPointerDown={begin} onPointerMove={move} onPointerUp={end}
        onPointerCancel={end} onLostPointerCapture={end}>
        <div className="lm-countdown-track" style={{ width: `${(max - MIN_MINUTES) * PIXELS_PER_MINUTE}px` }}>
          {Array.from({ length: max - MIN_MINUTES + 1 }, (_, index) => {
            const minute = index + MIN_MINUTES;
            return <span key={minute} className="lm-countdown-stop" style={{ left: `${index * PIXELS_PER_MINUTE}px` }}>
              {minute % 5 === 0 && <i className="lm-countdown-tick"/>}
            </span>;
          })}
        </div>
      </div>
      <span className="lm-countdown-marker" aria-hidden="true"/>
    </div>
  </div>;
}
