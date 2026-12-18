import {useEffect, useRef, useState} from 'react';
import './premium.css';

export default function PremiumPanel({billing,onClose}) {
  const [selected,setSelected] = useState('yearly');
  const [birthDate,setBirthDate] = useState('');
  const closeRef = useRef(null);
  const activePlan = billing.plans.find(plan=>plan.id===selected) || billing.plans[0];
  useEffect(()=>{closeRef.current?.focus();},[]);
  const web = billing.config?.platform === 'web';
  const ios = billing.config?.platform === 'ios';
  let storeSettings = ios ? 'https://apps.apple.com/account/subscriptions' : 'https://play.google.com/store/account/subscriptions?package=com.lumora.app';
  if (billing.customerInfo?.managementURL) {
    try {
      const supplied = new URL(billing.customerInfo.managementURL);
      if (supplied.protocol === 'https:' && ['apps.apple.com','buy.itunes.apple.com','play.google.com'].includes(supplied.hostname)) storeSettings = supplied.href;
    } catch { /* Use the platform subscription settings link. */ }
  }
  const expiry = billing.server?.premium?.expiresAt;
  const test = billing.testing;
  return <div className="lumora-premium-overlay" onClick={()=>{if(!billing.working)onClose();}}>
    <section className="lumora-premium-sheet" role="dialog" aria-modal="true" aria-labelledby="lumora-premium-title" onClick={event=>event.stopPropagation()}
      onKeyDown={event=>{if(event.key==='Escape'&&!billing.working)onClose();}}>
      <div className="lumora-premium-header">
        <span className="lumora-premium-emblem" aria-hidden="true">✦</span>
        <button className="lumora-premium-close" ref={closeRef} type="button" aria-label="Close premium" disabled={billing.working} onClick={onClose}>×</button>
      </div>
      <h2 id="lumora-premium-title">Lumora Premium</h2>
      <p className="lumora-premium-intro">More focus. Fewer interruptions.</p>
      <div className="lumora-premium-benefits"><span>✓ Focus without forced ads</span><span>✓ Premium follows your Lumora account</span></div>
      {billing.premium ? <div className="lumora-premium-active" role="status">
        <strong>Premium is active</strong>
        {expiry>0&&<span>{billing.server.premium.renewing?'Current period ends':'Access until'} {new Date(expiry).toLocaleDateString()}</span>}
      </div> : <>
        {test&&<p className="lumora-premium-test">Test environment</p>}
        <div className="lumora-premium-plans" role="group" aria-label="Subscription plans">
          {billing.plans.map(plan=><button key={plan.id} type="button" className={'lumora-premium-plan'+(activePlan?.id===plan.id?' is-selected':'')}
            aria-pressed={activePlan?.id===plan.id} onClick={()=>setSelected(plan.id)} disabled={billing.working}>
            <span><strong>{plan.name}</strong><small>Renews every {plan.period}</small></span>
            <span className="lumora-premium-price">{plan.pkg.product.priceString}<small>/{plan.period}</small></span>
          </button>)}
        </div>
        {billing.loading?<p className="lumora-premium-note">Checking subscription plans…</p>:
          web?<p className="lumora-premium-note">Subscribe in the Lumora iOS or Android app. Your verified premium access is available here too.</p>:
          !billing.nativeStore?<p className="lumora-premium-note">Subscriptions are currently unavailable in this build.</p>:
          billing.plans.length===0?<p className="lumora-premium-note">Plans are temporarily unavailable. Please try again.</p>:null}
        {activePlan&&<button className="lumora-premium-primary" type="button" disabled={!billing.purchasesAvailable||billing.working} onClick={()=>billing.buy(activePlan.id)}>
          Continue with {activePlan.name.toLowerCase()} · {activePlan.pkg.product.priceString}
        </button>}
        {activePlan&&<p className="lumora-premium-note">Subscriptions renew automatically unless cancelled through your store before renewal.</p>}
      </>}
      <div className="lumora-premium-links">
        {billing.nativeStore&&<button type="button" disabled={billing.working} onClick={billing.restore}>Restore purchases</button>}
        {billing.nativeStore&&<button type="button" disabled={billing.working} onClick={billing.manage}>Manage subscription</button>}
        {billing.nativeStore&&billing.config.mode!=='test'&&<a className="lumora-premium-text" target="_blank" rel="noreferrer" href={storeSettings}>Store subscription settings</a>}
        {!billing.premium&&billing.plans.length>0&&billing.purchasesAvailable&&<button type="button" disabled={billing.working} onClick={billing.paywall}>View store offers</button>}
        <button type="button" disabled={billing.working} onClick={billing.refresh}>Refresh status</button>
      </div>
      {billing.canCheckAge&&<form className="lumora-premium-age" onSubmit={async event=>{event.preventDefault();await billing.confirmAdvertisingAge(birthDate);setBirthDate('');}}>
        <h3>Advertising eligibility</h3>
        <label>Date of birth<input type="date" required autoComplete="off" value={birthDate} onChange={event=>setBirthDate(event.target.value)} /></label>
        <p>Lumora saves the eligibility result only.</p>
        <button type="submit" disabled={!birthDate||billing.working}>Confirm</button>
      </form>}
      {billing.adsAvailable&&<div className="lumora-premium-reward">
        <h3>Bonus coins</h3>
        <p>{billing.testing?'Preview a rewarded video using a test ad.':'Watch an optional video to earn '+billing.bonusCoins+' coins. Rewards are verified before they are added.'}</p>
        <button type="button" disabled={billing.working} onClick={billing.showReward}>{billing.testing?'Play test video':'Watch video · +'+billing.bonusCoins+' coins'}</button>
        <button type="button" className="lumora-premium-text" disabled={billing.working} onClick={billing.privacyOptions}>Advertising privacy choices</button>
      </div>}
      {billing.working&&<p role="status" className="lumora-premium-note">Please wait…</p>}
      {billing.message&&<p role="status" className="lumora-premium-message">{billing.message}</p>}
      <div className="lumora-premium-legal"><a href="/?privacy-policy">Privacy policy</a><a href={ios?'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/':'https://play.google.com/intl/en_US/about/play-terms/'} target="_blank" rel="noreferrer">Terms of use</a></div>
    </section>
  </div>;
}
