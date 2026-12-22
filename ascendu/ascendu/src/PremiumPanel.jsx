import {useState} from 'react';
import DialogCloseButton from './DialogCloseButton.jsx';
import SlideOut from './SlideOut.jsx';
import {customerHasPremium} from './monetizationBilling.js';
import './premium.css';

export default function PremiumPanel({billing,onClose,canGoBack=false,onboarding=false}) {
  const [selected,setSelected] = useState('yearly');
  const [action,setAction] = useState('');
  const plans = [...billing.plans].sort((first,second)=>Number(second.id==='yearly')-Number(first.id==='yearly'));
  const activePlan = plans.find(plan=>plan.id===selected) || plans[0];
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
  const loadingPlans = billing.loading && !plans.length && (!billing.config || billing.nativeStore);
  const verifying = !billing.premium && customerHasPremium(billing.customerInfo);
  const busy = Boolean(action || billing.working);
  const dismissDisabled = busy && action !== 'refresh';
  const purchasing = action === 'purchase';
  const canBuy = activePlan && billing.purchasesAvailable && !verifying;
  const planName = plan => plan.id === 'yearly' ? 'Yearly' : plan.name;
  const dismiss = () => { if(!dismissDisabled)onClose(); };
  const run = async (next, operation) => {
    if (busy) return;
    setAction(next);
    try { await operation(); }
    finally { setAction(''); }
  };
  const pendingLabel = {
    purchase:'Contacting store…',
    restore:'Restoring purchases…',
    manage:'Opening store settings…',
    refresh:'Refreshing status…',
    offers:'Opening store offers…',
  }[action];
  const offerUnavailable = !billing.loading && billing.nativeStore && !billing.premium &&
    (!plans.length || !billing.purchasesAvailable) && !verifying;

  return <div className="lumora-premium-overlay sg-overlay-anim" data-entry={onboarding?'onboarding':'account'} onClick={dismiss}>
    <SlideOut className="lumora-premium-sheet sg-sheet-anim" aria-labelledby="lumora-premium-title"
      onDismiss={dismiss} dismissDisabled={dismissDisabled}>
      <header className="lumora-premium-header lumora-sheet-header">
        <span>Subscriptions</span>
        {canGoBack
          ? <button className="lumora-premium-back" type="button" disabled={dismissDisabled} onClick={dismiss}>← Back</button>
          : <DialogCloseButton aria-label="Close subscriptions" disabled={dismissDisabled} onClick={dismiss}/>}
      </header>
      <div className="lumora-premium-body">
        <picture className="lumora-premium-art" aria-hidden="true">
          <source media="(min-width: 480px)" srcSet="/backgrounds/study-corner.webp"/>
          <img src="/backgrounds/study-corner-mobile.webp" alt=""/>
        </picture>
        <div className="lumora-premium-hero">
          <h2 id="lumora-premium-title">Lumora Premium</h2>
          <p className="lumora-premium-intro">Ad-free focus and more room to study together.</p>
        </div>
        <ul className="lumora-premium-benefits">
          <li>No ads</li><li>Unlimited study groups</li><li>Up to 100 members per group</li>
        </ul>
        {billing.testing&&<p className="lumora-premium-test">Test environment</p>}
        {billing.premium ? <div className="lumora-premium-active" role="status">
          <strong>Premium is active</strong>
          {expiry>0&&<span>{billing.server.premium.renewing?'Current period ends':'Access until'} {new Date(expiry).toLocaleDateString()}</span>}
        </div> : <>
          {loadingPlans ? <div className="lumora-premium-plans" aria-hidden="true">
            {[0,1].map(row=><div className="lumora-premium-plan lumora-premium-placeholder" key={row}>
              <span><i/><i/></span><i/>
            </div>)}
          </div> : plans.length>0&&<div className="lumora-premium-plans" role="group" aria-label="Subscription plans">
            {plans.map(plan=><button key={plan.id} type="button" className={'lumora-premium-plan'+(activePlan?.id===plan.id?' is-selected':'')}
              aria-pressed={activePlan?.id===plan.id} onClick={()=>setSelected(plan.id)} disabled={busy}>
              <span><strong>{planName(plan)}</strong><small>Renews every {plan.period}</small></span>
              <span className="lumora-premium-price">{plan.pkg.product.priceString}<small>/{plan.period}</small></span>
              <span className="lumora-premium-plan-check" aria-hidden="true">{activePlan?.id===plan.id?'✓':''}</span>
            </button>)}
          </div>}
          <div className="lumora-premium-plan-status" role="status">
            {billing.loading?<p className="lumora-premium-note">Checking subscription plans…</p>:
              verifying?<p className="lumora-premium-note">The store reports Premium. Checking access for your Lumora account.</p>:
              web?<p className="lumora-premium-note">Subscribe in the Lumora iOS or Android app. Verified Premium access is available here too.</p>:
              !billing.nativeStore?<p className="lumora-premium-note">Subscriptions are currently unavailable in this build.</p>:
              offerUnavailable?<p className="lumora-premium-note">Subscriptions are temporarily unavailable. Try refreshing below.</p>:null}
          </div>
          {(activePlan||loadingPlans)&&<div className="lumora-premium-checkout">
            <button className="lumora-premium-primary" type="button" disabled={!canBuy||busy}
              aria-busy={purchasing} onClick={()=>run('purchase',()=>billing.buy(activePlan.id))}>
              {purchasing ? <span className="lumora-premium-pending"><i aria-hidden="true"/>Contacting store…</span>
                : activePlan ? `Continue with ${planName(activePlan).toLowerCase()} · ${activePlan.pkg.product.priceString}` : 'Continue'}
            </button>
            <p className="lumora-premium-note">Payment is charged to your store account. The subscription renews automatically unless cancelled at least 24 hours before the current period ends. Manage or cancel in your store settings.</p>
          </div>}
        </>}
        {billing.nativeStore&&billing.premium&&<button type="button" className="lumora-premium-primary"
          disabled={busy} onClick={()=>run('manage',billing.manage)}>
          {action==='manage'?'Opening settings…':'Manage subscription'}
        </button>}
        <div className="lumora-premium-feedback" role="status">
          {pendingLabel&&!purchasing&&<p className="lumora-premium-note">{pendingLabel}</p>}
          {billing.message&&<p className="lumora-premium-message">{billing.message}</p>}
        </div>
        {onboarding&&<button type="button" className="lumora-premium-skip" disabled={dismissDisabled} onClick={dismiss}>
          {billing.premium?'Continue to Focus':'Keep using Lumora free'}
        </button>}
        <div className="lumora-premium-links">
          {billing.nativeStore&&<button type="button" disabled={busy} onClick={()=>run('restore',billing.restore)}>Restore purchases</button>}
          {billing.nativeStore&&!billing.premium&&!onboarding&&<button type="button" disabled={busy} onClick={()=>run('manage',billing.manage)}>Manage subscription</button>}
          {billing.nativeStore&&billing.config.mode!=='test'&&<a className="lumora-premium-text" target="_blank" rel="noreferrer" href={storeSettings}>Store subscription settings</a>}
          {!billing.premium&&canBuy&&<button type="button" disabled={busy} onClick={()=>run('offers',billing.paywall)}>View store offers</button>}
          <button type="button" disabled={busy} onClick={()=>run('refresh',billing.refresh)}>Refresh status</button>
        </div>
        {!onboarding&&billing.adsAvailable&&<RewardOffer billing={billing}/>}
        {!onboarding&&billing.adsPrivacyAvailable&&<AdPrivacyLinks billing={billing}/>}
        <div className="lumora-premium-legal"><a href="https://lumora-one.vercel.app/privacy" target="_blank" rel="noreferrer">Privacy policy</a><a href={ios?'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/':'https://play.google.com/intl/en_US/about/play-terms/'} target="_blank" rel="noreferrer">Terms of use</a></div>
      </div>
    </SlideOut>
  </div>;
}

function AdPrivacyLinks({billing}) {
  return <div className="lumora-premium-links">
    <button type="button" className="lumora-premium-text" disabled={billing.working} onClick={billing.privacyOptions}>Advertising privacy choices</button>
    <a className="lumora-premium-text" href="mailto:lumora.studyapp@gmail.com?subject=Report%20an%20advertisement">Report an inappropriate ad</a>
  </div>;
}

function RewardOffer({billing}) {
  return <div className="lumora-premium-reward">
    <h3>Bonus coins</h3>
    <p>{billing.testing ? 'Preview a rewarded video using a test ad. Test videos do not add coins.' : 'Watch an optional video to earn '+billing.bonusCoins+' coins. Rewards are added after verification.'}</p>
    <button type="button" className="lumora-premium-primary" disabled={billing.working} onClick={billing.showReward}>
      {billing.testing ? 'Play test video' : 'Watch video · +'+billing.bonusCoins+' coins'}
    </button>
  </div>;
}

export function CoinRewardsPanel({billing, coins, onClose}) {
  return <div className="lumora-premium-overlay" onClick={()=>{if(!billing.working)onClose();}}>
    <SlideOut className="lumora-premium-sheet" aria-labelledby="lumora-coins-title" onDismiss={onClose} dismissDisabled={billing.working}>
      <header className="lumora-premium-header lumora-sheet-header">
        <span>Coins</span>
        <DialogCloseButton aria-label="Close coins" disabled={billing.working} onClick={onClose}/>
      </header>
      <div className="lumora-premium-body">
        <div className="lumora-premium-hero">
          <span className="lumora-premium-emblem" aria-hidden="true">🪙</span>
          <div><h2 id="lumora-coins-title">{coins.toLocaleString()} coins</h2><p className="lumora-premium-intro">Your coin balance</p></div>
        </div>
        <div className="lumora-coin-rewards">
          {billing.adsAvailable ? <RewardOffer billing={billing}/> :
            <p className="lumora-premium-note">{billing.premium ? 'Your Premium account is ad-free.' : billing.loading ? 'Checking reward availability…' : 'Rewarded videos are currently unavailable for this account.'}</p>}
          {billing.adsPrivacyAvailable&&<AdPrivacyLinks billing={billing}/>}
          {billing.working&&<p role="status" className="lumora-premium-note">Please wait…</p>}
          {billing.message&&<p role="status" className="lumora-premium-message">{billing.message}</p>}
        </div>
      </div>
    </SlideOut>
  </div>;
}
