import {useEffect, useId, useRef, useState} from 'react';
import OnboardingProgress from './OnboardingProgress.jsx';
import './authScene.css';

export function AuthMethodIcon({method}) {
  if (method === 'google') return <img className="lumora-provider-icon" src="/auth/google-mark.svg" alt="" width="16" height="16"/>;
  if (method === 'apple') return <span className="lumora-provider-icon lumora-provider-apple" aria-hidden="true"/>;
  return <svg className="lumora-provider-icon" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <rect x="2.75" y="4.25" width="14.5" height="11.5" rx="2"/>
    <path d="m3.25 6 6.75 5 6.75-5" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>;
}

export function AuthScene({signup = false, title, logo, onBack, busy, onboarding, children, footer, className = ''}) {
  const heading = useRef(null);
  const titleId = useId();
  useEffect(() => {
    heading.current?.focus({preventScroll: true});
  }, [title]);

  return <main className={`lm-auth-scene ${className}`} data-intent={signup ? 'signup' : 'signin'} data-onboarding={onboarding || undefined} aria-labelledby={titleId}>
    {onboarding && <OnboardingProgress step={21}/>}
    {onBack && <button type="button" className="lm-auth-back" aria-label="Go back" disabled={busy} onClick={onBack}>←</button>}
    <div className="lm-auth-content">
      {logo && <img className="lm-auth-mark" src={logo} alt="" width="38" height="38"/>}
      <h1 ref={heading} id={titleId} tabIndex={-1}>{title}</h1>
      {children}
      {footer}
    </div>
  </main>;
}

export function PasswordField({label = 'Password', value, onChange, autoComplete, minimum, submitted, ...props}) {
  const [visible, setVisible] = useState(false);
  const [touched, setTouched] = useState(false);
  const field = useRef(null);
  const selection = useRef(null);
  const inputId = useId();
  const meetsMinimum = minimum && value.length >= minimum;
  const invalid = minimum && !meetsMinimum && (submitted || (touched && value.length > 0));

  function toggleVisibility() {
    if (document.activeElement === field.current) {
      selection.current = [field.current.selectionStart, field.current.selectionEnd];
    }
    setVisible(current => !current);
  }

  useEffect(() => {
    if (!value) setVisible(false);
  }, [value]);

  useEffect(() => {
    if (selection.current) {
      field.current?.setSelectionRange(...selection.current);
      selection.current = null;
    }
  }, [visible]);

  return <div className="lm-credential-field">
    <label htmlFor={inputId}>{label}</label>
    <div className="lm-password-input">
      <input {...props} ref={field} id={inputId} type={visible ? 'text' : 'password'}
        value={value} onChange={onChange} onBlur={() => setTouched(true)}
        autoComplete={autoComplete} autoCapitalize="none" spellCheck={false}
        aria-invalid={invalid || undefined} aria-describedby={minimum ? `${inputId}-requirement` : undefined}/>
      <button type="button" aria-controls={inputId} aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
        disabled={props.disabled || !value} onPointerDown={event => {
          if (document.activeElement === field.current) event.preventDefault();
        }} onClick={toggleVisibility}>{visible ? 'Hide' : 'Show'}</button>
    </div>
    {minimum && <p id={`${inputId}-requirement`} className="lm-password-requirement"
      data-met={Boolean(meetsMinimum)} data-invalid={Boolean(invalid)} aria-live="polite">
      {meetsMinimum ? '✓ ' : ''}{invalid ? `Use at least ${minimum} characters.` : `At least ${minimum} characters`}
    </p>}
  </div>;
}
