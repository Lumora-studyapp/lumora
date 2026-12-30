import {useEffect, useId, useRef, useState} from 'react';
import {AuthMethodIcon, AuthScene} from './AuthScene.jsx';

export default function PasswordResetScreen({initialEmail = '', onSend, onBack, logo, footer}) {
  const [email, setEmail] = useState(initialEmail.includes('@') ? initialEmail : '');
  const [sentTo, setSentTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const inFlight = useRef(false);
  const input = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!remaining) return;
    const timer = setTimeout(() => setRemaining(value => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [remaining]);

  async function send(event) {
    event.preventDefault();
    if (inFlight.current || (sentTo && remaining)) return;
    const address = (sentTo || email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || address.length > 254) {
      setInvalid(true);
      setError('Enter a valid email address.');
      input.current?.focus();
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError('');
    setInvalid(false);
    try {
      const result = await onSend(address);
      if (!result?.ok) {
        setError(result?.error || 'We couldn’t send the link. Please try again.');
        return;
      }
      setSentTo(address);
      setRemaining(60);
    } catch {
      setError('We couldn’t connect. Check your connection and try again.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <AuthScene className="lm-reset-scene" title={sentTo ? 'Check your email' : 'Reset password'}
    logo={logo} onBack={onBack} busy={busy} footer={footer}>
    {sentTo ? <div className="lm-reset-confirmation">
      <div className="lm-reset-mail" aria-hidden="true"><AuthMethodIcon method="email"/></div>
      <div className="lm-reset-message" role="status">
        <p className="lm-auth-help">If an account exists for <strong className="lm-reset-address">{sentTo}</strong> you’ll receive a password-reset link.</p>
        <p className="lm-auth-help">Check your inbox and spam folder.</p>
      </div>
      <button type="button" className="lm-auth-option is-primary" onClick={onBack} disabled={busy}>Back to sign in</button>
      <form onSubmit={send} aria-busy={busy}>
        <button type="submit" className="lm-auth-text-action" disabled={busy || remaining > 0}>
          {busy ? 'Sending…' : remaining ? `Resend link in ${remaining}s` : 'Resend reset link'}
        </button>
      </form>
      {error && <p className="lm-auth-alert" role="alert">{error}</p>}
      <button type="button" className="lm-auth-text-action" disabled={busy} onClick={() => {
        setSentTo(''); setError(''); setInvalid(false);
      }}>Try a different email</button>
    </div> : <form className="lm-auth-form lm-reset-form" onSubmit={send} noValidate aria-busy={busy}>
      <p className="lm-auth-help" id={`${id}-hint`}>Enter your account email. We’ll send you a link to choose a new password.</p>
      <div className="lm-credential-field">
        <label htmlFor={`${id}-email`}>Email address</label>
        <input ref={input} id={`${id}-email`} type="email" name="email" autoComplete="email" inputMode="email"
          placeholder="you@example.com" value={email} required disabled={busy} maxLength={254}
          autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={invalid || undefined}
          aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`}
          onChange={event => {setEmail(event.target.value); setError(''); setInvalid(false);}}/>
      </div>
      {error && <p id={`${id}-error`} className="lm-auth-alert" role="alert">{error}</p>}
      <button type="submit" className="lm-auth-option is-primary" disabled={busy}>{busy ? 'Sending link…' : 'Send reset link'}</button>
      <button type="button" className="lm-auth-text-action lm-reset-back" onClick={onBack} disabled={busy}>Back to sign in</button>
    </form>}
    <details className="lm-reset-help">
      <summary>Can’t access your email?</summary>
      <p>Try your linked Google or Apple sign-in. If you still need help, <a href="mailto:lumora.studyapp@gmail.com?subject=Lumora%20account%20access">contact Lumora support</a>.</p>
    </details>
  </AuthScene>;
}
