import {Capacitor} from '@capacitor/core';
import OnboardingProgress from './OnboardingProgress.jsx';
import PrivacyPolicyLink from './PrivacyPolicyLink.jsx';
import { report } from './analytics.js';
import {useState,useEffect,useRef} from 'react';
import DialogCloseButton from './DialogCloseButton.jsx';
import SlideOut from './SlideOut.jsx';
import {customerHasPremium} from './monetizationBilling.js';
import './premium.css';

const adReportLink = 'mailto:lumora.studyapp@gmail.com?subject=Report%20an%20inappropriate%20Lumora%20ad&body=Please%20describe%20the%20ad%20and%20when%20it%20appeared.';

export function AdReportLink() {
  return <a className="lm-ad-report-link" href={adReportLink}>
    <span>Report an inappropriate ad<small>Contact Lumora by email</small></span>
    <span aria-hidden="true">›</span>
  </a>;
}

const PREMIUM_BENEFITS = [
  'Ad-free study',
  'Focus beyond three hours per session',
  'Background noises during study',
  'Unlimited study groups with up to 100 members each',
];

function PremiumBenefits() {
  return <ul className="lumora-premium-benefits">
    {PREMIUM_BENEFITS.map(benefit=><li key={benefit}>{benefit}</li>)}
  </ul>;
}

export default function PremiumPanel({billing,onClose,canGoBack=false,onboarding=false, lead}) {
  const iosDevice = Capacitor.getPlatform() === 'ios';
  const iosToolbar = iosDevice && !onboarding;
  const [selected,setSelected] = useState(onboarding && !iosDevice ? 'monthly' : 'yearly');
  const [action,setAction] = useState('');
  const [followUp,setFollowUp] = useState('');
  const prompted = useRef(false);
  const heading = useRef(null);
  const planPicker = useRef(null);
  const focusPlan = useRef(false);
  useEffect(()=>{
    if(followUp) heading.current?.focus();
    else if(focusPlan.current){
      focusPlan.current = false;
      planPicker.current?.querySelector('[aria-pressed="true"]')?.focus();
    }
  },[followUp]);
  const plans = [...billing.plans].sort((first,second)=>Number(second.id==='yearly')-Number(first.id==='yearly'));
  const activePlan = plans.find(plan=>plan.id===selected) || plans[0];
  const trial = activePlan?.offers?.[0]?.free ? activePlan.offers[0] : null;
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
  const dismissDisabled = busy;
  const purchasing = action === 'purchase';
  const canBuy = activePlan && billing.purchasesAvailable && !verifying;
  const placement=onboarding?'onboarding':'app';
  const seen=useRef(false);
  useEffect(()=>{
    if(!seen.current && !billing.loading && !billing.premium){
      seen.current=true;
      report('paywall_viewed',{placement});
    }
  },[billing.loading,billing.premium,placement]);
  const dismiss = () => {
    if(dismissDisabled)return;
    if(seen.current)report('paywall_dismissed',{placement});
    onClose();
  };
  const run = async (next, operation) => {
    if (busy) return;
    setAction(next);
    try { await operation(); }
    finally { setAction(''); }
  };
  const buy = () => run('purchase',async ()=>{
    const result = await billing.buy(activePlan);
    if(iosDevice && result?.cancelled && !prompted.current){
      prompted.current = true;
      setFollowUp('reason');
    }
  });
  const monthly = plans.find(plan=>plan.id==='monthly');
  const reviewMonthly = () => {
    setSelected('monthly');
    focusPlan.current = true;
    setFollowUp('');
  };
  const pendingLabel = {
    purchase:'Contacting store…',
    restore:'Restoring purchases…',
    manage:'Opening store settings…',
  }[action];
  const offerUnavailable = !billing.loading && billing.nativeStore && !billing.premium &&
    (!plans.length || !billing.purchasesAvailable) && !verifying;

  return <div className="lumora-premium-overlay sg-overlay-anim" data-entry={onboarding?'onboarding':'account'} onClick={dismiss}>
    <SlideOut className="lumora-premium-sheet sg-sheet-anim" aria-labelledby="lumora-premium-title"
      onDismiss={dismiss} dismissDisabled={dismissDisabled}>
      <header className="lumora-premium-header lumora-sheet-header">
        {(canGoBack||followUp)&&<button className="lumora-premium-back" type="button" aria-label="Back"
          disabled={dismissDisabled} onClick={followUp ? ()=>setFollowUp(followUp==='features'?'reason':'') : dismiss}>
          {iosToolbar||followUp?"←":"Back"}
        </button>}
        {(canGoBack||iosToolbar||followUp)&&<span>Subscriptions</span>}
        {(!canGoBack||followUp)&&<DialogCloseButton aria-label="Close subscriptions" disabled={dismissDisabled} onClick={dismiss}/>}
        {onboarding&&!followUp&&<OnboardingProgress step={22}/>}
      </header>
      {followUp ? <div className="lumora-premium-body lumora-premium-follow-up">
        <h2 id="lumora-premium-title" ref={heading} tabIndex={-1}>
          {followUp==='features'?'What’s included in Premium':'What stopped you from subscribing?'}
        </h2>
        {followUp==='features' ? <PremiumBenefits/> : <>
          <p className="lumora-premium-note">No payment was made.</p>
          <div className="lumora-premium-follow-up-options">
            {monthly&&<button type="button" onClick={reviewMonthly}>
              <span><strong>The annual price is too much</strong><small>View Monthly · {monthly.price} / month</small></span>
              <span aria-hidden="true">›</span>
            </button>}
            <button type="button" onClick={()=>setFollowUp('features')}>
              <span><strong>I’m not sure what’s included</strong><small>See Premium features</small></span>
              <span aria-hidden="true">›</span>
            </button>
          </div>
        </>}
        <button type="button" className="lumora-premium-skip" onClick={dismiss}>Continue free</button>
      </div> : <div className="lumora-premium-body">
        <picture className="lumora-premium-art" aria-hidden="true">
          <source media="(min-width: 480px)" srcSet="/backgrounds/study-corner.webp"/>
          <img src="/backgrounds/study-corner-mobile.webp" alt=""/>
        </picture>
        <div className="lumora-premium-hero">
          <h2 id="lumora-premium-title">Lumora Premium</h2>
          {!billing.premium&&(onboarding
            ? <p className="lumora-premium-intro">{lead || 'Study ad-free, enjoy background noises, go beyond three hours per Focus session and create multiple groups with up to 100 members each.'}</p>
            : <PremiumBenefits/>)}
        </div>
        {billing.testing&&<p className="lumora-premium-note">Test environment</p>}
        {billing.premium ? <div className="lumora-premium-active" role="status">
          <span className="lumora-premium-active-mark" aria-hidden="true">✓</span>
          <div>
            <strong>Premium is active</strong>
            {expiry>0&&<p>{billing.server.premium.renewing?'Current period ends':'Access until'} {new Date(expiry).toLocaleDateString(undefined,{day:'numeric',month:'long',year:'numeric'})}</p>}
          </div>
        </div> : <>
          {loadingPlans ? <div className="lumora-premium-plans" aria-hidden="true">
            {[0,1].map(row=><div className="lumora-premium-plan lumora-premium-placeholder" key={row}>
              <i/><i/><span className="lumora-premium-plan-check"/>
            </div>)}
          </div> : plans.length>0&&<div className="lumora-premium-plans" ref={planPicker} role="group" aria-label="Subscription plans">
            {plans.map(plan=><button key={plan.id} type="button" className={'lumora-premium-plan'+(activePlan?.id===plan.id?' is-selected':'')}
              aria-pressed={activePlan?.id===plan.id} onClick={()=>setSelected(plan.id)} disabled={busy}>
              <span><strong>{plan.id==='yearly'&&iosDevice?'Annual':plan.name}</strong>{plan.offers?.[0]?.free && <small> · {plan.offers[0].duration} free</small>}</span>
              <span className="lumora-premium-price">{plan.price}<small> / {plan.period}</small></span>
              <span className="lumora-premium-plan-check" aria-hidden="true">{activePlan?.id===plan.id?'✓':''}</span>
            </button>)}
          </div>}
          <div className="lumora-premium-plan-status" role="status">
            {billing.loading?<p className="lumora-premium-note">Checking subscription plans…</p>:
              verifying?<p className="lumora-premium-note">The store reports Premium. Checking access for your Lumora account.</p>:
              web?<p className="lumora-premium-note">Subscribe in the Lumora iOS or Android app. Verified Premium access is available here too.</p>:
              !billing.nativeStore?<p className="lumora-premium-note">Subscriptions are currently unavailable in this build.</p>:
              offerUnavailable?<>
                <p className="lumora-premium-note">{billing.planError || 'Subscription verification is currently unavailable.'}</p>
                <button className="lumora-premium-text" type="button" disabled={busy} onClick={()=>run('retry',billing.retrySubscriptions)}>Try again</button>
              </>:null}
          </div>
          {(activePlan||loadingPlans)&&<div className="lumora-premium-checkout">
            {activePlan?.offers?.length > 0 && <p role="status" className="lumora-premium-note">
              {activePlan.offers.map((offer,index)=>offer.free ? 'Free for '+offer.duration+(index===0?' (nothing due today)':'') :
                offer.price+(offer.cycles>1?' per billing cycle':'')+' for '+offer.duration).join(', then ')}.
              {' '}Then {activePlan.price} per {activePlan.period} until cancelled.
            </p>}
            <button className="lumora-premium-primary" type="button" disabled={!canBuy||busy}
              aria-busy={purchasing} onClick={buy}>
              {purchasing ? <span className="lumora-premium-pending"><i aria-hidden="true"/>Contacting store…</span>
                : trial ? 'Start free trial' : activePlan ? `Subscribe · ${activePlan.price} / ${activePlan.period}` : 'Continue'}
            </button>
            <p className="lumora-premium-note">Charged to your store account. Renews automatically unless cancelled at least 24 hours before the period ends. Manage or cancel in store settings.</p>
          </div>}
        </>}
        {billing.nativeStore&&billing.premium&&<button type="button" className="lumora-premium-manage"
          disabled={busy} onClick={()=>run('manage',billing.manage)}>
          {action==='manage'?'Opening settings…':'Manage subscription'}
        </button>}
        <div className="lumora-premium-feedback" role="status">
          {pendingLabel&&!purchasing&&<p className="lumora-premium-note">{pendingLabel}</p>}
          {billing.message&&<p className="lumora-premium-message">{billing.message}</p>}
        </div>
        {onboarding&&<button type="button" className="lumora-premium-skip" disabled={dismissDisabled} onClick={dismiss}>
          {billing.premium?'Continue to Focus':'Continue free'}
        </button>}
        {(billing.nativeStore||(!onboarding&&billing.adsPrivacyAvailable))&&<div className="lumora-premium-links">
          {billing.nativeStore&&<button type="button" disabled={busy} onClick={()=>run('restore',billing.restore)}>Restore purchases</button>}
          {billing.nativeStore&&!billing.premium&&!onboarding&&<button type="button" disabled={busy} onClick={()=>run('manage',billing.manage)}>Manage subscription</button>}
          {billing.nativeStore&&billing.config.mode!=='test'&&<a className="lumora-premium-text" target="_blank" rel="noreferrer" href={storeSettings}>Store subscription settings</a>}
          {!onboarding&&billing.adsPrivacyAvailable&&<AdPrivacyButton billing={billing} disabled={busy}/>}
        </div>}
        <nav className="lumora-premium-legal" aria-label="Subscription policies"><PrivacyPolicyLink/><a href={ios?'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/':'https://play.google.com/intl/en_US/about/play-terms/'} target="_blank" rel="noreferrer">Terms of use</a></nav>
      </div>}
    </SlideOut>
  </div>;
}

function AdPrivacyButton({billing, disabled}) {
  return <button type="button" className="lumora-premium-text" disabled={disabled} onClick={billing.privacyOptions}>Advertising privacy choices</button>;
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
            <div role="status">
              <p className="lumora-premium-note">{billing.adUnavailable}</p>
              {billing.config?.ads && !billing.loading && (!billing.server || billing.server.adsEnabled && !billing.server.premium) &&
                <button type="button" className="lumora-premium-link" onClick={billing.refreshAdAvailability}>Retry availability check</button>}
            </div>}
          {billing.adsPrivacyAvailable&&<div className="lm-coin-ad-options">
            <button type="button" className="lm-ad-report-link" disabled={billing.working} onClick={billing.privacyOptions}>
              <span>Advertising privacy choices</span><span aria-hidden="true">›</span>
            </button>
            <AdReportLink/>
          </div>}
          {billing.working&&<p role="status" className="lumora-premium-note">Please wait…</p>}
          {billing.message&&<p role="status" className="lumora-premium-message">{billing.message}</p>}
        </div>
      </div>
    </SlideOut>
  </div>;
}
