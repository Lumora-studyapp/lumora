import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {Capacitor, registerPlugin} from '@capacitor/core';

const NativeMenu = registerPlugin('LumoraMenu');
const supportsNativeMenu = Capacitor.getPlatform() === 'ios' && Capacitor.isPluginAvailable('LumoraMenu');

export function motionEnabled() {
  return document.documentElement.dataset.animationDisabled !== 'true' &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function useMenuAnchor(anchorRef, enabled) {
  const [anchor, setAnchor] = useState(null);
  useLayoutEffect(() => {
    if (!enabled || !anchorRef.current) return;
    const button = anchorRef.current;
    const header = button.closest('header');
    const viewport = window.visualViewport;
    let frame;
    function measure() {
      const rect = button.getBoundingClientRect();
      const next = {
        x: rect.x, y: rect.y, width: rect.width, height: rect.height,
        headerBottom: header?.getBoundingClientRect().bottom ?? rect.bottom,
        left: viewport?.offsetLeft ?? 0, top: viewport?.offsetTop ?? 0,
        viewWidth: viewport?.width ?? document.documentElement.clientWidth,
        viewHeight: viewport?.height ?? window.innerHeight,
        scale: viewport?.scale ?? 1,
      };
      if (supportsNativeMenu) {
        next.obscured = [...document.querySelectorAll('[role="dialog"][aria-modal="true"], dialog[open]')]
          .some(dialog => dialog.id !== 'lumora-main-menu' && !dialog.closest('[aria-hidden="true"]') && dialog.getClientRects().length > 0);
      }
      setAnchor(previous => previous && Object.keys(next).every(key => next[key] === previous[key]) ? previous : next);
    }
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    }
    measure();
    const observer = new ResizeObserver(schedule);
    observer.observe(header || button);
    const dialogs = supportsNativeMenu ? new MutationObserver(schedule) : null;
    dialogs?.observe(document.body, {childList:true, subtree:true, attributes:true, attributeFilter:['open','aria-hidden','hidden']});
    viewport?.addEventListener('resize', schedule);
    viewport?.addEventListener('scroll', schedule);
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      dialogs?.disconnect();
      viewport?.removeEventListener('resize', schedule);
      viewport?.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
    };
  }, [anchorRef, enabled]);
  return anchor;
}

const menuBridge = {event:'action', update:'update', hide:'hide'};
const soundSettingsBridge = {event:'soundSettingsAction', update:'updateSoundSettings', hide:'hideSoundSettings'};

export function useNativeSoundSettings(payload, actions) {
  return useNativeMenu(payload, actions, soundSettingsBridge);
}

export function useNativeMenu(payload, actions, bridge = menuBridge) {
  const [listenerReady, setListenerReady] = useState(false);
  const [active, setActive] = useState(false);
  const currentActions = useRef(actions);
  useLayoutEffect(() => { currentActions.current = actions; }, [actions]);

  useEffect(() => {
    if (!supportsNativeMenu) return;
    let mounted = true;
    const listener = NativeMenu.addListener(bridge.event, ({id,value}) => {
      if (mounted && Object.hasOwn(currentActions.current, id)) currentActions.current[id]?.(value);
    });
    listener.then(() => { if (mounted) setListenerReady(true); }).catch(() => {});
    return () => {
      mounted = false;
      void listener.then(handle => handle.remove()).catch(() => {});
      void NativeMenu[bridge.hide]().catch(() => {});
    };
  }, [bridge]);

  const serialized = listenerReady && payload ? JSON.stringify(payload) : '';
  useLayoutEffect(() => {
    if (!listenerReady) return;
    if (!serialized) {
      setActive(false);
      void NativeMenu[bridge.hide]().catch(() => {});
      return;
    }
    let current = true;
    NativeMenu[bridge.update]({model: serialized}).then(result => {
      if (current) setActive(result.active === true);
    }).catch(() => {
      if (!current) return;
      setActive(false);
      void NativeMenu[bridge.hide]().catch(() => {});
    });
    return () => { current = false; };
  }, [bridge, listenerReady, serialized]);
  return active && Boolean(serialized);
}

export function useMenuPresence(open, disabled) {
  const [retained, setRetained] = useState(false);
  useLayoutEffect(() => {
    if (open) {
      setRetained(true);
      return;
    }
    if (!retained) return;
    if (disabled || !motionEnabled()) {
      setRetained(false);
      return;
    }
    const timeout = setTimeout(() => setRetained(false), 380);
    return () => clearTimeout(timeout);
  }, [disabled, open, retained]);
  return open || retained;
}

function menuSwipeDirection(dx, dy) {
  if (Math.abs(dx) < 72 || Math.abs(dx) < 1.5 * Math.abs(dy)) return null;
  return dx < 0 ? 'left' : 'right';
}

export function useMenuSwipe({ enabled, open, onOpen, onReturn }) {
  useEffect(() => {
    if (!enabled) return;
    let start;
    const dialog = '[role="dialog"][aria-modal="true"]:not([aria-hidden="true"]), dialog[open]';
    const controls = 'input, select, textarea, [contenteditable], [role="slider"], .lm-countdown-dial, .lm-swipe-ruler, [data-sg-scroll]';
    const cancel = () => { start = undefined; };
    function begin(event) {
      cancel();
      if (!matchMedia('(max-width: 760px) and (pointer: coarse)').matches && !Capacitor.isNativePlatform()) return;
      if (window.visualViewport?.scale > 1 || event.touches.length !== 1) return;
      const target = event.target;
      if (!(target instanceof Element) || target.closest(controls) || (!open && target.closest("button, a"))) return;
      const panel = target.closest('#lumora-main-menu');
      if (open ? !panel : (!target.closest('.lumora-workspace-shell') || document.querySelector(dialog))) return;
      const touch = event.touches[0];
      if (touch.clientX < 20 || touch.clientX > window.innerWidth - 20) return;
      start = touch;
    }
    function end(event) {
      const origin = start;
      cancel();
      const touch = event.changedTouches[0];
      if (!origin || !touch || event.touches.length || touch.identifier !== origin.identifier) return;
      const direction = menuSwipeDirection(touch.clientX - origin.clientX, touch.clientY - origin.clientY);
      if (!open && direction === 'left' && !document.querySelector(dialog)) onOpen();
      if (open && direction === 'right') onReturn();
    }
    document.addEventListener('touchstart', begin, { passive:true });
    document.addEventListener('touchend', end, { passive:true });
    document.addEventListener('touchcancel', cancel);
    return () => {
      document.removeEventListener('touchstart', begin);
      document.removeEventListener('touchend', end);
      document.removeEventListener('touchcancel', cancel);
    };
  }, [enabled, open, onOpen, onReturn]);
}

export function MenuGlyph({open}) {
  return <svg className="lm-menu-glyph" data-open={open} viewBox="0 0 24 24" width="22" height="22"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <path d="M5 12h14"/><path d="M5 12h14"/><path d="M5 12h14"/>
  </svg>;
}

export function SlidingGroup({className = '', children, ...props}) {
  const group = useRef(null);
  useLayoutEffect(() => {
    const root = group.current;
    const sync = () => {
      const selector = root.querySelector('[aria-pressed="true"]');
      if (!selector) return;
      root.style.setProperty('--lm-selection-x', selector.offsetLeft + 'px');
      root.style.setProperty('--lm-selection-y', selector.offsetTop + 'px');
      root.style.setProperty('--lm-selection-width', selector.offsetWidth + 'px');
      root.style.setProperty('--lm-selection-height', selector.offsetHeight + 'px');
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(root);
    for (const button of root.querySelectorAll('button')) observer.observe(button);
    return () => observer.disconnect();
  }, [children]);
  return <div {...props} ref={group} className={'lm-sliding-group ' + className}>
    <span aria-hidden="true" className="lm-sliding-selection"/>{children}
  </div>;
}

export function Disclosure({open, children, contentClassName = "", ...props}) {
  return <div {...props} className="lm-motion-disclosure" data-open={open} inert={!open ? '' : undefined} aria-hidden={!open}>
    <div className={"lm-motion-disclosure-inner " + contentClassName}>{children}</div>
  </div>;
}

export function moveFocusButton(event) {
  const button = event.currentTarget;
  if (event.pointerType !== 'mouse' || !window.matchMedia('(hover: hover) and (pointer: fine)').matches || !motionEnabled()) return;
  const rect = button.getBoundingClientRect();
  const x = (event.clientX - rect.x - rect.width / 2) / (rect.width / 2);
  const y = (event.clientY - rect.y - rect.height / 2) / (rect.height / 2);
  const scale = 6 / Math.max(1, Math.hypot(x, y));
  button.style.setProperty('--lm-magnet-x', x * scale + 'px');
  button.style.setProperty('--lm-magnet-y', y * scale + 'px');
}

export function resetFocusButton(event) {
  event.currentTarget.style.removeProperty('--lm-magnet-x');
  event.currentTarget.style.removeProperty('--lm-magnet-y');
}

export function CopyGlyph({copied}) {
  return <svg className="lm-copy-glyph" data-copied={copied} width="20" height="20" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 7 L5 15"/><path d="M5 15 L13 15"/><path d="M5 7h8v8m-4 0v4h10V9h-6"/>
  </svg>;
}

export function useTaskRowMotion() {
  const list = useRef(null);
  const before = useRef(null);
  function capture() {
    if (!motionEnabled()) return;
    before.current = new Map(Array.from(list.current?.children ?? [], row => [row.dataset.taskId, row.getBoundingClientRect().top]));
  }
  useLayoutEffect(() => {
    const previous = before.current;
    before.current = null;
    if (!previous || !motionEnabled()) return;
    for (const row of list.current?.children ?? []) {
      row.getAnimations().filter(animation => animation.id === 'planner-order').forEach(animation => animation.cancel());
      const offset = previous.get(row.dataset.taskId) - row.getBoundingClientRect().top;
      if (Math.abs(offset) < 1 || !Number.isFinite(offset)) continue;
      const animation = row.animate([{transform: 'translateY(' + offset + 'px)'}, {transform: 'none'}], {
        duration: 170, easing: 'ease-out',
      });
      animation.id = 'planner-order';
    }
  });
  return [list, capture];
}
