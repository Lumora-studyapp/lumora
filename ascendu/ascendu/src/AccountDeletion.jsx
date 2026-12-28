import { useEffect, useRef, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { AccountConfirmation, SignOutConfirmation } from "./AccountConfirmation.jsx";
import { auth, isIOSWebView } from "./firebase.js";
import { iosAppleSignInEnabled } from "./iosAppleAuth.js";
import {
  clearDeletionReceipt, deletionPath, finishLocalDeletion, getDeletionStatus, getDeletionProgress, hasPrivacyRole, isNativeApp,
  publicDeletionUrl, readPendingDeletion, readReceipt, receiptUrl, signInForDeletion, signInWithDeletionProvider,
  submitDeletion, submitVerifiedDeletion, verifyDeletionIdentity, watchDeletionLock,
} from "./accountDeletion.js";
import PrivacyPolicyLink from "./PrivacyPolicyLink.jsx";
import "./accountDeletion.css";

const supportLink = "mailto:lumora.studyapp@gmail.com?subject=Lumora%20account%20deletion%20request&body=Please%20help%20me%20request%20deletion%20of%20my%20Lumora%20account.%0A%0ALumora%20username%20or%20registered%20email%3A%20";
const appleHelp = "https://support.apple.com/en-us/102571";
const providerLabels = { password: "Password", "google.com": "Google", "apple.com": "Apple" };

function DeleteAccountConfirmation({ providers, onCancel, onDelete }) {
  const [provider, setProvider] = useState(providers[0]);
  const [password, setPassword] = useState("");
  const method = providers.includes(provider) ? provider : providers[0];
  return <AccountConfirmation
    title="Delete your account?"
    description="Your account, study history, and other Lumora data will be permanently removed. Verify your sign-in to continue."
    cancelLabel="Keep account"
    confirmLabel="Verify and delete"
    pendingLabel="Verifying…"
    destructive
    formatError={errorMessage}
    onCancel={onCancel}
    onConfirm={() => onDelete(method, password)}>
    {providers.length > 1 && <>
      <label htmlFor="deletion-provider">Verify with</label>
      <select id="deletion-provider" value={method} onChange={event => { setProvider(event.target.value); setPassword(""); }}>
        {providers.map(kind => <option key={kind} value={kind}>{providerLabels[kind]}</option>)}
      </select>
    </>}
    {method === "password" ? <>
      <label htmlFor="deletion-password">Current password</label>
      <input id="deletion-password" type="password" autoComplete="current-password" required value={password}
        onChange={event => setPassword(event.target.value)} />
    </> : <p>Lumora will open {providerLabels[method]} to verify this account.</p>}
  </AccountConfirmation>;
}

function isPageNavigation(event) {
  return event.button === 0 && !event.defaultPrevented &&
    !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

export function DeleteAccountLink({ asButton = false, ...props }) {
  function openDeletion(event) {
    if (!isPageNavigation(event)) return;
    event.preventDefault();
    window.history.pushState({ lumoraDeletionEntry: true }, "", deletionPath());
    window.dispatchEvent(new PopStateEvent("popstate"));
  }

  if (asButton) return <button {...props} type="button" onClick={openDeletion}>Delete account</button>;
  return <a {...props} href={deletionPath()} onClick={openDeletion}>Delete account</a>;
}

function errorMessage(error) {
  const code = error?.code || "";
  if (code.includes("popup-closed")) return "Verification was cancelled. Your account is still active.";
  if (code.includes("popup-blocked")) return "Allow pop-ups in this browser and try again.";
  if (code.includes("wrong-password") || code.includes("invalid-credential") || code.includes("user-not-found")) {
    return "That sign-in could not be verified. Check your details and try again.";
  }
  if (code.includes("user-mismatch")) return "Choose the same account you originally signed in with.";
  if (code === "functions/not-found") return "Lumora’s deletion service is unavailable. Contact support to request deletion.";
  if (code.includes("network") || code === "functions/unavailable" || code === "functions/internal") {
    return "Lumora could not confirm the request. Check your connection and try again.";
  }
  return error?.message || "Lumora could not verify the request.";
}

function Status({ receipt, onStart }) {
  const [status, setStatus] = useState("checking");
  const [vendorStatus, setVendorStatus] = useState(null);
  const [check, setCheck] = useState(0);
  const [copied, setCopied] = useState(false);
  const [showReceiptLink, setShowReceiptLink] = useState(false);
  const receiptInput = useRef(null);
  useEffect(() => {
    let active = true;
    let timer;
    async function refresh() {
      try {
        const progress = await getDeletionProgress(receipt);
        if (!active) return;
        setStatus(progress.status);
        setVendorStatus(progress.vendorStatus ?? null);
        if (progress.status === "requested" || progress.vendorStatus === "pending") {
          timer = setTimeout(refresh, 15000);
        }
      } catch {
        if (active) setStatus("error");
      }
    }
    setStatus("checking");
    refresh();
    return () => { active = false; clearTimeout(timer); };
  }, [receipt, check]);
  const hasProgress = status === "requested" || status === "completed";
  const canCopy = hasProgress || status === "error";
  const canRefresh = vendorStatus === "pending" || ["requested", "error", "unavailable"].includes(status);
  const message = {
    checking: "Checking your deletion request…",
    requested: "Keep this private link to check your request again.",
    completed: vendorStatus === "pending"
      ? "Service providers may take longer to finish deleting related data."
      : vendorStatus === "completed"
        ? "Transaction records may be retained where required."
        : "Contact support for the status of earlier provider cleanup.",
    unavailable: "This receipt is unavailable. It may have expired, or Lumora may not have received the request.",
    error: "Lumora could not check your receipt. Check your connection and try again.",
  }[status];

  useEffect(() => {
    if (!showReceiptLink) return;
    receiptInput.current?.focus();
    receiptInput.current?.select();
  }, [showReceiptLink]);

  async function copyReceipt() {
    try {
      await navigator.clipboard.writeText(receiptUrl(receipt));
      setCopied(true);
    } catch {
      if (showReceiptLink) receiptInput.current?.focus();
      else setShowReceiptLink(true);
    }
  }

  return <section aria-labelledby="deletion-title">
    <div role="status">
      {hasProgress && <dl className="lumora-deletion-progress">
        <div>
          <dt>Lumora account</dt>
          <dd data-complete={status === "completed"}>{status === "completed" ? "Removed" : "In progress"}</dd>
        </div>
        {vendorStatus && <div>
          <dt>Service provider cleanup</dt>
          <dd data-complete={vendorStatus === "completed"}>{vendorStatus === "completed" ? "Complete" : "In progress"}</dd>
        </div>}
      </dl>}
      <p>{message}</p>
    </div>
    <div className="lumora-deletion-actions">
      {canCopy && <button className="lumora-deletion-primary" type="button" onClick={copyReceipt}>{copied ? "Link copied" : "Copy private link"}</button>}
      {canRefresh && <button className="lumora-deletion-text" type="button" onClick={() => setCheck(value => value + 1)}>Check again</button>}
    </div>
    {canCopy && showReceiptLink && <input ref={receiptInput} aria-label="Private receipt link" readOnly
      value={receiptUrl(receipt)} onFocus={event => event.target.select()}/>}
    {["unavailable", "completed"].includes(status) && <button className="lumora-deletion-text" type="button" onClick={onStart}>Start another request</button>}
    <p className="lumora-deletion-footer">If you used Sign in with Apple, you can also <a href={appleHelp}>manage Lumora’s access in your Apple Account</a>.</p>
  </section>;
}

export default function AccountDeletion() {
  const cameFromApp = window.history.state?.lumoraDeletionEntry === true;
  const backLink = useRef(null);
  useEffect(() => {
    if (cameFromApp) backLink.current?.focus();
  }, [cameFromApp]);

  const [receipt, setReceipt] = useState(() => readReceipt({ includeSaved: !cameFromApp }));
  useEffect(() => {
    const onHashChange = () => setReceipt(readReceipt());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showDeletion, setShowDeletion] = useState(cameFromApp);
  const [switchingAccount, setSwitchingAccount] = useState(false);
  const [support, setSupport] = useState(false);
  const [targetUid, setTargetUid] = useState("");
  const [supportReceipt, setSupportReceipt] = useState("");
  const [supportProvider, setSupportProvider] = useState("");
  const [supportPassword, setSupportPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState("");
  useEffect(() => onAuthStateChanged(auth, next => {
    setUser(next);
    setReady(true);
    setSupport(false);
    setSwitchingAccount(false);
    if (next) hasPrivacyRole(next.uid).then(value => {
      if (auth.currentUser?.uid === next.uid) setSupport(value);
    }).catch(() => {});
  }), []);
  useEffect(() => {
    if (!user) return;
    return watchDeletionLock(user, () => {
      if (!inFlight.current) void finishLocalDeletion(readPendingDeletion(user.uid)).catch(() => {});
    });
  }, [user]);

  useEffect(() => {
    const pending = readPendingDeletion();
    if (receipt || !pending) return;
    getDeletionStatus(pending).then(status => {
      if (["requested", "completed"].includes(status)) {
        if (auth.currentUser && readPendingDeletion(auth.currentUser.uid) !== pending) return;
        return finishLocalDeletion(pending);
      }
    }).catch(() => {});
  }, [receipt]);

  async function run(action) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try { await action(); }
    catch (error) { setError(errorMessage(error)); }
    finally { inFlight.current = false; setBusy(false); }
  }

  const providers = [...new Set(user?.providerData.map(provider => provider.providerId) || [])]
    .filter(provider => Object.hasOwn(providerLabels, provider));
  // Try Apple first when it is linked so we can revoke its authorization.
  const canVerifyOnDevice = kind => !isNativeApp() || (isIOSWebView && (kind === "google.com" || iosAppleSignInEnabled));
  const mustRevokeAppleOnDevice = isIOSWebView && iosAppleSignInEnabled && providers.includes("apple.com");
  const preferred = mustRevokeAppleOnDevice ? ["apple.com"]
    : providers.includes("apple.com") && !isNativeApp() ? ["apple.com", ...providers.filter(kind => kind !== "apple.com")] : providers;
  const availableProviders = preferred.filter(kind => kind === "password" || canVerifyOnDevice(kind));

  async function erase(kind, currentPassword) {
    if (!user || auth.currentUser?.uid !== user.uid) throw new Error("The signed-in account has changed.");
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      await verifyDeletionIdentity(user, kind, currentPassword);
      const value = await submitDeletion(user);
      setShowDeletion(false);
      setReceipt(value);
      if (!auth.currentUser || auth.currentUser.uid === user.uid) {
        await finishLocalDeletion(value).catch(() => {
          // The receipt remains usable even if device cleanup needs another pass.
        });
      }
    } finally {
      inFlight.current = false;
    }
  }

  async function submitSupport(event) {
    event.preventDefault();
    await run(async () => {
      await verifyDeletionIdentity(user, supportProvider || providers[0], supportPassword, { revokeApple: false });
      setSupportPassword("");
      setSupportReceipt(await submitVerifiedDeletion(user, targetUid.trim()));
      setTargetUid("");
    });
  }

  return <main className="lumora-account-deletion">
    <div className="lumora-deletion-card">
      <a ref={backLink} className="lumora-deletion-back" href="/" onClick={event => {
        if (!cameFromApp || !isPageNavigation(event)) return;
        event.preventDefault();
        window.history.back();
      }}>
        {cameFromApp ? "Back" : "Back to Lumora"}
      </a>
      <h1 id="deletion-title">{receipt ? "Deletion status" : "Delete your account"}</h1>
      {!receipt && new URLSearchParams(window.location.search).has("account-removed") &&
        <p role="status">A deletion request ended this device’s session. Check the original request’s receipt for completion.</p>}
      {receipt ? <Status key={receipt} receipt={receipt} onStart={() => { clearDeletionReceipt(); setReceipt(""); }} /> : <>
        <p>Deleting your account permanently removes your Lumora profile and study data.</p>
        <details className="lumora-deletion-details">
          <summary>What happens to my data?</summary>
          <p>We remove your study sessions, planner data, settings, profile and images, social connections, leaderboard entries, and community contributions. Groups with other members can continue under a new owner.</p>
          <p>We aim to complete verified requests within seven days. Save your private receipt link to check the status.</p>
        </details>
        <div className="lumora-deletion-verification">
        {!ready ? <p role="status">Checking your sign-in…</p> : user ? <>
          <p>Signed in as <strong>{user.email?.endsWith(".lumora.invalid") ? user.email.split("@")[0] : user.email || user.displayName || "your Lumora account"}</strong>.</p>
          {preferred.includes("apple.com") && !isNativeApp() && <p>Verify with Apple when you can so Lumora can revoke its Apple sign-in access.</p>}
          {availableProviders.length > 0
            ? <button type="button" className="lumora-deletion-danger" disabled={busy} onClick={() => setShowDeletion(true)}>Delete account</button>
            : <BrowserVerification />}
          <button className="lumora-deletion-text" type="button" disabled={busy} onClick={() => setSwitchingAccount(true)}>Switch account</button>
          {switchingAccount && <SignOutConfirmation onCancel={() => setSwitchingAccount(false)} onConfirm={async () => {
                if (auth.currentUser?.uid === user.uid) await signOut(auth);
                setPassword("");
                setSwitchingAccount(false);
              }}/>}
          {showDeletion && availableProviders.length > 0 && <DeleteAccountConfirmation key={user.uid}
            providers={availableProviders} onDelete={erase}
            onCancel={() => {
              setShowDeletion(false);
              if (cameFromApp) window.history.back();
            }}/>}
        </> : isNativeApp() ? <BrowserVerification /> : <>
          <form onSubmit={event => {
            event.preventDefault(); void run(async () => {
              await signInForDeletion(identifier, password);
              setPassword("");
            });
          }}>
            <label htmlFor="deletion-identifier">Email or username</label>
            <input id="deletion-identifier" autoComplete="username" required value={identifier}
              onChange={event => setIdentifier(event.target.value)} />
            <label htmlFor="deletion-signin-password">Password</label>
            <input type="password" id="deletion-signin-password" autoComplete="current-password" required value={password}
              onChange={event => setPassword(event.target.value)} />
            <button className="lumora-deletion-primary" type="submit" disabled={busy}>Sign in to request deletion</button>
          </form>
          <div className="lumora-deletion-actions">
            <button className="lumora-deletion-text" type="button" disabled={busy} onClick={() => void run(() => signInWithDeletionProvider("google.com"))}>Sign in with Google</button>
            <button className="lumora-deletion-text" type="button" disabled={busy} onClick={() => void run(() => signInWithDeletionProvider("apple.com"))}>Sign in with Apple</button>
          </div>
        </>}
        {busy && <p role="status">Verifying your request…</p>}
        {error && <p role="alert">{error}</p>}
        </div>
        <div className="lumora-deletion-help">
          <a href={supportLink}>Request deletion if you can’t sign in</a>
          <p>Include your Lumora username or registered email. Keep your password and verification codes private.</p>
        </div>
        {support && !isNativeApp() && <form onSubmit={submitSupport}>
          <h2>Verified support request</h2>
          <label htmlFor="deletion-target">Verified account’s Firebase UID</label>
          <input required id="deletion-target" value={targetUid} onChange={event => setTargetUid(event.target.value)} />
          <label className="lumora-deletion-confirm"><input required type="checkbox" />I verified the requester owns this account.</label>
          <label htmlFor="support-provider">Verify your support sign-in</label>
          <select id="support-provider" value={supportProvider || providers[0] || ""} onChange={event => setSupportProvider(event.target.value)}>
            {providers.map(kind => <option key={kind} value={kind}>{providerLabels[kind]}</option>)}
          </select>
          {(supportProvider || providers[0]) === "password" && <>
            <label htmlFor="support-password">Your password</label>
            <input id="support-password" required type="password" autoComplete="current-password" value={supportPassword} onChange={event => setSupportPassword(event.target.value)} />
          </>}
          <button className="lumora-deletion-danger" disabled={busy || !providers.length} type="submit">Submit verified request</button>
          {supportReceipt && <p role="status">Request accepted. Share this private <a href={receiptUrl(supportReceipt)}>status link</a> with the verified requester.</p>}
        </form>}
      </>}
      <p className="lumora-deletion-footer"><PrivacyPolicyLink/></p>
    </div>
  </main>;
}

function BrowserVerification() {
  const url = publicDeletionUrl();
  return url ? <div className="lumora-deletion-browser">
    <a className="lumora-deletion-primary" href={url}>Continue in browser</a>
    <p>Verify your identity to request deletion.</p>
  </div> : <p>Browser verification is unavailable in this build. You can request deletion by email below.</p>;
}
