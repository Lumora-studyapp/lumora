import OnboardingProgress from './OnboardingProgress.jsx';
import PrivacyPolicyLink from './PrivacyPolicyLink.jsx';
import { MIN_STUDY_AGE_NOTICE, meetsStudyAge } from './studyAge.js';
import { ageConfirmation } from './AnalyticsConsent.jsx';
import { report } from './analytics.js';
import { accountRequest } from "./accountApi.js";
import AgeRuler from "./AgeRuler.jsx";
import { createSoundEffects } from "./soundEffects.js";
import { useEffect, useRef, useState } from "react";
import { collection, doc, getDocFromServer, onSnapshot, query, where } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { auth, db, functions } from "./firebase.js";
import { deletionPath, isNativeApp } from "./accountDeletion.js";
import "./launchSafety.css";

const LAUNCH_SERVICES_ENABLED = import.meta.env.VITE_LUMORA_LAUNCH_FUNCTIONS === "true";
export const STUDY_SAVING_ENABLED = import.meta.env.VITE_LUMORA_SESSION_SAVING === "true" || LAUNCH_SERVICES_ENABLED;
const studyCallables = new Set(["saveLaunchSession","editLaunchSession"]);
const walletCallables = new Set(["updateLaunchWallet","claimLaunchGroupReward"]);
export const GROUP_LABELS = ["Study Circle", "Focus Club", "Study Crew", "Revision Team"];
export const communityTermsPath = () => isNativeApp() ? "/?community-rules" : "/community-rules";

const accountBoardCalls = new Set(["acceptCommunityTerms", "getLaunchGlobalBoard", "setLaunchGlobalRanking",
  "getLaunchFriends", "getLaunchFriendBoard", "respondLaunchFriendRequest", "sendLaunchFriendRequest", "getLaunchGroups", "getLaunchGroupBoard", "updateLaunchGroup", "launchUserSafety"]);

export async function launchCall(name, data = {}) {
  try {
    if ((studyCallables.has(name) && !STUDY_SAVING_ENABLED) ||
        (walletCallables.has(name) && !LAUNCH_SERVICES_ENABLED)) {
      return {ok:false,error:"This feature is temporarily unavailable."};
    }
    if (accountBoardCalls.has(name)) {
      try {
        return await accountRequest(auth.currentUser, name, data);
      } catch (error) {
        // Older API deployments do not recognize the new account actions yet.
        if (error.status !== 400 || error.message !== "Unknown account action.") throw error;
      }
    }
    return (await httpsCallable(functions, name)(data)).data;
  } catch (error) {
    if(!['functions/invalid-argument','functions/failed-precondition','functions/permission-denied'].includes(error?.code) && !(error.status<500))
      report('sync_failed',{source:accountBoardCalls.has(name)?'community':walletCallables.has(name)?'wallet':'study'});
    return { ok: false, code:error?.code, reason:error?.details?.reason, error: error?.code === "functions/internal" || !error?.message
      ? "Lumora couldn’t complete that request. Try again." : error.message };
  }
}

export function OnboardingAgeStep({ onVerified, onContinue, onBack, initialAge=null, initialError="", motionDisabled, studySetup=false }) {
  const [age, setAge] = useState(initialAge);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [sounds] = useState(createSoundEffects);
  const submitting = useRef(false);
  const heading = useRef(null);
  useEffect(() => {
    heading.current?.focus({preventScroll:true});
    return () => sounds.close();
  }, [sounds]);

  async function submit(event) {
    event.preventDefault();
    if (age === null || submitting.current) return;
    if (!meetsStudyAge(age)) {
      setError("You can’t continue with the age you selected.");
      return;
    }
    if (onContinue) { onContinue(age); return; }
    submitting.current = true;
    setBusy(true);
    setError("");
    const owner = auth.currentUser;
    try {
      await accountRequest(owner, "confirmAge", ageConfirmation(age));
      if (auth.currentUser?.uid === owner?.uid) onVerified();
    } catch (failure) {
      if (auth.currentUser?.uid === owner?.uid) setError(failure.message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return <main className="lm-age-screen" data-study-setup={studySetup || undefined} data-motion={motionDisabled?"off":"on"}>
    <form className="lm-age-form" onSubmit={submit} aria-labelledby="lumora-age-title">
      {studySetup&&onBack&&<OnboardingProgress step={2}/>}
      <header>
        {onBack&&<button type="button" className="lm-picker-back" onClick={onBack}>Back</button>}
        <h1 ref={heading} tabIndex={-1} id="lumora-age-title">How old are you?</h1>
        <p id="lumora-age-notice">{MIN_STUDY_AGE_NOTICE}</p>
      </header>
      <AgeRuler age={age} disabled={busy} describedBy="lumora-age-notice" onChange={next=>{setAge(next);setError("");}}
        onStart={()=>sounds.unlock()} onTick={()=>sounds.tick()}/>
      {error&&<p className="lm-age-note" role="alert">{error}</p>}
      <footer>
        <button type="submit" className="lm-age-continue" disabled={age===null||busy} aria-busy={busy}>
          {busy?"Checking…":"Continue"}
        </button>
        <nav className="lm-age-actions" aria-label="Account options">
          <PrivacyPolicyLink/>
          <a href={deletionPath()}>Delete account</a>
          <a href="mailto:lumora.studyapp@gmail.com">Support</a>
        </nav>
      </footer>
    </form>
  </main>;
}

export function CommunityRules() {
  return <main className="launch-page"><article className="launch-card">
    <h1>Lumora community rules</h1>
    <p>Keep study groups welcoming. Harassment, threats, bullying, hate, sexual content, impersonation, spam and sharing someone’s private information are prohibited.</p>
    <p>Choose a username that does not expose your real name, school, or contact details. Share group and friend codes with people you know.</p>
    <p>Use Report or Block in Friends or a private group’s member list. Lumora may restrict community access after reviewing a report.</p>
    <a href="mailto:lumora.studyapp@gmail.com">Contact Lumora support</a>
    <PrivacyPolicyLink/>
    <a href="/">Return to Lumora</a>
  </article></main>;
}

export function CommunityAccess({ children, visible }) {
  const [record, setRecord] = useState(null);
  const [readError, setReadError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const uid = auth.currentUser?.uid;
  const account = record?.uid === uid ? record.account : null;
  const reload = () => setRetry(value => value + 1);

  useEffect(() => {
    if (!visible || !uid) return;
    const user = auth.currentUser;
    let active = true;
    let unsubscribe;
    setReadError("");

    function showAccount(settings) {
      if (!active || auth.currentUser?.uid !== uid) return;
      setRecord({ uid, account: settings });
      setReadError("");
    }

    function showReadError(error) {
      if (!active || auth.currentUser?.uid !== uid) return;
      console.warn("Lumora community settings lookup failed", error?.code || error?.status);
      setReadError("Community settings could not be loaded.");
    }

    async function readAccount() {
      const result = await accountRequest(user, "status", { includeCommunity: true });
      if (!result.eligible || !result.username) {
        throw Object.assign(new Error("Account setup required."), { status: 403 });
      }
      if (!result.community) throw new Error("Community settings unavailable in the account response.");
      showAccount(result.community);
    }

    const accountDoc = doc(db, "launch_accounts", uid);
    function readSnapshot(snapshot) {
      if (!snapshot.exists()) {
        showReadError(new Error("Missing community account."));
        return;
      }
      showAccount(snapshot.data());
    }

    if (isNativeApp()) {
      // Use the same authenticated HTTPS transport as native sign-in.
      // Keep the direct read for builds served by an older account endpoint.
      void readAccount().catch(error => {
        if (!active || auth.currentUser?.uid !== uid) return;
        if ([401, 403, 409].includes(error.status)) return showReadError(error);
        return getDocFromServer(accountDoc).then(readSnapshot, showReadError);
      });
    } else {
      unsubscribe = onSnapshot(accountDoc, { includeMetadataChanges: true }, snapshot => {
        if (!snapshot.metadata.fromCache) readSnapshot(snapshot);
      }, () => void readAccount().catch(showReadError));
    }
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [uid, visible, retry]);

  async function accept() {
    setBusy(true);
    setError("");
    const result = await launchCall("acceptCommunityTerms", { version: 1 });
    if (result.ok) reload();
    else setError(result.error);
    setBusy(false);
  }

  if (readError) return <div className="launch-controls"><p role="alert">{readError}</p><button type="button" onClick={reload}>Retry</button></div>;
  if (!account) return <p role="status">Loading community settings…</p>;
  if (account.communitySuspended) return <p role="status">Community access is suspended. <a href="mailto:lumora.studyapp@gmail.com">Contact support</a></p>;
  if (account.termsVersion === 1) return children(account, reload);
  return <div className="launch-controls">
    <h2>Friends and study groups</h2>
    <p>Read the <a href={communityTermsPath()} target="_blank" rel="noreferrer">community rules</a> before joining.</p>
    {error && <p role="alert">{error}</p>}
    <button type="button" onClick={accept} disabled={busy}>{busy ? "Saving…" : "Agree and continue"}</button>
  </div>;
}

export function UserSafety({ username, groupId, source, onBlock }) {
  const [mode, setMode] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);
  const reportButton = useRef(null);
  const blockButton = useRef(null);
  const firstControl = useRef(null);
  const previousMode = useRef("");

  useEffect(() => {
    if (mode) firstControl.current?.focus();
    else if (previousMode.current === "report") reportButton.current?.focus();
    else if (previousMode.current === "block") blockButton.current?.focus();
    previousMode.current = mode;
  }, [mode]);

  function begin(action) {
    setStatus(null);
    setReason("");
    setMode(action);
  }

  async function send(event) {
    event.preventDefault();
    if (busy || !mode || (mode === "report" && !reason)) return;
    setBusy(true);
    setStatus(null);
    const result = await launchCall("launchUserSafety", {
      username, action:mode,
      ...(groupId ? {groupId} : {}),
      ...(source ? {source} : {}),
      ...(mode === "report" ? {reason} : {}),
    });
    setBusy(false);
    if (!result.ok) {
      setStatus({message:result.error, error:true});
      return;
    }
    setMode("");
    setStatus({message:mode === "report" ? "Report sent for review." : "User blocked."});
    if (mode === "block") onBlock?.();
  }

  return <div className="launch-user-safety">
    {mode ? <form className="lm-safety-form" onSubmit={send} aria-label={mode === "report" ? `Report ${username}` : `Block ${username}`}>
      {mode === "report" ? <label>Reason for reporting
        <select ref={firstControl} value={reason} onChange={event => setReason(event.target.value)} disabled={busy} required>
          <option value="" disabled>Choose a reason</option>
          <option value="harassment">Harassment or bullying</option>
          <option value="inappropriate">Inappropriate behaviour or username</option>
          <option value="other">Other safety issue</option>
        </select>
      </label> : <div className="lm-safety-block" ref={firstControl} tabIndex={-1}>
        <strong>Block {username}?</strong>
        <p>This removes any friendship and prevents new friend requests between you.</p>
      </div>}
      <div className="lm-safety-actions">
        <button type="button" onClick={() => setMode("")} disabled={busy}>Cancel</button>
        <button className={mode === "block" ? "lm-safety-danger" : "lm-safety-primary"}
          type="submit" disabled={busy || (mode === "report" && !reason)}>
          {busy ? "Saving…" : mode === "report" ? "Send report" : "Block user"}
        </button>
      </div>
    </form> : <div className="lm-safety-actions">
      <button ref={reportButton} type="button" onClick={() => begin("report")} aria-label={`Report ${username}`}>Report</button>
      <button ref={blockButton} type="button" onClick={() => begin("block")} aria-label={`Block ${username}`}>Block</button>
    </div>}
    {status && <p className="lm-safety-message" role={status.error ? "alert" : "status"}>{status.message}</p>}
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
