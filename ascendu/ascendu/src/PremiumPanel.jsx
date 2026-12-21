import {useState} from 'react';
import DialogCloseButton from './DialogCloseButton.jsx';
import SlideOut from './SlideOut.jsx';
import './premium.css';

export default function PremiumPanel({billing,onClose,canGoBack=false}) {
  const [selected,setSelected] = useState('yearly');
  const [purchasing,setPurchasing] = useState(false);
  const activePlan = billing.plans.find(plan=>plan.id===selected) || billing.plans[0];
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
  const loadingPlans = billing.loading && !billing.plans.length && (!billing.config || billing.nativeStore);
  const buy = async () => {
    setPurchasing(true);
    try { await billing.buy(activePlan.id); }
    finally { setPurchasing(false); }
  };
  return <div className="lumora-premium-overlay sg-overlay-anim" onClick={()=>{if(!billing.working)onClose();}}>
    <SlideOut className="lumora-premium-sheet sg-sheet-anim" aria-labelledby="lumora-premium-title"
      onDismiss={onClose} dismissDisabled={billing.working}>
      <header className="lumora-premium-header lumora-sheet-header">
        <span>Subscriptions</span>
        {canGoBack
          ? <button className="lumora-premium-back" type="button" disabled={billing.working} onClick={onClose}>← Back</button>
          : <DialogCloseButton aria-label="Close subscriptions" disabled={billing.working} onClick={onClose}/>}
      </header>
      <div className="lumora-premium-body">
        <div className="lumora-premium-hero">
          <span className="lumora-premium-emblem" aria-hidden="true">✦</span>
          <div><h2 id="lumora-premium-title">Lumora Premium</h2><p className="lumora-premium-intro">More focus. More room to study together.</p></div>
        </div>
        <ul className="lumora-premium-benefits">
          <li>No ads</li><li>Create and join unlimited study groups</li><li>Host up to 100 members per group</li>
        </ul>
        {billing.premium ? <div className="lumora-premium-active sg-view-anim" role="status">
          <strong>Premium is active</strong>
          {expiry>0&&<span>{billing.server.premium.renewing?'Current period ends':'Access until'} {new Date(expiry).toLocaleDateString()}</span>}
        </div> : <>
          {test&&<p className="lumora-premium-test">Test environment</p>}
          {loadingPlans ? <div className="lumora-premium-plans" aria-hidden="true">
            {[0,1].map(row=><div className="lumora-premium-plan lumora-premium-placeholder" key={row}>
              <span><i/><i/></span><i/>
            </div>)}
          </div> : <div className="lumora-premium-plans" role="group" aria-label="Subscription plans">
            {billing.plans.map(plan=><button key={plan.id} type="button" className={'lumora-premium-plan'+(activePlan?.id===plan.id?' is-selected':'')}
              aria-pressed={activePlan?.id===plan.id} onClick={()=>setSelected(plan.id)} disabled={billing.working}>
              <span><strong>{plan.name}</strong><small>Renews every {plan.period}</small></span>
              <span className="lumora-premium-price">{plan.pkg.product.priceString}<small>/{plan.period}</small></span>
            </button>)}
          </div>}
          {billing.loading?<p className="lumora-premium-note" role="status">Checking subscription plans…</p>:
            web?<p className="lumora-premium-note">Subscribe in the Lumora iOS or Android app. Your verified premium access is available here too.</p>:
            !billing.nativeStore?<p className="lumora-premium-note">Subscriptions are currently unavailable in this build.</p>:
            billing.plans.length===0?<p className="lumora-premium-note">Plans are temporarily unavailable. Please try again.</p>:null}
          {(activePlan||loadingPlans)&&<button className="lumora-premium-primary" type="button"
            disabled={!activePlan||!billing.purchasesAvailable||billing.working||purchasing} onClick={buy}>
            {purchasing ? <span className="lumora-premium-pending"><i aria-hidden="true"/>Contacting store…</span>
              : activePlan ? `Continue with ${activePlan.name.toLowerCase()} · ${activePlan.pkg.product.priceString}` : 'Continue'}
          </button>}
          {activePlan&&<p className="lumora-premium-note">Payment is charged to your store account. The subscription renews automatically unless cancelled at least 24 hours before the current period ends. Manage or cancel in your store settings.</p>}
        </>}
        <div className="lumora-premium-links">
          {billing.nativeStore&&<button type="button" disabled={billing.working} onClick={billing.restore}>Restore purchases</button>}
          {billing.nativeStore&&<button type="button" disabled={billing.working} onClick={billing.manage}>Manage subscription</button>}
          {billing.nativeStore&&billing.config.mode!=='test'&&<a className="lumora-premium-text" target="_blank" rel="noreferrer" href={storeSettings}>Store subscription settings</a>}
          {!billing.premium&&billing.plans.length>0&&billing.purchasesAvailable&&<button type="button" disabled={billing.working} onClick={billing.paywall}>View store offers</button>}
          <button type="button" disabled={billing.working} onClick={billing.refresh}>Refresh status</button>
        </div>
        {billing.adsAvailable&&<RewardOffer billing={billing}/>}
        {billing.adsPrivacyAvailable&&<AdPrivacyLinks billing={billing}/>}
        <div role="status" className={billing.working&&!purchasing?"lumora-premium-note":"lumora-premium-sr"}>
          {purchasing?"Contacting store…":billing.working?"Please wait…":""}
        </div>
        {billing.message&&<p role="status" className="lumora-premium-message">{billing.message}</p>}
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
