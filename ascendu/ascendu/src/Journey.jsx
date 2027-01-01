import { subjectKey, uniqueStudySubjects } from './studySubjects.js';
import { useRulerFeedback } from './rulerFeedback.js';
import OnboardingProgress from './OnboardingProgress.jsx';
import { analytics, permissionResult } from './analytics.js';
import { useEffect, useRef, useState } from 'react';
import { Haptics, NotificationType, ImpactStyle } from '@capacitor/haptics';
import { CharacterFullBody, CharacterPortrait } from './CharacterAvatar.jsx';
import { Goal, Days } from './PlanControls.jsx';
import { days, goalDuration, MAX_PLAN_FOCUS_MINUTES, projection, recommendations } from './weeklyPlan.js';
import { nativeNotificationsAvailable, LocalNotifications } from './nativeNotifications.js';
import { soundEffects } from './soundEffects.js';
import { track } from './journeyEvents.js';
import { createOnboardingNavigator } from './onboardingMotion.js';
import './journey.css';

export const draftKey = 'lumora.setup.v2';
const signupDraftKey = 'lumora.signup-setup';
export function readSignupSetup() {
  try { return JSON.parse(sessionStorage.getItem(signupDraftKey)) || readSetup(); }
  catch { return readSetup(); }
}
export function clearSignupSetup() {
  try { sessionStorage.removeItem(signupDraftKey); } catch { /* Storage can be unavailable. */ }
}
export const accountDraftKey = (uid) => draftKey + '.' + uid;
export const pendingKey = (uid) => 'lumora.setup.pending.' + uid;
export function readSetup(key = draftKey) {
  try {
    return JSON.parse(localStorage.getItem(key)) || {};
  } catch {
    return {};
  }
}
const titles = [
  '',
  'Welcome to Lumora',
  'What should we call you?',
  'What are you studying for?',
  'Choose your subjects',
  'What do you want to achieve?',
  'What’s holding you back?',
  'How much do you study each day?',
  'How long can you concentrate?',
  'Set your daily goal',
  'Which days work for you?',
  'See your time add up',
  'When do you study best?',
  'Try your Focus timer',
  'Choose your companion',
  'Every session counts',
  'Study together',
  'See where your time goes',
  'Make showing up a habit.',
  'Your study plan',
];
const education = [
  'High school',
  'University or college',
  'Competitive or entrance exams',
  'Work and professional development',
  'Personal learning',
  'Other',
];
const motivations = [
  'Improve grades',
  'Build consistency',
  'Prepare for exams',
  'Improve concentration',
  'Increase productivity',
];
const obstacles = {
  Procrastination: 'Try one short countdown. Decide on the next block after you finish.',
  Distractions: 'Pick one subject before you start. Keep the timer in view and your phone out of reach.',
  Motivation: 'Watch your character grow as you spend more time in Focus.',
  Burnout: 'Build in a short break between Pomodoro rounds.',
  'Concentration difficulties': 'Start with a shorter round and take a break when it ends.',
};
const presets = [
  'Biology',
  'Chemistry',
  'Physics',
  'History',
  'Languages',
  'Computer science',
  'Economics',
  'Design',
];
const toggle = (list, item) => (list.includes(item) ? list.filter((v) => v !== item) : [...list, item]);
function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function timeText(value) {
  return [Math.floor(value / 60), value % 60].map((n) => String(n).padStart(2, '0')).join(':');
}
function celebrate() {
  void Haptics.notification({ type: NotificationType.Success }).catch(() => {});
}
function Mascot({ pose = 'waving-transparent' }) {
  if (pose === 'waving-transparent')
    return (
      <div className="lm-guide lm-wave" aria-hidden="true">
        <div>
          <img alt="" src="/mascot/lumora-gorilla-3d-waving-transparent.webp" />
          <i />
          <i />
        </div>
      </div>
    );
  return <img className="lm-guide" alt="" src={'/mascot/lumora-gorilla-3d-' + pose + '.webp'} />;
}
function Choices({ items, selected, onSelect }) {
  return (
    <div className="lm-options">
      {items.map((text, i) => (
        <button
          key={text}
          style={{ '--i': i }}
          aria-pressed={selected.includes(text)}
          onClick={() => onSelect(text, i)}
        >
          {text}
          <i aria-hidden="true">{selected.includes(text) ? '✓' : ''}</i>
        </button>
      ))}
    </div>
  );
}
function Subjects({ defaults, education, subjects, change }) {
  const [custom, setCustom] = useState('');
  const [created, setCreated] = useState(() => subjects);
  const suggested =
    education === 3
      ? ['Professional skills', 'Communication', 'Design', 'Computer science']
      : education === 4
        ? ['Languages', 'Music', 'Reading', 'Design']
        : presets.slice(0, 6);
  const options = new Map();
  for (const subject of [...subjects, ...defaults, ...created]) {
    const key = subjectKey(subject.label);
    if (!options.has(key)) options.set(key, subject);
  }
  suggested.forEach((label, index) => {
    const key = subjectKey(label);
    if (!options.has(key)) options.set(key, {
      id: 'sub_' + key.replaceAll(' ', '-'),
      label,
      color: subjectPalette[index % subjectPalette.length],
      emoji: '📖',
    });
  });
  function choose(subject) {
    const key = subjectKey(subject.label);
    if (subjects.some((item) => subjectKey(item.label) === key)) {
      change(subjects.filter((item) => subjectKey(item.label) !== key));
    } else {
      change([...subjects, subject]);
    }
  }
  return (
    <>
      <p>Pick any number. You can edit these in Focus.</p>
      <div className="lm-days">
        {[...options].map(([key, subject]) => (
          <button
            key={key}
            className="lm-subject-choice"
            style={{ '--subject-color': subject.color }}
            aria-pressed={subjects.some((item) => subjectKey(item.label) === key)}
            onClick={() => choose(subject)}
          >
            <span className="lm-subject-swatch" aria-hidden="true" />
            {subject.label}
          </button>
        ))}
      </div>
      <form
        className="lm-custom"
        onSubmit={(e) => {
          e.preventDefault();
          const value = custom.trim();
          if (!value) return;
          const key = subjectKey(value);
          if (subjects.some((subject) => subjectKey(subject.label) === key)) return;
          const existing = options.get(key);
          const subject = existing || {
            id: 'sub_' + newId().slice(0, 12),
            label: value,
            color: subjectPalette[created.length % subjectPalette.length],
            emoji: '📖',
          };
          if (!existing) setCreated([...created, subject]);
          choose(subject);
          setCustom('');
        }}
      >
        <input
          placeholder="Custom subject"
          aria-label="Custom subject"
          maxLength={32}
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
        />
        <button disabled={!custom.trim()}>Add</button>
      </form>
    </>
  );
}
const subjectPalette = ['#457C77', '#7353A0', '#B55B42', '#4969B2', '#8B5472', '#887332'];

function Projection({ plan, still }) {
  const [week, month, year] = projection(plan);
  const count = plan.days.length;
  const periods = [
    { label: 'a week', hours: week, delay: 250, duration: 1200 },
    { label: 'a month', hours: month, delay: 1650, duration: 1600 },
    { label: 'a year', hours: year, delay: 3500, duration: 2800 },
  ];

  return (
    <div className="lm-goal-impact">
      <p>At <strong>{plan.daily} min a day</strong>, <strong>{count} {count === 1 ? 'day' : 'days'} a week</strong>,
        that’s about</p>
      <div className="lm-impact-totals">
        {periods.map(({ label, hours, delay, duration }) => (
          <div key={label} className="lm-impact-stat" style={{ '--lm-impact-delay': `${delay}ms`, '--lm-impact-duration': `${duration}ms` }}>
            <strong><Counter value={Math.round(hours)} underOne={hours > 0 && hours < 0.5} delay={delay} duration={duration} still={still} /></strong>
            <span>{Math.round(hours) === 1 || hours < 0.5 ? 'hour' : 'hours'} {label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Counter({ value, underOne, delay, duration, still }) {
  const ref = useRef(null);
  useEffect(() => {
    const element = ref.current;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    element.textContent = underOne ? '<1' : value.toLocaleString();
    if (underOne || still || reducedMotion.matches) return;
    let frame;
    // Start each count with its card's fade, so the yearly total lands last.
    const start = performance.now() + delay;
    element.textContent = '0';
    function tick(time) {
      const progress = Math.min(1, Math.max(0, (time - start) / duration));
      const eased = 1 - (1 - progress) ** 3;
      element.textContent = Math.round(value * eased).toLocaleString();
      if (progress < 1) frame = requestAnimationFrame(tick);
    }
    function finishOnReducedMotion() {
      if (!reducedMotion.matches) return;
      cancelAnimationFrame(frame);
      element.textContent = value.toLocaleString();
    }
    reducedMotion.addEventListener('change', finishOnReducedMotion);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      reducedMotion.removeEventListener('change', finishOnReducedMotion);
    };
  }, [value, underOne, delay, duration, still]);
  const label = underOne ? '<1' : value.toLocaleString();
  return <>
    <span className="lm-visually-hidden">{underOne ? 'Less than 1' : label}</span>
    <span ref={ref} aria-hidden="true">{label}</span>
  </>;
}

function SubjectLegend({ subjects }) {
  return <ul className="lm-subject-legend">{subjects.map((subject) => (
    <li key={subject.id} style={{ '--subject-color': subject.color }}>
      <span className="lm-subject-swatch" aria-hidden="true" />
      {subject.label}{subject.minutes !== undefined && <b>{subject.minutes} min</b>}
    </li>
  ))}</ul>;
}

function AnalyticsPreview({ subjects, focus }) {
  const featured = subjects.slice(0, 3);
  const timeByDay = [25, 40, 20, 55, 35, 60, 25];
  const totals = featured.map((subject, index) => ({
    ...subject,
    minutes: timeByDay.reduce((sum, time, day) => day % featured.length === index ? sum + time : sum, 0),
  }));
  const leastStudied = totals.reduce((least, subject) => subject.minutes < least.minutes ? subject : least);
  return (
    <div className="lm-graph lm-analytics-example">
      <p>Example week · 4 hr 20 min</p>
      <div className="lm-bars" aria-hidden="true">
        {timeByDay.map((minutes, index) => (
          <div key={index}>
            <i style={{ height: minutes / 60 * 100 + '%', backgroundColor: featured[index % featured.length].color, '--i': index }}/>
            <span>{days[index][0]}</span>
          </div>
        ))}
      </div>
      <SubjectLegend subjects={totals}/>
      <p>Try a <strong>{focus}-minute block</strong> of {leastStudied.label} next.</p>
    </div>
  );
}
function TimerPreview({ plan, update, soundPreferences }) {
  const feedback = useRulerFeedback(soundPreferences);
  const [running, setRunning] = useState(false),
    [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!running) return;
    const start = Date.now() - elapsed * 1000;
    const id = setInterval(() => {
      const t = Math.floor((Date.now() - start) / 1000);
      setElapsed(t);
      if (t >= plan.focus * 60) setRunning(false);
    }, 250);
    return () => clearInterval(id);
  }, [running, plan.focus]);
  function reset() {
    setRunning(false);
    setElapsed(0);
  }
  return (
    <>
      <div className="lm-preview" data-scene={plan.scene}>
        <strong style={{ '--progress': (1 - elapsed / (plan.focus * 60)) * 360 + 'deg' }}>
          {timeText(Math.max(0, plan.focus * 60 - elapsed))}
        </strong>
        <div>
          <button
            onClick={() => {
              if (elapsed >= plan.focus * 60) reset();
              setRunning(!running);
            }}
          >
            {running ? 'Pause' : 'Play preview'}
          </button>
          <button onClick={reset}>Reset</button>
        </div>
      </div>
      <label>
        Focus · {plan.focus} min
        <input
          type="range"
          min={5}
          max={Math.min(plan.daily, MAX_PLAN_FOCUS_MINUTES)}
          value={plan.focus}
          onPointerDown={feedback.start} onKeyDown={feedback.start}
          onChange={(e) => {
            feedback.tick();
            reset();
            update({ focus: +e.target.value });
          }}
        />
      </label>
      <label>
        Pomodoro break · {plan.rest} min
        <input
          type="range"
          min={1}
          max={60}
          value={plan.rest}
          onPointerDown={feedback.start} onKeyDown={feedback.start}
          onChange={(e) => { feedback.tick(); update({ rest: +e.target.value }); }}
        />
      </label>
      <label>
        Scene
        <select value={plan.scene} onChange={(e) => update({ scene: e.target.value })}>
          <option>Study Corner</option>
          <option>Quiet plum</option>
        </select>
      </label>
    </>
  );
}
function BoardDemo({ plan }) {
  const [ahead, setAhead] = useState(false);
  const [live, setLive] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setLive((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  const rows = [
    ['Mia', '3h 40m', 'woman'],
    ['Sam', '2h 20m', 'man'],
    ['You', ahead ? '2h 30m' : '2h 10m', plan.model],
  ];
  return (
    <>
      <p>Example · Weekly group rankings</p>
      <div className="lm-board-demo">
        {rows.map(([name, time, model], i) => {
          const rank = ahead && i ? 3 - i : i;
          return (
            <div key={name} style={{ transform: 'translateY(' + (rank - i) * 100 + '%)' }}>
              <b>{rank + 1}</b>
              <CharacterPortrait value={{ model }} size={44} />
              <strong>{name}</strong>
              {time}
            </div>
          );
        })}
      </div>
      <p>
        Studying now · Mia {timeText(1104 + live)} · Sam {timeText(452 + live)}
      </p>
      <button onClick={() => setAhead(!ahead)}>{ahead ? 'Reset example' : 'Try a 20-minute round'}</button>
      <p>
        Join a group to compare weekly times with friends. Opt into presence to see who’s studying alongside
        you.
      </p>
    </>
  );
}
export function Celebration({ still }) {
  const ref = useRef();
  useEffect(() => {
    if (still) return;
    let live = true,
      animation;
    import('lottie-web/build/player/lottie_light')
      .then(({ default: lottie }) => {
        if (!live) return;
        const point = (t, s) => ({ t, s, i: { x: 0.5, y: 1 }, o: { x: 0.25, y: 0 } });
        const layers = Array.from({ length: 18 }, (_, i) => {
          const a = (2 * Math.PI * i) / 18;
          return {
            ty: 4,
            ind: i + 1,
            ip: 0,
            op: 42,
            st: 0,
            sr: 1,
            ks: {
              o: { a: 1, k: [point(0, [100]), point(40, [0])] },
              r: { a: 0, k: i * 20 },
              p: {
                a: 1,
                k: [
                  point(0, [140, 140, 0]),
                  point(42, [140 + 120 * Math.cos(a), 140 + 120 * Math.sin(a), 0]),
                ],
              },
              a: { a: 0, k: [0, 0, 0] },
              s: { a: 0, k: [100, 100, 100] },
            },
            shapes: [
              { ty: 'rc', p: { a: 0, k: [0, 0] }, s: { a: 0, k: [6, 13] }, r: { a: 0, k: 3 } },
              {
                ty: 'fl',
                c: { a: 0, k: i % 2 ? [0.98, 0.68, 0.2, 1] : [0.58, 0.32, 0.72, 1] },
                o: { a: 0, k: 100 },
              },
            ],
          };
        });
        animation = lottie.loadAnimation({
          container: ref.current,
          renderer: 'svg',
          loop: false,
          autoplay: true,
          animationData: { v: '5.13.0', fr: 60, ip: 0, op: 42, w: 280, h: 280, assets: [], layers },
        });
      })
      .catch(() => {});
    return () => {
      live = false;
      animation?.destroy();
    };
  }, [still]);
  return <div className="lm-burst" ref={ref} aria-hidden="true" />;
}
function Rewards({ still }) {
  const [won, setWon] = useState(false),
    [audio, setAudio] = useState(false);
  return (
    <>
      <p>Example only · Your wallet stays the same</p>
      <div className="lm-demo-win">
        {won && <Celebration still={still} />}
        <Mascot pose={won ? 'finish-line-front' : 'progress-no-background'} />
      </div>
      <h2>{won ? 'First session · +25 coins' : 'Your first achievement'}</h2>
      <p>Study on consecutive days to build a streak. Spend earned coins on new looks and backgrounds.</p>
      <label>
        Sound effects
        <input type="checkbox" checked={audio} onChange={(e) => setAudio(e.target.checked)} />
      </label>
      <button
        onClick={() => {
          if (!won) {
            celebrate();
            if (audio) {
              soundEffects.unlock();
              soundEffects.play('milestone');
            }
          }
          setWon(!won);
        }}
      >
        {won ? 'Reset example' : 'Try an unlock'}
      </button>
    </>
  );
}
export function Journey({ defaults, replay, uid, initial, still, onExit, onSignIn, onAccount, onApply, soundPreferences }) {
  const [state, set] = useState(() => {
    if (replay) {
      return { step: 1, answers: { ...initial, subjects: uniqueStudySubjects(initial.subjects || []) } };
    }
    const saved = uid ? readSetup(accountDraftKey(uid)) : readSignupSetup();
    if (!uid && saved.step === 21 && saved.answers) return { ...saved, step: 19 };
    return Number.isInteger(saved.step) &&
      (saved.step >= 2 && saved.step <= 19) &&
      saved.answers
      ? { ...saved, step: [10, 11].includes(saved.step) && saved.scheduleFirst !== true ? 10 : saved.step }
      : { step: uid ? 2 : 1, answers: {} };
  });
  const { step, answers: a } = state;
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const heading = useRef();
  const page = useRef(null);
  const motion = useRef(null);
  motion.current = { step, still };
  const [navigator] = useState(() => createOnboardingNavigator({
    getStep: () => motion.current.step,
    commit: (next) => set((old) => ({ ...old, step: next, back: next < old.step })),
    animateExit: (next) => {
      if (motion.current.still || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const direction = next < motion.current.step ? 8 : -8;
      return page.current?.animate?.(
        [{}, { opacity: 0, transform: `translateX(${direction}px)` }],
        { delay: next > motion.current.step ? 115 : 0, duration: 220, easing: 'cubic-bezier(.4, 0, .65, 1)', fill: 'forwards' },
      );
    },
  }));
  useEffect(() => navigator.cancel, [navigator]);
  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => { if (still || reducedMotion.matches) navigator.flush(); };
    change();
    reducedMotion.addEventListener('change', change);
    return () => reducedMotion.removeEventListener('change', change);
  }, [navigator, still]);
  const plan = recommendations(a);
  const update = (patch) => set((old) => ({ ...old, answers: { ...old.answers, ...patch } }));
  function go(next, patch = {}) {
    setError('');
    update(patch);
    navigator.navigate(next);
  }
  useEffect(() => {
    if (!replay && step > 1) {
      try {
        const draft = JSON.stringify({ ...state, scheduleFirst: true });
        if (uid) localStorage.setItem(accountDraftKey(uid), draft);
        else sessionStorage.setItem(signupDraftKey, draft);
      } catch {
        setError('Device storage is full. Free space to save your progress.');
      }
    }
  }, [state, step, replay, uid]);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest('article')?.scrollTo(0, 0);
    if (uid && !replay) { analytics.step(step,'setup'); track('stage', step); }
  }, [step, replay, uid]);
  const single = (items, key, values = items) => (
    <Choices
      items={items}
      selected={[items[values.indexOf(a[key])]]}
      onSelect={(_, i) => go(step + 1, { [key]: values[i] })}
    />
  );
  const obstaclesSelected = a.obstacles || [];
  const name = a.name?.trim() || '';
  const auto = [3, 7, 8].includes(step);
  async function next() {
    if (busy || navigator.target !== step) return;
    if (step === 18 && nativeNotificationsAvailable && uid) {
      setBusy(true);
      try {
        let { display } = await LocalNotifications.checkPermissions();
        if (display.startsWith('prompt')) ({ display } = await LocalNotifications.requestPermissions());
        permissionResult(display);
        go(19, { remind: display === 'granted' });
      } catch {
        permissionResult('failed');
        setError('Could not enable reminders. You can continue with Not now.');
      } finally {
        setBusy(false);
      }
      return;
    }
    if (step === 19) {
      setBusy(true);
      try {
        if (!uid && !replay) {
          sessionStorage.setItem(signupDraftKey, JSON.stringify({ ...state, scheduleFirst: true }));
          onAccount();
        } else await onApply(state);
      } catch (e) {
        setError(!uid && !replay ? 'Allow device storage to continue with your study plan.' : e.message);
      } finally {
        setBusy(false);
      }
      return;
    }
    go(step + 1);
  }
  const skip = [2, 3, 4, 5, 6, 7, 8, 12, 13, 14, 15, 16, 17, 18].includes(step);
  return (
    <main
      className="lm-journey"
      data-still={still}
      onClick={(e) => {
        if (e.target.closest('button') && !still)
          void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
      }}
    >
      <div className="lm-journey-progress">
        <OnboardingProgress step={step}/>
      </div>
      <div key={step} ref={page} className="lm-journey-page" data-back={state.back}>
        <header>
          {(step > 2 || (step === 2 && (replay || !uid))) && (
            <button aria-label="Back" onClick={() => go(step - 1)} disabled={busy}>
              ‹
            </button>
          )}
          {replay ? (
            <button onClick={onExit}>Exit</button>
          ) : step === 1 ? (
            <button type="button" className="lm-signin" onClick={onSignIn}>
              Sign in
            </button>
          ) : skip && step !== 18 ? (
            <button onClick={() => go(step + 1)}>Skip</button>
          ) : null}
        </header>
        <article className={'lm-step lm-s' + step}>
          {step === 1 && (
            <div className="lm-wordmark">
              <img alt="" src="/Logo/Lumora%20default%20logo.png" />
              Lumora
            </div>
          )}
          {step === 1 && <Mascot />}
          {step === 2 && (
            <Mascot key={!!a.name} pose={a.name ? 'waving-transparent' : 'head-scratch-no-background'} />
          )}
          <h1 tabIndex={-1} ref={heading}>
            {step === 1
              ? 'Find your study rhythm.'
              : step === 19 && name
                ? name + '’s study plan'
                : titles[step]}
          </h1>
          {step === 1 && <p>Make a plan, focus with friends and watch your companion grow.</p>}

          {step === 2 && (
            <>
              <input
                placeholder="First name or nickname"
                aria-label="First name or nickname"
                value={a.name || ''}
                maxLength={32}
                onChange={(e) => update({ name: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) next();
                }}
              />
              <p>
                {name
                  ? 'Nice to meet you, ' + name + '!'
                  : 'Only you can see this.'}
              </p>
            </>
          )}
          {step === 3 &&
            single(
              education,
              'education',
              education.map((_, i) => i),
            )}
          {step === 4 && (
            <Subjects
              defaults={defaults}
              education={a.education}
              subjects={a.subjects || []}
              change={(subjects) => update({ subjects })}
            />
          )}
          {step === 5 && (
            <Choices
              items={motivations}
              selected={[a.motivation]}
              onSelect={(motivation) => update({ motivation })}
            />
          )}
          {step === 6 && (
            <>
              <Choices
                items={Object.keys(obstacles)}
                selected={obstaclesSelected}
                onSelect={(item) => update({ obstacles: toggle(obstaclesSelected, item) })}
              />
              <p role="status">{obstacles[obstaclesSelected.at(-1)]}</p>
            </>
          )}
          {step === 7 &&
            single(
              ['I don’t study most days', '15 minutes', '30 minutes', 'An hour', 'Two hours or more'],
              'baseline',
              [0, 15, 30, 60, 120],
            )}
          {step === 8 &&
            single(
              ['5 minutes', '15 minutes', '25 minutes', '45 minutes', 'An hour'],
              'attention',
              [5, 15, 25, 45, 60],
            )}
          {step === 9 && <Goal value={plan.daily} change={(daily) => update({ daily })} />}
          {step === 10 && <Days selected={plan.days} change={(days) => update({ days })} />}
          {step === 11 && <Projection plan={plan} still={still} />}
          {step === 12 && (
            <>
              <Choices
                items={['Morning', 'Afternoon', 'Evening', 'Flexible']}
                selected={[plan.period]}
                onSelect={(period, i) => update({ period, time: ['08:00', '14:00', '19:00', '17:00'][i] })}
              />
              <label>
                Optional reminder
                <input
                  type="time"
                  value={plan.time}
                  onChange={(e) => update({ time: e.target.value || '19:00' })}
                />
              </label>
            </>
          )}
          {step === 13 && <TimerPreview plan={plan} update={update} soundPreferences={soundPreferences} />}
          {step === 14 && (
            <div className="lm-pair">
              {['man', 'woman'].map((model) => (
                <button
                  aria-label={model === 'man' ? 'Male' : 'Female'}
                  key={model}
                  aria-pressed={model === plan.model}
                  onClick={() => update({ model })}
                >
                  <CharacterFullBody value={{ model }} />
                  {model === 'man' ? 'Male' : 'Female'}
                </button>
              ))}
            </div>
          )}
          {step === 15 && <Rewards still={still} />}
          {step === 16 && <BoardDemo plan={plan} />}
          {step === 17 && (
            <AnalyticsPreview
              subjects={a.subjects?.length ? a.subjects : [{ id: 'general', label: 'General study', color: subjectPalette[1] }]}
              focus={plan.focus}
            />
          )}
          {step === 18 && (
            <>
              <Mascot pose="point-no-background" />
              <p>
                {nativeNotificationsAvailable && uid
                  ? 'Remind me at ' + plan.time + ' on study days.'
                  : nativeNotificationsAvailable ? 'You can enable reminders after signing up.' : 'Study reminders are available in the mobile app.'}
              </p>
            </>
          )}
          {step === 19 && (
            <>
              <div className="lm-plan-overview">
                <CharacterPortrait value={{ model: plan.model }} size={60} />
                <div>
                  <h2>{goalDuration(plan.daily)} a day</h2>
                  <p>{goalDuration(plan.daily * plan.days.length)} a week</p>
                </div>
              </div>
              <div className="lm-plan-details">
                <p><strong>{plan.days.map((i) => days[i]).join(' · ')}</strong></p>
                <p>{plan.period}{plan.remind ? ' · Reminder at ' + plan.time : ''}</p>
                <p>{plan.focus} min focus <span aria-hidden="true">·</span> {plan.rest} min Pomodoro break</p>
              </div>
              {a.subjects?.length ? <SubjectLegend subjects={a.subjects} /> : <p>General study</p>}
            </>
          )}
        </article>
        <footer>
          {error && <p role="alert">{error}</p>}
          {!auto && (
            <button
              id={step===1 ? 'onboarding-next' : undefined}
              className="lm-primary"
              onClick={next}
              disabled={busy || (!plan.days.length && step === 10) || (step === 5 && !a.motivation)}
            >
              {busy
                ? 'Saving…'
                : step === 1
                  ? 'Get started'
                  : step === 19
                    ? replay
                      ? 'Apply my plan'
                      : uid ? 'Save my plan' : 'Continue to account setup'
                    : step === 18 && nativeNotificationsAvailable && uid
                      ? 'Enable reminders'
                      : 'Continue'}
            </button>
          )}
          {step === 18 && nativeNotificationsAvailable && uid && (
            <button disabled={busy} onClick={() => go(19, { remind: false })}>
              Not now
            </button>
          )}
        </footer>
      </div>
    </main>
  );
}

export function Finish({ plan, subject, still, coins, imported, onStart, onExplore }) {
  useEffect(() => {
    if (!still) celebrate();
    analytics.step(21,'finish');
    analytics.complete();
    track('stage', 21);
    track('complete');
  }, []);
  return (
    <main className="lm-journey" data-still={still}>
      <div className="lm-journey-progress"><OnboardingProgress step={23}/></div>
      <article className="lm-step">
        <div className="lm-demo-win">
          <Celebration still={still} />
          <CharacterFullBody value={{ model: plan.model }} />
        </div>
        <h1>Welcome{plan.name ? ', ' + plan.name : ''}!</h1>
        <p>
          {imported ? 'First session added to My Sessions. Next up' : plan.motivation + ' · Start with'}{' '}
          {plan.focus} minutes of {subject}.
        </p>
        {coins && <p role="status">10 welcome coins added</p>}
      </article>
      <footer>
        <button className="lm-primary" onClick={onStart}>
          {imported ? 'Start my next focus session' : 'Start my first focus session'}
        </button>
        <button onClick={onExplore}>Explore dashboard</button>
      </footer>
    </main>
  );
}
