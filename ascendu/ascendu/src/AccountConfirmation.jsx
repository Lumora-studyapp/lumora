import { useEffect, useId, useRef, useState } from "react";
import "./accountConfirmation.css";

export function AccountConfirmation({
  title, description, cancelLabel, confirmLabel, pendingLabel = "Please wait…",
  destructive = false, onCancel, onConfirm, children, formatError,
}) {
  const dialog = useRef(null);
  const stay = useRef(null);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const modal = dialog.current;
    const previous = document.activeElement;
    modal.showModal();
    stay.current.focus();
    return () => {
      modal.close();
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  async function confirm(event) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await onConfirm();
    } catch (failure) {
      pending.current = false;
      setBusy(false);
      setError(formatError ? formatError(failure) : "Something went wrong. Please try again.");
    }
  }

  return (
    <dialog
      ref={dialog}
      className="lumora-confirmation"
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={event => {
        event.preventDefault();
        if (!pending.current) onCancel();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      <p id={descriptionId}>{description}</p>
      <form className="lumora-confirmation-form" onSubmit={confirm} aria-busy={busy}>
        {children && <fieldset disabled={busy} className="lumora-confirmation-fields">{children}</fieldset>}
        {error && <p className="lumora-confirmation-error" role="alert">{error}</p>}
        <div className="lumora-confirmation-actions">
          <button ref={stay} type="button" disabled={busy} onClick={onCancel}>{cancelLabel}</button>
          <button
            className={destructive ? "lumora-confirmation-danger" : "lumora-confirmation-primary"}
            type="submit"
            disabled={busy}
          >
            {busy ? pendingLabel : confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function SignOutConfirmation({ onCancel, onConfirm, hasPendingStudy = false }) {
  return (
    <AccountConfirmation
      title="Sign out of Lumora?"
      description={hasPendingStudy
        ? "Sessions waiting to sync will stay on this device. Sign back in here to retry sync."
        : "You can sign back in anytime to return to Lumora."}
      cancelLabel="Stay signed in"
      confirmLabel="Sign out"
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
