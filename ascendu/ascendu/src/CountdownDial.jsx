import { useId, useRef, useState } from 'react';
import SlideOut from './SlideOut.jsx';
import DialogCloseButton from './DialogCloseButton.jsx';
import SwipeRuler from './SwipeRuler.jsx';
import { countdownMinuteLimit } from './sessionDuration.js';

export default function CountdownDial({ duration, premium, format, disabled, onChange }) {
  const [minutes, setMinutes] = useState(null);
  const titleId = useId();
  const dragStart = useRef(null);
  const max = countdownMinuteLimit(premium, duration);
  const cancel = () => setMinutes(null);
  const open = (offset = 0) => {
    const initial = Math.round(duration / 60) + offset;
    setMinutes(current => current ?? Math.min(max, Math.max(5, initial)));
  };

  return <>
    <button type="button" className="lumora-timer-value lm-countdown-dial"
      aria-label={format(duration) + ', choose countdown duration'} aria-haspopup="dialog"
      disabled={disabled} onClick={() => open()}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return;
        dragStart.current = event.clientX;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerCancel={() => { dragStart.current = null; }}
      onPointerUp={event => {
        if (dragStart.current === null) return;
        const distance = dragStart.current - event.clientX;
        dragStart.current = null;
        if (Math.abs(distance) > 12) open(Math.round(distance / 22));
      }}>
      {format(duration)}
      <span aria-hidden="true">⌄</span>
    </button>
    {minutes !== null && <div className="lm-countdown-overlay sg-overlay-anim" onClick={cancel}>
      <SlideOut className="lm-countdown-sheet sg-sheet-anim" aria-labelledby={titleId} onDismiss={cancel}>
        <header className="lumora-sheet-header">
          <h2 id={titleId}>Countdown</h2>
          <DialogCloseButton onClick={cancel} aria-label="Cancel duration change"/>
        </header>
        <p className="lm-countdown-preview" aria-hidden="true">{format(minutes * 60)}</p>
        <SwipeRuler min={5} max={max} value={minutes} label="Countdown duration in minutes"
          valueText={minutes + ' minutes'} onChange={setMinutes}
          labelTick={value => value === 5 || value % 5 === 0 ? String(value) : null}/>
        <button type="button" className="lm-countdown-confirm" onClick={() => {
          onChange(minutes * 60);
          cancel();
        }}>Set countdown</button>
      </SlideOut>
    </div>}
  </>;
}
