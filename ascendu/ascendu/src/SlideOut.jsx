import {useLayoutEffect, useRef} from 'react';

const focusable = 'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), details > summary:first-of-type, iframe, [tabindex]:not([tabindex="-1"])';

export default function SlideOut({onDismiss, dismissDisabled, onKeyDown, className = '', children, ...props}) {
  const panel = useRef(null);
  useLayoutEffect(() => {
    const element = panel.current;
    const previous = document.activeElement;
    if (!element.contains(previous)) {
      (element.querySelector('.lumora-sheet-header button:not(:disabled)') || element).focus({preventScroll:true});
    }
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected && element.contains(document.activeElement)) {
        previous.focus({preventScroll:true});
      }
    };
  }, []);

  function handleKey(event) {
    // A nested dialog or picker owns its own keyboard interactions.
    if (event.target.closest('[role="dialog"], dialog') !== panel.current) return;
    onKeyDown?.(event);
    if (event.defaultPrevented || event.isPropagationStopped()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (!dismissDisabled) onDismiss();
    }
    if (event.key === 'Tab') {
      const items = [...panel.current.querySelectorAll(focusable)].filter(item => item.getClientRects().length);
      const boundary = event.shiftKey ? items[0] : items.at(-1);
      if (!boundary || event.target === boundary || event.target === panel.current) {
        event.preventDefault();
        (event.shiftKey ? items.at(-1) : items[0])?.focus();
      }
    }
  }

  return <section {...props} ref={panel} className={className} role="dialog" aria-modal="true"
    tabIndex={-1} onKeyDown={handleKey} onClick={event=>event.stopPropagation()}>
    {children}
  </section>;
}
