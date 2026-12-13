import React, { useEffect, useRef, useState } from "react";
import {
  enableTimerAlerts, membershipAvailable, membershipTerms, pushAvailable, showTestAd, testAdsAvailable, withMembership,
} from "./mobileRelease.js";

export default function MobileReleaseControls({ uid, currentUid, onTimerPermission, onRemoteNotifications,
  onTestPush, remoteEnabled, readMembership }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [plans, setPlans] = useState([]);
  const [activeMembership, setActiveMembership] = useState(false);
  const pending = useRef(false);
  useEffect(() => { setPlans([]); setMessage(""); setActiveMembership(false); }, [uid]);

  const run = async (action, success) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      const result = await action();
      if (currentUid() === uid && success) setMessage(typeof success === "function" ? success(result) : success);
    } catch (error) {
      if (currentUid() === uid && !error?.userCancelled) setMessage("That action couldn’t be completed. Please try again.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const purchase = action => withMembership(uid, action, currentUid);
  const refreshMembership = async () => {
    const result = await readMembership();
    if (currentUid() === uid && result.ok) setActiveMembership(result.active === true);
  };

  return <div className="launch-controls" style={{ maxHeight: "42vh", overflowY: "auto", flexShrink: 0 }}>
    <button type="button" disabled={busy} onClick={() => run(async () => {
      const granted = await enableTimerAlerts();
      if (currentUid() === uid) onTimerPermission(granted);
      return granted;
    }, granted => granted ? "Timer alerts are enabled." : "You can allow notifications in your device settings.")}>Enable timer alerts</button>
    {pushAvailable && <button type="button" disabled={busy} onClick={() => run(
      () => onRemoteNotifications(!remoteEnabled),
      enabled => enabled ? "Push notifications are enabled on this device." : "Push notifications are off on this device.",
    )}>{remoteEnabled ? "Turn off push notifications" : "Enable push notifications"}</button>}
    {pushAvailable && remoteEnabled && <button type="button" disabled={busy} onClick={() => run(
      onTestPush, "Test notification sent.",
    )}>Send test notification</button>}
    {membershipAvailable && uid && <>
      {activeMembership && <p>Membership active</p>}
      <button type="button" disabled={busy} onClick={() => run(async () => {
        const [{ current }] = await Promise.all([purchase(sdk => sdk.getOfferings()), refreshMembership()]);
        if (currentUid() !== uid) return [];
        const packages = current?.availablePackages ?? [];
        setPlans(packages);
        return packages;
      }, packages => packages.length ? "" : "No membership plans are available.")}>View membership plans</button>
      {plans.map(plan => <div key={plan.identifier}>
        <p><strong>{plan.product.title}</strong> · {plan.product.priceString}{plan.product.subscriptionPeriod ? " / " + ({
          P1W: "week", P1M: "month", P3M: "3 months", P6M: "6 months", P1Y: "year",
        }[plan.product.subscriptionPeriod] ?? plan.product.subscriptionPeriod) : ""}</p>
        <p>{plan.product.description}</p>
        {plan.product.subscriptionPeriod && <p>Renews automatically until cancelled in your store account.</p>}
        <button type="button" disabled={busy} onClick={() => run(
          async () => {
            await purchase(sdk => sdk.purchasePackage({ aPackage: plan }));
            await refreshMembership();
          }, "The store completed your purchase.",
        )}>Continue to store</button>
      </div>)}
      <button type="button" disabled={busy} onClick={() => run(
        () => purchase(sdk => sdk.restorePurchases()),
        ({ customerInfo }) => Object.keys(customerInfo.entitlements.active).length ? "Purchases restored." : "No active purchases found.",
      )}>Restore purchases</button>
      <button type="button" disabled={busy} onClick={() => run(async () => {
        const { customerInfo } = await purchase(sdk => sdk.getCustomerInfo());
        const url = customerInfo.managementURL;
        if (currentUid() === uid && url?.startsWith("https://")) window.open(url, "_blank", "noopener");
      })}>Manage subscription</button>
      <a href={membershipTerms} target="_blank" rel="noreferrer">Terms of Use</a>
      <a href="/?privacy-policy=1" target="_blank" rel="noreferrer">Privacy Policy</a>
    </>}
    {testAdsAvailable && <button type="button" disabled={busy} onClick={() => run(showTestAd)}>Show test ad</button>}
    {message && <p role="status">{message}</p>}
  </div>;
}
