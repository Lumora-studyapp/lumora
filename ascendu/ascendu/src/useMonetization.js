import { report } from './analytics.js';
import {track} from './journeyEvents.js';
import {useEffect, useRef, useState} from 'react';
import {accountRequest} from './accountApi.js';
import {loadMonetizationConfig, BONUS_COINS} from './monetizationConfig.js';
import {billingOperation, customerHasPremium, logoutBilling, matchingStorePlan, currentPlans, purchaseMessage, purchaseWasCancelled, storePlanError} from './monetizationBilling.js';
import {adsBusy, adPresentationBlocking, openAdPrivacy, presentAd, adAgeOptions, reserveInterstitial, reserveTestReward} from './monetizationAds.js';

const empty = uid => ({uid, config:null, server:null, customerInfo:null, plans:[], planError:'', working:false, loading:true, message:''});
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const request = (identity, config, action, data = {}) => accountRequest(identity, action, {...data, mode:config.backendMode}, 'monetization');
const pendingKey = uid => 'lumora-pending-ad-reward:' + uid;
function pendingRewards(uid) {
  try {
    const stored = localStorage.getItem(pendingKey(uid));
    const claims = stored?.startsWith('[') ? JSON.parse(stored) : [stored];
    return Array.isArray(claims) ? claims.filter(id => /^[a-f0-9]{48}$/.test(id || '')) : [];
  } catch { return []; }
}
function updatePendingRewards(uid, claims) {
  try {
    if (claims.length) localStorage.setItem(pendingKey(uid), JSON.stringify([...new Set(claims)].slice(-24)));
    else localStorage.removeItem(pendingKey(uid));
  } catch {}
}
const eligibleForAds = (status, customerInfo) => Boolean(status?.adsEnabled && adAgeOptions(status.ageBand) &&
  status.premium?.active === false && !customerHasPremium(customerInfo));

export function useMonetization({identity, getIdentity, canPresent, canPresentInterstitial, onRewardBalance, onboarding, subscriptionsOpen, rewardsOpen}) {
  const uid = identity?.uid || null;
  const [state,setState] = useState(() => empty(uid));
  const refs = useRef({});
  refs.current = {identity, getIdentity, canPresent, canPresentInterstitial, onRewardBalance, onboarding, subscriptionsOpen};
  const stateRef = useRef(state);
  stateRef.current = state;
  const working = useRef(false);
  const pendingStatus = useRef(null);
  const pendingConversion = useRef(null);
  const active = owner => Boolean(owner && refs.current.identity?.uid === owner && refs.current.getIdentity()?.uid === owner);
  const safeSet = (owner, patch) => {
    if (active(owner)) setState(previous => previous.uid === owner ? {...previous,...patch} : previous);
  };
  const canShow = owner => active(owner) && refs.current.canPresent() && !document.hidden;
  const canShowInterstitial = owner => canShow(owner) && refs.current.canPresentInterstitial();

  async function verifyStatus(owner, config) {
    if (!active(owner)) return null;
    let pending = pendingStatus.current;
    if (pending?.owner !== owner || pending.config !== config) {
      pending = {owner, config, promise: request(refs.current.identity, config, 'status').catch(() => null)};
      pendingStatus.current = pending;
    }
    const result = await pending.promise;
    if (pendingStatus.current === pending) pendingStatus.current = null;
    if (!active(owner) || stateRef.current.config && stateRef.current.config !== config) return null;
    if (result?.premium?.active && pendingConversion.current === owner) {
      pendingConversion.current = null;
      track('converted');
    }
    safeSet(owner, {server:result});
    return result;
  }

  async function reconcileReward(owner, config, claimId, attempts = 1) {
    for (let i = 0; i < attempts && active(owner); i++) {
      const result = await request(refs.current.identity, config, 'rewardStatus', {claimId}).catch(() => null);
      if (!active(owner)) return false;
      if (result?.credited === true && Number.isFinite(result.coinBalance)) {
        refs.current.onRewardBalance(result.coinBalance, owner);
        updatePendingRewards(owner, pendingRewards(owner).filter(id => id !== claimId));
        safeSet(owner, {message:'Bonus coins verified and added to your wallet.'});
        return true;
      }
      if (result?.expired === true) {
        updatePendingRewards(owner, pendingRewards(owner).filter(id => id !== claimId));
        return false;
      }
      if (i+1 < attempts) await wait(2000);
    }
    return false;
  }

  async function refreshNative(owner, config, loadPlans) {
    if (!config?.apiKey || !active(owner)) return;
    await billingOperation(config, owner, () => active(owner), async ({Purchases, PURCHASES_ERROR_CODE}) => {
      const infoRequest = Purchases.getCustomerInfo().then(info => {
        if (info) safeSet(owner, {customerInfo:info.customerInfo});
      }).catch(() => {});
      if (loadPlans) {
        try {
          const plans = await currentPlans(Purchases, config.platform, {iosProductIds:config.iosProductIds, codes:PURCHASES_ERROR_CODE});
          const store = config.platform === 'ios' ? 'Apple' : 'The store';
          safeSet(owner, {plans, planError:plans.length ? '' : store+' returned no monthly or annual subscriptions.'});
        } catch (error) {
          safeSet(owner, {plans:[], planError:storePlanError(error, PURCHASES_ERROR_CODE, config.platform)});
        }
      }
      await infoRequest;
    }).catch(() => {
      if (loadPlans) safeSet(owner, {plans:[], planError:'Could not connect this account to the subscription store.'});
    });
  }

  async function retrySubscriptions() {
    const {config, uid:owner} = stateRef.current;
    if (!config || !active(owner) || working.current) return;
    working.current = true;
    safeSet(owner, {working:true, loading:true, planError:'', message:''});
    try { await Promise.allSettled([verifyStatus(owner, config), refreshNative(owner, config, true)]); }
    finally { working.current = false; safeSet(owner, {working:false, loading:false}); }
  }

  useEffect(() => {
    pendingConversion.current = null;
    setState(empty(uid));
    if (!uid) { void logoutBilling(); return; }
    let disposed = false;
    let reconciling = false;
    let removeListener;
    let config;
    const current = () => !disposed && active(uid);
    const refresh = async (loadPlans = false) => {
      if (!current() || !config) return;
      await Promise.allSettled([verifyStatus(uid, config), refreshNative(uid, config, loadPlans)]);
      if (config.backendMode === 'production' && current() && !reconciling) {
        reconciling = true;
        void (async () => {
          try {
            for (const pending of pendingRewards(uid)) {
              if (!current()) break;
              await reconcileReward(uid, config, pending);
            }
          } finally { reconciling = false; }
        })();
      }
    };
    const start = async () => {
      config = await loadMonetizationConfig().catch(() => null);
      if (!current()) return;
      if (!config) { safeSet(uid, {loading:false}); return; }
      safeSet(uid, {config});
      await refresh(true);
      if (current() && config.apiKey) {
        await billingOperation(config, uid, current, async ({Purchases}) => {
          const callbackId = await Purchases.addCustomerInfoUpdateListener(() => {
            // Re-read using the serialized current-account SDK path rather than
            // displaying an entitlement from a previous account's callback.
            if (current()) void refresh();
          });
          removeListener = () => Purchases.removeCustomerInfoUpdateListener({listenerToRemove:callbackId});
          if (!current()) await removeListener();
        }).catch(() => {});
      }
      safeSet(uid, {loading:false});
    };
    void start();
    const onVisible = () => {
      if (!document.hidden) void refresh(refs.current.subscriptionsOpen);
    };
    const interval = setInterval(onVisible, 5*60_000);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);
    return () => { disposed = true; clearInterval(interval); document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible); if (removeListener) void removeListener().catch(() => {}); };
  }, [uid]);

  useEffect(() => {
    const {config, loading, uid:owner} = stateRef.current;
    if (!subscriptionsOpen || loading || owner !== uid || !config || !active(uid)) return;
    safeSet(uid, {message:''});
    void Promise.allSettled([verifyStatus(uid,config),refreshNative(uid,config,true)]);
  }, [subscriptionsOpen, uid]);

  async function refreshAdAvailability() {
    const {uid:owner, config} = stateRef.current;
    if (!config?.ads || !active(owner)) return;
    await verifyStatus(owner, config);
  }

  useEffect(() => {
    if (rewardsOpen) void refreshAdAvailability();
  }, [rewardsOpen, uid]);

  async function storeAction(action, displayedPlan) {
    const config = stateRef.current.uid === uid ? stateRef.current.config : null;
    if (!config?.apiKey || working.current || !active(uid) || !canShow(uid) || adsBusy()) return;
    working.current = true;
    safeSet(uid, {working:true, message:''});
    try {
      const isPurchase = action === 'purchase';
      const status = await verifyStatus(uid, config);
      if (isPurchase && config.mode === 'production' && (!config.productionPurchases || !status?.purchasesEnabled || !status.premium)) {
        safeSet(uid, {message:'Purchases are currently unavailable.'}); return;
      }
      if (isPurchase && config.mode === 'sandbox' && (!status?.purchasesEnabled || !status.premium)) {
        safeSet(uid, {message:'Store sandbox purchases are currently unavailable.'}); return;
      }
      if (isPurchase && status?.premium?.active) { safeSet(uid, {message:'Your premium subscription is already active.'}); return; }
      if (isPurchase && customerHasPremium(stateRef.current.customerInfo)) { safeSet(uid, {message:'The store already reports an active subscription. Refresh premium status shortly.'}); return; }
      if (!canShow(uid)) return;
      let message = '';
      let attemptedPurchase = false;
      let cancelled = false;
      await billingOperation(config, uid, () => active(uid), async ({Purchases, PURCHASES_ERROR_CODE}) => {
        if (!canShow(uid)) return;
        try {
          if (action === 'purchase') {
            const plans = await currentPlans(Purchases, config.platform, {iosProductIds:config.iosProductIds, codes:PURCHASES_ERROR_CODE});
            const plan = plans.find(item => item.id === displayedPlan?.id);
            safeSet(uid, {plans});
            if (!matchingStorePlan(displayedPlan, plan)) {
              message = plan
                ? 'The store updated this plan. Review the current price and offer before continuing.'
                : 'That plan is no longer available. Check the available plans.';
              return;
            }
            if (!canShow(uid)) return;
            report('checkout_started',{plan:plan.id});
            attemptedPurchase = true;
            const purchase = plan.storeProduct
              ? Purchases.purchaseStoreProduct({product:plan.storeProduct})
              : plan.option
                ? Purchases.purchaseSubscriptionOption({subscriptionOption:plan.option})
                : Purchases.purchasePackage({aPackage:plan.pkg});
            const result = await purchase;
            if (active(uid)) report('checkout_result',{outcome:'received',plan:plan.id});
            if (active(uid) && refs.current.onboarding) pendingConversion.current = uid;
            safeSet(uid, {customerInfo:result.customerInfo});
            message = 'Purchase received. Checking premium access.';
          } else if (action === 'restore') {
            report('restore_requested');
            const {customerInfo} = await Purchases.restorePurchases();
            safeSet(uid, {customerInfo});
            message = customerHasPremium(customerInfo) ? 'Purchase found. Checking premium access.' : 'No active subscription was found on this store account.';
          } else if (action === 'manage') {
            const {RevenueCatUI} = await import('@revenuecat/purchases-capacitor-ui');
            if (!canShow(uid)) return;
            report('subscription_managed');
            await RevenueCatUI.presentCustomerCenter();
          }
        } catch (error) {
          cancelled = attemptedPurchase && purchaseWasCancelled(error, PURCHASES_ERROR_CODE);
          message = purchaseMessage(error, PURCHASES_ERROR_CODE);
          if (active(uid) && isPurchase) report('checkout_result',{outcome:cancelled?'cancelled':'failed'});
          if (cancelled) return;
        }
        const info = await Purchases.getCustomerInfo().catch(() => null);
        if (info) safeSet(uid, {customerInfo:info.customerInfo});
      });
      if (cancelled) {
        safeSet(uid, {message});
        return active(uid) ? {cancelled:true} : undefined;
      }
      const verified = await verifyStatus(uid, config);
      if (verified?.premium?.active) message = 'Premium is active on your Lumora account.';
      else if (message.startsWith('Purchase received') || message.startsWith('Purchase found')) message = 'Purchase received. Premium verification is pending. Check again shortly.';
      safeSet(uid, {message});
    } catch { safeSet(uid, {message:'The store could not complete your request. Try again.'}); }
    finally { working.current = false; safeSet(uid, {working:false}); }
  }

  async function showReward() {
    const config = stateRef.current.config;
    if (!config?.ads || working.current || adsBusy() || !canShow(uid) || customerHasPremium(stateRef.current.customerInfo)) return;
    working.current=true; safeSet(uid, {working:true, message:''});
    try {
      const status = await verifyStatus(uid, config);
      if (!eligibleForAds(status, stateRef.current.customerInfo) || !canShow(uid)) throw new Error('Rewarded ads are unavailable for this account.');
      let claimId;
      if (config.ads.testing) {
        if (!reserveTestReward(localStorage, uid)) throw new Error('Test reward limit reached. Try again later.');
      } else {
        const claim = await request(refs.current.identity, config, 'beginReward', {platform:config.platform});
        if (!active(uid) || claim.adUnitId !== config.ads.rewarded || claim.rewardCoins !== BONUS_COINS) throw new Error('Rewarded ads are unavailable.');
        claimId = claim.claimId;
        updatePendingRewards(uid, [...pendingRewards(uid), claimId]);
      }
      const result = await presentAd(config,'rewarded',() => canShow(uid),claimId,async () => {
        const latest = await verifyStatus(uid,config);
        return latest?.ageBand === status.ageBand && eligibleForAds(latest, stateRef.current.customerInfo);
      }, status.ageBand);
      if (claimId && result.shown) {
        if (!await reconcileReward(uid,config,claimId,6)) safeSet(uid,{message:result.earned ? 'Reward verification is pending. Your wallet updates after Google confirms it.' : 'Reward video closed. Any completed reward will be verified before it is added.'});
      } else if (config.ads.testing && result.earned) safeSet(uid,{message:'Test video completed. Test advertisements do not credit real coins.'});
      else safeSet(uid,{message:'No reward earned. You can try again when an ad is available.'});
    } catch (error) { safeSet(uid,{message:error.message || 'No ad available right now.'}); }
    finally { working.current=false; safeSet(uid,{working:false}); }
  }

  async function sessionDismissed(sessionId, focusSeconds) {
    const {config, server, customerInfo} = stateRef.current;
    if (!active(uid) || !config?.ads || !eligibleForAds(server, customerInfo)) return;
    if (!canShowInterstitial(uid) || working.current || adsBusy()) return;
    if (!reserveInterstitial(localStorage, uid, config.backendMode, sessionId, focusSeconds)) return;
    const deadline=Date.now()+12_000;
    const interaction = new AbortController();
    let continued = false;
    const cancel = () => { if (!adPresentationBlocking()) continued = true; };
    window.addEventListener('pointerdown', cancel, {signal:interaction.signal, capture:true});
    window.addEventListener('keydown', cancel, {signal:interaction.signal, capture:true});
    try {
      await presentAd(config,'interstitial',() => !continued && Date.now()<deadline && canShowInterstitial(uid),undefined,async () => {
        const latest = await verifyStatus(uid,config);
        return latest?.ageBand === server.ageBand && eligibleForAds(latest, stateRef.current.customerInfo);
      }, server.ageBand);
    } catch { /* A missed ad does not delay the completed session or carry over. */ }
    finally { interaction.abort(); }
  }

  async function privacyOptions() {
    const {config,server} = stateRef.current;
    if (!config?.ads || !server?.adsEnabled || !adAgeOptions(server.ageBand) || !canShow(uid) || working.current) return;
    working.current=true; safeSet(uid,{working:true,message:''});
    try { safeSet(uid,{message:await openAdPrivacy(() => canShow(uid), server.ageBand) || ''}); }
    catch { safeSet(uid,{message:'Advertising privacy options are currently unavailable.'}); }
    finally { working.current=false; safeSet(uid,{working:false}); }
  }

  const view = state.uid === uid ? state : empty(uid);
  const adUnavailable = view.loading ? 'Checking reward availability…'
    : view.server?.premium?.active || customerHasPremium(view.customerInfo) ? 'Your Premium account is ad-free.'
    : !view.config?.ads ? 'Reward videos are disabled in this app build.'
    : !view.server ? 'Could not check reward availability. Try again.'
    : !view.server.adsEnabled ? 'Reward videos are currently disabled on the service.'
    : !adAgeOptions(view.server.ageBand) ? 'Reward videos require a verified eligible age.'
    : 'Could not verify subscription status. Try again.';
  return {...view, adUnavailable, refreshAdAvailability, premium:view.server?.premium?.active === true, premiumKnown:Boolean(view.server?.premium),
    nativeStore:Boolean(view.config?.apiKey), testing:view.config?.backendMode === 'test', bonusCoins:BONUS_COINS,
    purchasesAvailable:Boolean(view.config?.apiKey && (view.config.mode === 'test' || (view.config.mode === 'sandbox' && view.server?.purchasesEnabled && view.server.premium) ||
      (view.config.mode === 'production' && view.config.productionPurchases && view.server?.purchasesEnabled && view.server.premium))),
    adsAvailable:Boolean(view.config?.ads && eligibleForAds(view.server, view.customerInfo)),
    adsPrivacyAvailable:Boolean(view.config?.ads && view.server?.adsEnabled && adAgeOptions(view.server?.ageBand)),
    isBlocking:() => working.current || adPresentationBlocking(), sessionDismissed,
    buy:plan=>storeAction('purchase',plan), restore:()=>storeAction('restore'), manage:()=>storeAction('manage'), retrySubscriptions,
    showReward, privacyOptions};
}
