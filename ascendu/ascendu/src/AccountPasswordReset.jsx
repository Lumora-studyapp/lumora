import {useEffect, useRef, useState} from 'react';

export default function AccountPasswordReset({email = '', passwordLinked, onSend}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [remaining, setRemaining] = useState(0);
  const inFlight = useRef(false);
  const address = email.trim().toLowerCase();
  const available = passwordLinked && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)
    && !address.endsWith('.invalid');

  useEffect(() => {
    setMessage(null);
    setRemaining(0);
  }, [address, passwordLinked]);
  useEffect(() => {
    if (!remaining) return;
    const timer = setTimeout(() => setRemaining(value => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [remaining]);

  async function send(event) {
    event.preventDefault();
    if (!available || inFlight.current || remaining) return;
    inFlight.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const result = await onSend(address);
      if (result?.ok) {
        setMessage({ok:true, text:'If an account uses this email, a reset link has been sent. Check your inbox and spam folder.'});
        setRemaining(60);
      } else setMessage({ok:false, text:result?.error || 'We couldn’t send the link. Please try again.'});
    } catch {
      setMessage({ok:false, text:'We couldn’t connect. Check your connection and try again.'});
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <details className="lm-account-disclosure">
    <summary>Reset password by email</summary>
    {available ? <form className="lm-account-form" onSubmit={send} aria-busy={busy}>
      <p className="lm-account-reset-note">We’ll send a reset link to your account email. You don’t need your current password.</p>
      <p className="lm-account-reset-email"><span>Account email</span><strong>{address}</strong></p>
      {message && <p className="lm-settings-message" role={message.ok ? 'status' : 'alert'}>{message.text}</p>}
      <button className="lm-settings-primary" type="submit" disabled={busy || remaining > 0}>
        {busy ? 'Sending link…' : remaining ? `Resend link in ${remaining}s` : message?.ok ? 'Resend reset link' : 'Send reset link'}
      </button>
    </form> : <p className="lm-account-reset-note">{passwordLinked
      ? 'Your account needs a usable email for password reset. Contact Lumora support if you need help accessing your account.'
      : 'Use your linked Google or Apple account to sign in. To use email reset, add email and password sign-in above.'}
      {passwordLinked && <> <a href="mailto:lumora.studyapp@gmail.com?subject=Lumora%20account%20access">Contact support</a>.</>}
    </p>}
  </details>;
}
