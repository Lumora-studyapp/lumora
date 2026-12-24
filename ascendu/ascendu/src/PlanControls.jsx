import { useEffect, useState } from 'react';
import { days, defaultPlan, nextBlock, planProgress, validPlan } from './weeklyPlan.js';
import { nativeNotificationsAvailable } from './nativeNotifications.js';
import SwipeRuler from './SwipeRuler.jsx';

export function Days({ selected, change }) {
  return (
    <div className="lm-days">
      {days.map((day, index) => (
        <button
          type="button"
          key={day}
          aria-pressed={selected.includes(index)}
          onClick={() =>
            change(
              selected.includes(index) ? selected.filter((i) => i !== index) : [...selected, index].sort(),
            )
          }
        >
          {day}
        </button>
      ))}
      <button
        type="button"
        aria-pressed={selected.length === 7}
        onClick={() => change(days.map((_, i) => i))}
      >
        Every day
      </button>
    </div>
  );
}
export function Goal({ value, change }) {
  return (
    <div className="lm-goal">
      <strong>
        {value} <small>min</small>
      </strong>
      <SwipeRuler
        min={5}
        max={180}
        step={5}
        value={value}
        label="Minutes per study day"
        valueText={value + ' minutes'}
        onChange={change}
        labelTick={(n) => (n % 15 === 0 || n === 5 ? String(n) : null)}
      />
      <div className="lm-days">
        {[15, 25, 45, 60].map((n) => (
          <button type="button" key={n} aria-pressed={n === value} onClick={() => change(n)}>
            {n} min
          </button>
        ))}
      </div>
    </div>
  );
}
export function CountdownSlider({ duration, onChange }) {
  const minutes = duration / 60;
  const sliderValue = Math.min(180, Math.max(5, Math.round(minutes / 5) * 5));
  return (
    <div className="lumora-duration-control">
      <input
        className="sg-duration-slider"
        style={{
          '--sg-slider-progress': ((sliderValue - 5) / 175) * 100 + '%',
          '--sg-slider-color': 'var(--sg-theme-accent,#632477)',
        }}
        aria-label="Study duration in minutes"
        type="range"
        min={5}
        max={180}
        step={5}
        value={sliderValue}
        aria-valuetext={minutes + ' minutes'}
        onChange={(e) => onChange(+e.target.value * 60)}
      />
      <div>
        <span>5 min</span>
        <span>3 hr</span>
      </div>
    </div>
  );
}
export function Rain({ playing }) {
  useEffect(() => {
    if (!playing) return;
    const audio = new Audio('/sounds/rain.mp3');
    audio.loop = true;
    audio.volume = 0.32;
    const play = () => audio.play().catch(() => {});
    play();
    const visibility = () => (document.hidden ? audio.pause() : play());
    document.addEventListener('visibilitychange', visibility);
    return () => {
      audio.pause();
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [playing]);
  return null;
}
export function WeeklyPlan({ plan, subjects, history, queue, onSave, onFocus, refresh }) {
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const current = draft || plan || defaultPlan;
  const progress = planProgress(current, history, queue);
  const next = nextBlock(current, subjects);
  const update = (patch) => setDraft({ ...current, ...patch });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    let ok = false;
    try {
      ok = await onSave(draft);
    } catch {
      ok = false;
    } finally {
      setBusy(false);
    }
    if (ok) setDraft(null);
    setError(ok ? '' : 'Could not save your plan. Check your connection and retry.');
  };
  const [start, setStart] = useState(null);
  return (
    <section
      className="lm-week"
      onTouchStart={(e) => setStart(window.scrollY <= 0 ? e.touches[0].clientY : null)}
      onTouchEnd={async (e) => {
        if (!busy && !draft && start != null && e.changedTouches[0].clientY - start > 90) {
          setBusy(true);
          try {
            await refresh();
          } finally {
            setBusy(false);
          }
        }
      }}
    >
      <h2>This week</h2>
      {busy && (
        <p className="lm-sync" role="status">
          Updating…
        </p>
      )}
      {plan || draft ? (
        <>
          <p>
            <strong>{progress.minutes}</strong> of {progress.target} min
          </p>
          <progress
            aria-label="Weekly study goal"
            max={Math.max(1, progress.target)}
            value={progress.minutes}
          />
        </>
      ) : null}
      {draft ? (
        <form onSubmit={submit}>
          <Days selected={draft.days} change={(days) => update({ days })} />
          <Goal
            value={draft.daily}
            change={(daily) => update({ daily, focus: Math.min(draft.focus, daily) })}
          />
          <label>
            Focus minutes{' '}
            <input
              type="number"
              min="5"
              max={draft.daily}
              required
              value={draft.focus || ''}
              onChange={(e) => update({ focus: +e.target.value })}
            />
          </label>
          <label>
            Break minutes{' '}
            <input
              type="number"
              min="1"
              max="60"
              required
              value={draft.rest || ''}
              onChange={(e) => update({ rest: +e.target.value })}
            />
          </label>
          <label>
            Preferred time{' '}
            <select value={draft.period} onChange={(e) => update({ period: e.target.value })}>
              {['Morning', 'Afternoon', 'Evening', 'Flexible'].map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          {subjects.map((s) => (
            <label key={s.id}>
              <input
                type="checkbox"
                checked={draft.subjectIds.includes(s.id)}
                onChange={(e) =>
                  update({
                    subjectIds: e.target.checked
                      ? [...draft.subjectIds, s.id]
                      : draft.subjectIds.filter((id) => id !== s.id),
                  })
                }
              />
              {s.label}
            </label>
          ))}
          <label>
            <input
              type="checkbox"
              checked={draft.rain}
              onChange={(e) => update({ rain: e.target.checked })}
            />
            Rain during Focus
          </label>
          <label>
            Scene{' '}
            <select value={draft.scene} onChange={(e) => update({ scene: e.target.value })}>
              <option>Study Corner</option>
              <option>Quiet plum</option>
            </select>
          </label>
          {nativeNotificationsAvailable && (
            <label>
              <input
                type="checkbox"
                checked={draft.remind}
                onChange={(e) => update({ remind: e.target.checked })}
              />
              Study reminder
            </label>
          )}
          {nativeNotificationsAvailable && draft.remind && (
            <input
              type="time"
              required
              aria-label="Reminder time"
              value={draft.time}
              onChange={(e) => update({ time: e.target.value })}
            />
          )}
          <button className="lm-next-block" disabled={!validPlan(draft) || !draft.subjectIds.length || busy}>
            Save plan
          </button>
          <button type="button" disabled={busy} onClick={() => setDraft(null)}>
            Cancel
          </button>
          {error && <p role="alert">{error}</p>}
        </form>
      ) : (
        <>
          {plan && (
            <>
              <p>
                {plan.days.map((i) => days[i]).join(' · ')} · {plan.period}
              </p>
              <button className="lm-next-block" onClick={() => onFocus(next)}>
                {next.day} · Set up {next.minutes} min of {next.subject?.label}
              </button>
            </>
          )}
          <button
            onClick={() => {
              setError('');
              update({
                subjectIds: subjects.filter((s) => !plan || plan.subjectIds.includes(s.id)).map((s) => s.id),
              });
            }}
          >
            {plan ? 'Edit plan' : 'Create weekly plan'}
          </button>
        </>
      )}
    </section>
  );
}
