import { useEffect, useRef, useState } from "react";
import { launchCall } from "./LaunchSafety.jsx";
import { auth } from "./firebase.js";
import { NativeApp, nativeNotificationsAvailable } from "./nativeNotifications.js";
import "./studyEncouragement.css";

export function useStudyEncouragement(uid) {
  const [inbox, setInbox] = useState(null);
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision(value => value + 1);

  useEffect(() => {
    if (!uid) return;
    let active = true;
    let pending = false;
    const load = async () => {
      if (pending || document.hidden || auth.currentUser?.uid !== uid) return;
      pending = true;
      const result = await launchCall("getStudyEncouragement");
      pending = false;
      if (active && auth.currentUser?.uid === uid) setInbox({ uid, ...result });
    };
    void load();
    const interval = window.setInterval(load, 30_000);
    const resume = nativeNotificationsAvailable ? NativeApp.addListener("appStateChange", ({ isActive }) => {
      if (isActive) void load();
    }) : null;
    document.addEventListener("visibilitychange", load);
    window.addEventListener("online", load);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", load);
      window.removeEventListener("online", load);
      void resume?.then(listener => listener.remove()).catch(() => {});
    };
  }, [uid, revision]);

  async function update(values) {
    if (!uid || auth.currentUser?.uid !== uid) return { ok: false, error: "Sign in again to update your inbox." };
    const result = await launchCall("updateStudyEncouragement", values);
    if (result.ok) refresh();
    return result;
  }

  return { inbox: inbox?.uid === uid ? inbox : null, update, refresh };
}

function EncouragementIcon({ kind }) {
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {kind === "praise"
      ? <path d="M3 8h18v5H3zM5 13v8h14v-8M12 8v13M12 8H8.5A2.5 2.5 0 1 1 11 5.5L12 8Zm0 0h3.5A2.5 2.5 0 1 0 13 5.5L12 8Z"/>
      : <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>}
  </svg>;
}

export function StudyEncouragementActions({ username, iconOnly = false, onNotice, send = launchCall }) {
  const [pending, setPending] = useState("");
  const [message, setMessage] = useState("");
  const submitting = useRef(false);

  async function encourage(kind) {
    if (submitting.current) return;
    submitting.current = true;
    setMessage("");
    setPending(kind);
    const result = await send("sendStudyEncouragement", { username, kind });
    submitting.current = false;
    setPending("");
    if (!result.ok) {
      setMessage(result.error);
      return;
    }
    const notice = kind === "praise"
      ? `Praise sent to ${username}. They can claim 10 coins in Inbox.`
      : `Nudge sent to ${username}.`;
    if (onNotice) onNotice(notice);
    else setMessage(notice);
  }

  return <div className="lm-encourage-controls">
    <div className="lm-encourage-buttons">
      <button type="button" className="lm-encourage-button"
        disabled={Boolean(pending)} aria-busy={pending === "praise" || undefined}
        aria-label={`Praise ${username}, send a 10-coin gift`}
        onClick={() => encourage("praise")}>
        <EncouragementIcon kind="praise"/>{!iconOnly && (pending === "praise" ? "Sending…" : "Praise")}
      </button>
      <button type="button" className="lm-encourage-button" aria-label={`Nudge ${username}`}
        disabled={Boolean(pending)} aria-busy={pending === "nudge" || undefined} onClick={() => encourage("nudge")}>
        <EncouragementIcon kind="nudge"/>{!iconOnly && (pending === "nudge" ? "Sending…" : "Nudge")}
      </button>
    </div>
    <div role="status" className="lm-encourage-result">{message}</div>
  </div>;
}

function messageText(message) {
  if (message.kind !== "praise") return `@${message.sender} sent a study nudge. Ready to get back to studying?`;
  if (!message.claimable) return `@${message.sender} praised your focus. You earned 150 coins!`;
  return `@${message.sender} sent you Praise. ${message.claimed ? "10 coins claimed." : "Claim your 10-coin gift in Inbox."}`;
}

export function StudyEncouragementBanner({ message, onOpen }) {
  return <aside className="lm-encourage-banner" aria-label="Study notification">
    <EncouragementIcon kind={message.kind}/>
    <span role="status">{messageText(message)}</span>
    <button type="button" className="lm-encourage-button" onClick={onOpen}>Inbox</button>
  </aside>;
}

export function StudyEncouragementInbox({ inbox, update, refresh, onProfile, onEnableAlerts }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [claimed, setClaimed] = useState([]);

  async function save(values) {
    setBusy(true);
    setError("");
    const result = await update(values);
    setBusy(false);
    if (!result.ok) setError(result.error);
    else if (values.claimId) setClaimed(ids => [...ids, values.claimId]);
  }

  return <section className="lm-encourage-inbox" aria-labelledby="study-inbox-title">
    <h2 id="study-inbox-title"><EncouragementIcon kind="nudge"/> Study inbox</h2>
    {inbox?.ok ? <div className="lm-encourage-inbox-body">
      {onEnableAlerts && <button type="button" className="lm-board-action" onClick={onEnableAlerts}>Enable device alerts</button>}
      {inbox.messages.length === 0 && <p>Praise and Nudges from friends will appear here.</p>}
      {inbox.messages.length > 0 && <ul>{inbox.messages.map(message => {
        const item = claimed.includes(message.id) ? { ...message, claimed: true } : message;
        const canClaim = item.claimable && !item.claimed;
        return <li key={item.id}>
          <p>{messageText(item)}</p>
          <div className="lm-board-actions">
            <button type="button" className="lm-board-action" onClick={() => onProfile(item.sender)}>View sender</button>
            {canClaim
              ? <button type="button" className="lm-encourage-button" disabled={busy} onClick={() => save({ claimId: item.id })}>
                  <EncouragementIcon kind="praise"/> Claim 10 coins
                </button>
              : <button type="button" className="lm-board-action" disabled={busy} onClick={() => save({ dismissId: item.id })}>Dismiss</button>}
          </div>
        </li>;
      })}</ul>}
      <p className="lm-board-sr-only" role="status">{claimed.length > 0 && `Claimed ${claimed.length * 10} coins in this visit.`}</p>
    </div> : inbox
      ? <button type="button" className="lm-board-action" onClick={refresh}>Retry loading inbox</button>
      : <p role="status">Loading inbox…</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
