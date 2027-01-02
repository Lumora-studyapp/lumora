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
      ? <path d="m12 3 2.4 5.4 5.9.6-4.4 4 1.2 5.8-5.1-3-5.1 3 1.2-5.8-4.4-4 5.9-.6L12 3Z"/>
      : <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>}
  </svg>;
}

export function StudyEncouragementActions({ username, live, onNotice, send = launchCall }) {
  const [pending, setPending] = useState("");
  const [message, setMessage] = useState("");
  const submitting = useRef(false);

  async function encourage(kind) {
    if (submitting.current) return;
    if (kind === "praise" && !live) {
      const notice = "You can send Praise when your friend is studying live.";
      if (onNotice) onNotice(notice);
      else setMessage(notice);
      return;
    }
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
    if (kind === "nudge") {
      const notice = `Nudge sent to ${username}.`;
      if (onNotice) onNotice(notice);
      else setMessage(notice);
      return;
    }
    setMessage(`Praise sent. ${username} received ${result.coinsAwarded} coins.`);
  }

  return <div className="lm-encourage-controls">
    <div className="lm-encourage-buttons">
      <button type="button" className="lm-encourage-button"
        data-unavailable={!live || undefined} disabled={Boolean(pending)}
        aria-label={live ? `Praise ${username}, give 150 coins at no cost` : `Praise ${username}, available during live study`}
        onClick={() => encourage("praise")}>
        <EncouragementIcon kind="praise"/>{pending === "praise" ? "Sending…" : "Praise"}
      </button>
      <button type="button" className="lm-encourage-button" aria-label={`Nudge ${username}`}
        disabled={Boolean(pending)} onClick={() => encourage("nudge")}>
        <EncouragementIcon kind="nudge"/>{pending === "nudge" ? "Sending…" : "Nudge"}
      </button>
    </div>
    <div role="status" className="lm-encourage-result">{message}</div>
  </div>;
}

function messageText(message) {
  return message.kind === "praise"
    ? `@${message.sender} praised your focus. You earned 150 coins!`
    : `@${message.sender} sent a study nudge. Ready to get back to studying?`;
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

  async function save(values) {
    setBusy(true);
    setError("");
    const result = await update(values);
    setBusy(false);
    if (!result.ok) setError(result.error);
  }

  return <section className="lm-encourage-inbox" aria-labelledby="study-inbox-title">
    <h2 id="study-inbox-title"><EncouragementIcon kind="nudge"/> Study inbox</h2>
    {inbox?.ok ? <div className="lm-encourage-inbox-body">
      {onEnableAlerts && <button type="button" className="lm-board-action" onClick={onEnableAlerts}>Enable device alerts</button>}
      {inbox.messages.length === 0 && <p>Praise and Nudges from friends will appear here.</p>}
      {inbox.messages.length > 0 && <ul>{inbox.messages.map(message => <li key={message.id}>
        <p>{messageText(message)}</p>
        <div className="lm-board-actions">
          <button type="button" className="lm-board-action" onClick={() => onProfile(message.sender)}>View sender</button>
          <button type="button" className="lm-board-action" disabled={busy} onClick={() => save({ dismissId: message.id })}>Dismiss</button>
        </div>
      </li>)}</ul>}
    </div> : inbox
      ? <button type="button" className="lm-board-action" onClick={refresh}>Retry loading inbox</button>
      : <p role="status">Loading inbox…</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
