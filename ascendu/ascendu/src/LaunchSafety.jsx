import { accountRequest } from "./accountApi.js";
import { useEffect, useState } from "react";
import { collection, doc, onSnapshot, query, where } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { auth, db, functions } from "./firebase.js";
import { deletionPath, isNativeApp } from "./accountDeletion.js";
import "./launchSafety.css";

export const LAUNCH_SERVICES_ENABLED = import.meta.env.VITE_LUMORA_LAUNCH_FUNCTIONS === "true";
export const GROUP_LABELS = ["Study Circle", "Focus Club", "Study Crew", "Revision Team"];
export const privacyPath = () => isNativeApp() ? "/?privacy-policy" : "/privacy";
export const communityTermsPath = () => isNativeApp() ? "/?community-rules" : "/community-rules";

export function eligibleBirthDate(value, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const date = new Date(value + "T00:00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;
  return value >= "1900-01-01" && value <= String(now.getUTCFullYear() - 13).padStart(4, "0") + now.toISOString().slice(4, 10);
}

export async function launchCall(name, data = {}) {
  try {
    if (!LAUNCH_SERVICES_ENABLED) return {ok:false,error:"This feature is temporarily unavailable."};
    return (await httpsCallable(functions, name)(data)).data;
  } catch (error) {
    return { ok: false, code:error?.code, reason:error?.details?.reason, error: error?.code === "functions/internal" || !error?.message
      ? "Lumora couldn’t complete that request. Try again." : error.message };
  }
}

export function AgeField({ value, onChange }) {
  return <label className="launch-age-field">
    Date of birth
    <input type="date" autoComplete="off" value={value} onChange={event => onChange(event.target.value)} />
    <small>Lumora uses this to check eligibility and saves only the result.</small>
  </label>;
}

export function AccountAgeGate({ onVerified, onSignOut }) {
  const [birthDate, setBirthDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (!eligibleBirthDate(birthDate)) {
      setBirthDate("");
      setError("This account cannot continue. You can still request account deletion or contact support.");
      return;
    }
    setBusy(true);
    setError("");
    const result = await accountRequest(auth.currentUser, "confirmAge", { birthDate }).catch(error => ({ok:false,error:error.message}));
    setBirthDate("");
    if (result.ok) onVerified();
    else setError(result.error);
    setBusy(false);
  }

  return <main className="launch-page launch-age-page"><form className="launch-card launch-age-card" onSubmit={submit}>
    <h1>Check account eligibility</h1>
    <AgeField value={birthDate} onChange={setBirthDate} />
    {error && <p role="alert">{error}</p>}
    <button type="submit" className="launch-age-continue" disabled={!birthDate || busy}>{busy ? "Checking…" : "Continue"}</button>
    <nav className="launch-legal" aria-label="Account options">
      <a href={privacyPath()}>Privacy policy</a>
      <a href={deletionPath()}>Delete account</a>
      <a href="mailto:lumora.studyapp@gmail.com">Support</a>
    </nav>
    <button type="button" className="launch-age-signout" onClick={onSignOut}>Sign out</button>
  </form></main>;
}

export function CommunityRules() {
  return <main className="launch-page"><article className="launch-card">
    <h1>Lumora community rules</h1>
    <p>Keep study groups welcoming. Harassment, threats, bullying, hate, sexual content, impersonation, spam and sharing someone’s private information are prohibited.</p>
    <p>Choose a username that does not expose your real name, school, or contact details. Share group and friend codes with people you know.</p>
    <p>Use Report or Block in Friends or a private group’s member list. Lumora may restrict community access after reviewing a report.</p>
    <a href="mailto:lumora.studyapp@gmail.com">Contact Lumora support</a>
    <a href={privacyPath()}>Privacy policy</a>
    <a href="/">Return to Lumora</a>
  </article></main>;
}

export function CommunityAccess({ children }) {
  const [account, setAccount] = useState(null);
  const [readError, setReadError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const uid = auth.currentUser?.uid;

  useEffect(() => {
    if (!uid || !LAUNCH_SERVICES_ENABLED) return;
    return onSnapshot(doc(db, "launch_accounts", uid), snapshot => {
      setAccount(snapshot.data() || {});
      setReadError("");
    }, () => setReadError("Community settings could not be loaded."));
  }, [uid, retry]);

  async function accept() {
    setBusy(true);
    setError("");
    const result = await launchCall("acceptCommunityTerms", { version: 1 });
    if (!result.ok) setError(result.error);
    setBusy(false);
  }

  if (!LAUNCH_SERVICES_ENABLED) return <p role="status">Friends and study groups are temporarily unavailable.</p>;
  if (readError) return <div className="launch-controls"><p role="alert">{readError}</p><button type="button" onClick={() => setRetry(value => value + 1)}>Retry</button></div>;
  if (!account) return <p role="status">Loading community settings…</p>;
  if (account.communitySuspended) return <p role="status">Community access is suspended. <a href="mailto:lumora.studyapp@gmail.com">Contact support</a></p>;
  if (account.termsVersion === 1) return children(account);
  return <div className="launch-controls">
    <h2>Friends and study groups</h2>
    <p>Read the <a href={communityTermsPath()} target="_blank" rel="noreferrer">community rules</a> before joining.</p>
    {error && <p role="alert">{error}</p>}
    <button type="button" onClick={accept} disabled={busy}>{busy ? "Saving…" : "Agree and continue"}</button>
  </div>;
}

export function UserSafety({ username, groupId, onBlock }) {
  const [mode, setMode] = useState("");
  const [reason, setReason] = useState("harassment");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function send() {
    setBusy(true);
    const action = mode;
    const result = await launchCall("launchUserSafety", { username, ...(groupId ? { groupId } : {}), action, reason });
    setBusy(false);
    if (!result.ok) { setStatus(result.error); return; }
    setMode("");
    setStatus(action === "report" ? "Report sent for review." : "User blocked.");
    if (action === "block") onBlock?.();
  }

  return <div className="launch-user-safety">
    {!mode && <><button type="button" onClick={() => setMode("report")} aria-label={`Report ${username}`}>Report</button>
      <button type="button" onClick={() => setMode("block")} aria-label={`Block ${username}`}>Block</button></>}
    {mode === "report" && <label>Reason <select value={reason} onChange={event => setReason(event.target.value)}>
      <option value="harassment">Harassment or bullying</option><option value="inappropriate">Inappropriate behaviour or username</option><option value="other">Other safety issue</option>
    </select></label>}
    {mode === "block" && <span>Block {username}?</span>}
    {mode && <><button type="button" onClick={send} disabled={busy}>{mode === "report" ? "Send report" : "Confirm block"}</button>
      <button type="button" onClick={() => setMode("")} disabled={busy}>Cancel</button></>}
    {status && <small role="status">{status}</small>}
  </div>;
}

export function ModerationQueue() {
  const [reports, setReports] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [allowed, setAllowed] = useState(false);
  const uid = auth.currentUser?.uid;
  useEffect(() => uid ? onSnapshot(doc(db, "roles", uid), snap => setAllowed(snap.data()?.communityModerator === true), () => setAllowed(false)) : undefined, [uid]);
  useEffect(() => {
    if (!allowed) return;
    return onSnapshot(query(collection(db, "launch_reports"), where("status", "==", "open")),
      snapshot => setReports(snapshot.docs.map(item => ({ id: item.id, ...item.data() }))),
      () => setError("The moderation queue could not be loaded."));
  }, [allowed]);
  if (!allowed) return null;

  async function review(id, action) {
    setBusy(true);
    setError("");
    const result = await launchCall("reviewLaunchReport", { id, action });
    if (!result.ok) setError(result.error);
    setBusy(false);
  }
  return <section className="launch-controls">
    <h2>Community reports</h2>
    {error && <p role="alert">{error}</p>}
    {!reports && <p role="status">Loading reports…</p>}
    {reports?.length === 0 && <p>No open reports.</p>}
    {reports?.map(report => <div key={report.id} className="launch-report">
      <span>{report.reason} · {new Date(report.createdAt).toLocaleString()}</span>
      <code>{report.targetUid}</code>
      <button type="button" disabled={busy} onClick={() => review(report.id, "dismiss")}>Dismiss</button>
      <button type="button" disabled={busy} onClick={() => {
        if (window.confirm("Suspend this account’s community access?")) void review(report.id, "suspend");
      }}>Suspend community access</button>
    </div>)}
  </section>;
}
