import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { countdownMinuteLimit, MIN_SESSION_SECONDS } from './sessionDuration.js';

// Run the component's real event handlers with a scroll element and controlled
// rerenders. Native scroll geometry and momentum still need device validation.
const source = readFileSync(new URL('./CountdownDial.jsx', import.meta.url), 'utf8');
const component = source.slice(source.indexOf('const MIN_MINUTES'), source.indexOf('  return <div'))
  .replace('export default ', '') + 'return { scroll, begin, move, end, toggle, open }; }';

function setup(props = {}) {
  const refs = [], changes = [];
  const states = [], timers = new Map();
  let stateIndex = 0, timerId = 0;
  let index = 0, effects = [], gestures = 0, ticks = 0;
  const context = {
    useRulerFeedback: () => ({ start() { gestures++; }, tick() { ticks++; } }),
    useRef: initial => refs[index++] ??= { current: initial },
    useState: initial => {
      const slot = stateIndex++;
      if (!(slot in states)) states[slot] = initial;
      return [states[slot], next => { states[slot] = typeof next === 'function' ? next(states[slot]) : next; }];
    },
    useId: () => 'countdown-ruler',
    useLayoutEffect: effect => effects.push(effect),
    useEffect: effect => effects.push(effect),
    document: { addEventListener() {}, removeEventListener() {} },
    setTimeout: callback => { timers.set(++timerId, callback); return timerId; },
    clearTimeout: id => timers.delete(id),
    countdownMinuteLimit, MIN_SESSION_SECONDS,
  };
  vm.createContext(context);
  vm.runInContext(component, context);
  let current = { duration: 25 * 60, onChange: value => changes.push(value), ...props };
  const render = patch => {
    index = 0;
    stateIndex = 0;
    effects = [];
    current = { ...current, ...patch };
    const handlers = context.CountdownDial(current);
    refs[0].current ??= { contains() { return false; } };
    refs[1].current ??= { focus() {} };
    refs[2].current ??= { scrollLeft: 0 };
    effects.forEach(effect => effect());
    return handlers;
  };
  const handlers = render();
  return { handlers, render, changes, element: refs[2].current, timers,
    get gestures() { return gestures; }, get ticks() { return ticks; } };
}

test('positions an initial duration and synchronizes external changes', () => {
  const s = setup();
  assert.equal(s.element.scrollLeft, 80);
  s.render({ duration: 55 * 60 });
  assert.equal(s.element.scrollLeft, 200);
  assert.deepEqual(s.changes, []);
});

test('updates the readout without resetting a fractional touch scroll', () => {
  const s = setup();
  s.element.scrollLeft = 101.5;
  s.handlers.scroll();
  assert.deepEqual(s.changes, [30 * 60]);
  s.render({ duration: 30 * 60 });
  assert.equal(s.element.scrollLeft, 101.5);
  s.handlers.scroll();
  assert.equal(s.changes.length, 1);
  assert.equal(s.ticks, 1);
});

test('clamps elastic overscroll to the free range', () => {
  const s = setup();
  s.element.scrollLeft = -100;
  s.handlers.scroll();
  s.element.scrollLeft = 10000;
  s.handlers.scroll();
  assert.deepEqual(s.changes, [5 * 60, 180 * 60]);
});

test('retains longer Premium countdowns', () => {
  const s = setup({ premium: true, duration: 1500 * 60 });
  assert.equal(s.element.scrollLeft, 1495 * 4);
  s.element.scrollLeft = 20000;
  s.handlers.scroll();
  assert.deepEqual(s.changes, []);
});

test('mouse dragging moves the ruler opposite the pointer; touch stays native', () => {
  const s = setup();
  const event = { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0,
    clientX: 100, currentTarget: { setPointerCapture() {} } };
  s.handlers.begin(event);
  s.handlers.move({ ...event, clientX: 60 });
  assert.equal(s.element.scrollLeft, 120);
  s.handlers.end(event);
  s.handlers.begin({ ...event, pointerType: 'touch' });
  assert.equal(s.gestures, 2);
  s.handlers.move({ ...event, clientX: 0 });
  assert.equal(s.element.scrollLeft, 120);
});

test('disabled controls ignore queued scroll events and active drags', () => {
  const s = setup();
  const event = { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0,
    clientX: 100, currentTarget: { setPointerCapture() {} } };
  s.handlers.begin(event);
  const disabled = s.render({ disabled: true });
  s.element.scrollLeft = 120;
  disabled.scroll();
  disabled.move({ ...event, clientX: 0 });
  assert.deepEqual(s.changes, []);
  assert.equal(s.element.scrollLeft, 120);
});

test('reveals the ruler on a clock tap and dismisses a clock swipe after idle', () => {
  const s = setup();
  assert.equal(s.handlers.open, false);
  s.handlers.toggle({ detail: 1 });
  let handlers = s.render();
  assert.equal(handlers.open, true);
  handlers.toggle({ detail: 1 });
  handlers = s.render();
  assert.equal(handlers.open, false);

  const event = { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0,
    clientX: 100, clientY: 20, currentTarget: { setPointerCapture() {} } };
  handlers.begin(event, true);
  handlers.move({ ...event, clientX: 60 });
  handlers.end(event);
  handlers = s.render();
  assert.equal(handlers.open, true);
  assert.equal(s.element.scrollLeft, 120);
  assert.equal(s.timers.size, 1);
  s.timers.forEach(callback => callback());
  assert.equal(s.render().open, false);
});
