import {useLayoutEffect, useRef} from 'react';
import {createOnboardingNavigator} from './onboardingMotion.js';

export function useOnboardingMotion({step, setStep, disabled, identity, ready}) {
  const ref = useRef(null);
  const environment = useRef(null);
  const entrance = useRef(null);
  const direction = useRef(1);
  const visited = useRef(new Set());
  const previous = useRef({step: 0, identity});
  const navigator = useRef(null);
  const revision = useRef(0);
  if (environment.current && (environment.current.step !== step || environment.current.identity !== identity)) revision.current++;
  const renderRevision = revision.current;
  environment.current = {step, setStep, disabled, identity};

  if (!navigator.current) navigator.current = createOnboardingNavigator({
    getStep: () => environment.current.step,
    commit: next => environment.current.setStep(next),
    animateExit: next => {
      entrance.current?.cancel();
      const current = environment.current;
      const rtl = ref.current && getComputedStyle(ref.current).direction === 'rtl';
      direction.current = (next < current.step ? -1 : 1) * (rtl ? -1 : 1);
      if (current.disabled || !current.step || !ref.current?.animate) return null;
      return ref.current.animate([
        {opacity: 1, transform: 'translateX(0)'},
        {opacity: .18, transform: next ? `translateX(${-6 * direction.current}px)` : 'translateX(0)'},
      ], {duration: 65, easing: 'ease-in', fill: 'forwards'});
    },
  });

  useLayoutEffect(() => {
    if (!ready) return;
    const changed = previous.current.step !== step || previous.current.identity !== identity;
    const leaving = previous.current.step > 0 && step === 0 && previous.current.identity === identity;
    if (!step || previous.current.identity !== identity) visited.current.clear();
    if (changed) navigator.current.cancel();
    else if (disabled) navigator.current.flush();
    previous.current = {step, identity};
    entrance.current?.cancel();
    const node = ref.current;
    if (!node) return;
    if (step && changed) {
      node.dataset.firstVisit = String(!visited.current.has(step));
      visited.current.add(step);
      window.scrollTo(0, 0);
      const heading = node.querySelector('h1, h2, h3');
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus({preventScroll: true});
      }
    }
    if (!disabled && (step || leaving) && node.animate) {
      entrance.current = node.animate([
        {opacity: 0, transform: leaving ? 'translateY(6px)' : `translateX(${16 * direction.current}px)`},
        {opacity: 1, transform: 'translate(0, 0)'},
      ], {duration: 220, easing: 'cubic-bezier(.2,.75,.25,1)'});
    }
    return () => entrance.current?.cancel();
  }, [step, identity, disabled, ready]);

  useLayoutEffect(() => () => navigator.current.cancel(), []);

  return {
    ref,
    navigate: next => navigator.current.navigate(next),
    // A completed async save must not reopen onboarding after Exit or an account change.
    isCurrentStep: (expected, owner) => revision.current === renderRevision && environment.current.identity === owner && navigator.current.target === expected,
  };
}
