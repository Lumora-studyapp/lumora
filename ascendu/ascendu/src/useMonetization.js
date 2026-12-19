import {useEffect, useRef, useState} from 'react';
import {accountRequest} from './accountApi.js';
import {loadMonetizationConfig, BONUS_COINS} from './monetizationConfig.js';
import {billingOperation, customerHasPremium, logoutBilling, plansFromOffering, purchaseMessage} from './monetizationBilling.js';
import {adsBusy, adPresentationBlocking, openAdPrivacy, presentAd, refreshAdConsent, reserveInterstitial, reserveTestReward} from './monetizationAds.js';

const empty = uid => ({uid, config:null, server:null, customerInfo:null, plans:[], working:false, loading:true, message:''});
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
const eligibleForAds = (status, customerInfo) => Boolean(status?.adsEnabled && status.adult === true &&
  status.premium?.active === false && !customerHasPremium(customerInfo));

export function useMonetization({identity, getIdentity, canPresent, canPresentInterstitial, onRewardBalance}) {
  const uid = identity?.uid || null;
  const [state,setState] = useState(() => empty(uid));
  const refs = useRef({});
  refs.current = {identity, getIdentity, canPresent, canPresentInterstitial, onRewardBalance};
  const stateRef = useRef(state);
  stateRef.current = state;
  const working = useRef(false);
  const statusRevision = useRef(0);
  const active = owner => Boolean(owner && refs.current.identity?.uid === owner && refs.current.getIdentity()?.uid === owner);
  const safeSet = (owner, patch) => {
    if (active(owner)) setState(previous => previous.uid === owner ? {...previous,...patch} : previous);
  };
  const canShow = owner => active(owner) && refs.current.canPresent() && !document.hidden;
  const canShowInterstitial = owner => canShow(owner) && refs.current.canPresentInterstitial();

  async function verifyStatus(owner, config) {
    if (!active(owner)) return null;
    const revision = ++statusRevision.current;
    const result = await request(refs.current.identity, config, 'status').catch(() => null);
    if (!active(owner) || revision !== statusRevision.current) return null;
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
    await billingOperation(config, owner, () => active(owner), async ({Purchases}) => {
      const {customerInfo} = await Purchases.getCustomerInfo();
      safeSet(owner, {customerInfo});
      if (loadPlans) {
        const offering = (await Purchases.getOfferings()).current;
        safeSet(owner, {plans:plansFromOffering(offering)});
      }
    }).catch(() => { if (loadPlans) safeSet(owner, {message:'Subscription plans are currently unavailable. Try again.'}); });
  }

  useEffect(() => {
    setState(empty(uid));
    if (!uid) { void logoutBilling(); return; }
    let disposed = false;
    let reconciling = false;
    let removeListener;
    let config;
    const current = () => !disposed && active(uid);
    const refresh = async (loadPlans = false) => {
      if (!current() || !config) return;
      const [statusResult] = await Promise.allSettled([verifyStatus(uid, config), refreshNative(uid, config, loadPlans)]);
      if (config.ads && current() && statusResult.status === 'fulfilled' &&
          eligibleForAds(statusResult.value, stateRef.current.customerInfo)) void refreshAdConsent();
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
      if (!current() || !config) return;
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
    const onVisible = () => { if (!document.hidden) void refresh(); };
    const interval = setInterval(onVisible, 5*60_000);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);
    return () => { disposed = true; clearInterval(interval); document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible); if (removeListener) void removeListener().catch(() => {}); };
  }, [uid]);

  async function storeAction(action, planId) {
    const config = stateRef.current.uid === uid ? stateRef.current.config : null;
    if (!config?.apiKey || working.current || !active(uid) || !canShow(uid) || adsBusy()) return;
    working.current = true;
    safeSet(uid, {working:true, message:''});
    try {
      const isPurchase = action === 'purchase' || action === 'paywall';
      const status = await verifyStatus(uid, config);
      if (isPurchase && config.mode === 'production' && (!config.productionPurchases || !status?.purchasesEnabled || !status.premium)) {
        safeSet(uid, {message:'Purchases are currently unavailable.'}); return;
      }
      if (isPurchase && config.mode === 'sandbox' && !status?.purchasesEnabled) {
        safeSet(uid, {message:'Store sandbox purchases are currently unavailable.'}); return;
      }
      if (isPurchase && status?.premium?.active) { safeSet(uid, {message:'Your premium subscription is already active.'}); return; }
      if (isPurchase && customerHasPremium(stateRef.current.customerInfo)) { safeSet(uid, {message:'The store already reports an active subscription. Refresh premium status shortly.'}); return; }
      if (!canShow(uid)) return;
      let message = '';
      await billingOperation(config, uid, () => active(uid), async ({Purchases, PURCHASES_ERROR_CODE}) => {
        if (!canShow(uid)) return;
        try {
          if (action === 'purchase') {
            const latest = (await Purchases.getOfferings()).current;
            const plan = plansFromOffering(latest).find(item => item.id === planId);
            if (!plan) throw new Error('Subscription plan unavailable.');
            if (!canShow(uid)) return;
            const result = await Purchases.purchasePackage({aPackage:plan.pkg});
            safeSet(uid, {customerInfo:result.customerInfo});
            message = 'Purchase received. Checking premium access.';
          } else if (action === 'restore') {
            const {customerInfo} = await Purchases.restorePurchases();
            safeSet(uid, {customerInfo});
            message = customerHasPremium(customerInfo) ? 'Purchase found. Checking premium access.' : 'No active subscription was found on this store account.';
          } else if (action === 'manage') {
            const {RevenueCatUI} = await import('@revenuecat/purchases-capacitor-ui');
            if (!canShow(uid)) return;
            await RevenueCatUI.presentCustomerCenter();
          } else if (action === 'paywall') {
            const offering = (await Purchases.getOfferings()).current;
            if (!offering || !canShow(uid)) return;
            const {RevenueCatUI} = await import('@revenuecat/purchases-capacitor-ui');
            const result = await RevenueCatUI.presentPaywall({offering});
            message = result?.result === 'CANCELLED' ? 'Purchase cancelled.' : '';
          }
        } catch (error) { message = purchaseMessage(error, PURCHASES_ERROR_CODE); }
        const info = await Purchases.getCustomerInfo().catch(() => null);
        if (info) safeSet(uid, {customerInfo:info.customerInfo});
      });
      const verified = await verifyStatus(uid, config);
      if (verified?.premium?.active) message = 'Premium is active on your Lumora account.';
      else if (message.startsWith('Purchase received') || message.startsWith('Purchase found')) message = 'Purchase received. Premium verification is pending. Check again shortly.';
      safeSet(uid, {message});
    } catch { safeSet(uid, {message:'The store could not complete your request. Try again.'}); }
    finally { working.current = false; safeSet(uid, {working:false}); }
  }

  async function confirmAdvertisingAge(birthDate) {
    const config = stateRef.current.config;
    if (!config?.ads || working.current || !canShow(uid)) return;
    working.current = true;
    safeSet(uid,{working:true,message:''});
    try {
      const result = await request(refs.current.identity, config, 'confirmAdvertisingAge', {birthDate});
      await verifyStatus(uid, config);
      if (result.adult !== true) safeSet(uid,{message:'Advertising is unavailable for this account.'});
    } catch (error) { safeSet(uid,{message:error.message || 'Age could not be checked. Try again.'}); }
    finally { working.current = false; safeSet(uid,{working:false}); }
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
        return eligibleForAds(latest, stateRef.current.customerInfo);
      });
      if (claimId && result.shown) {
        if (!await reconcileReward(uid,config,claimId,6)) safeSet(uid,{message:result.earned ? 'Reward verification is pending. Your wallet updates after Google confirms it.' : 'Reward video closed. Any completed reward will be verified before it is added.'});
      } else if (config.ads.testing && result.earned) safeSet(uid,{message:'Test video completed. Test advertisements do not credit real coins.'});
      else safeSet(uid,{message:'No reward earned. You can try again when an ad is available.'});
    } catch (error) { safeSet(uid,{message:error.message || 'No ad available right now.'}); }
    finally { working.current=false; safeSet(uid,{working:false}); }
  }

  async function sessionDismissed(sessionId) {
    const {config, customerInfo} = stateRef.current;
    if (!sessionId || !config?.ads || working.current || adsBusy() || !canShowInterstitial(uid) || customerHasPremium(customerInfo)) return;
    const status = await verifyStatus(uid, config);
    if (!eligibleForAds(status, stateRef.current.customerInfo) || !canShowInterstitial(uid) || working.current || adsBusy()) return;
    if (!reserveInterstitial(localStorage,uid,config.backendMode,sessionId)) return;
    try {
      await presentAd(config,'interstitial',() => canShowInterstitial(uid),undefined,async () => {
        const latest = await verifyStatus(uid,config);
        return eligibleForAds(latest, stateRef.current.customerInfo);
      });
    } catch { /* The study save and navigation have already completed. */ }
  }

  async function privacyOptions() {
    const {config,server} = stateRef.current;
    if (!config?.ads || !server?.adsEnabled || server.adult !== true || !canShow(uid) || working.current) return;
    working.current=true; safeSet(uid,{working:true,message:''});
    try { safeSet(uid,{message:await openAdPrivacy(() => canShow(uid)) || ''}); }
    catch { safeSet(uid,{message:'Advertising privacy options are currently unavailable.'}); }
    finally { working.current=false; safeSet(uid,{working:false}); }
  }

  const view = state.uid === uid ? state : empty(uid);
  return {...view, premium:view.server?.premium?.active === true, premiumKnown:Boolean(view.server?.premium),
    nativeStore:Boolean(view.config?.apiKey), testing:view.config?.backendMode === 'test', bonusCoins:BONUS_COINS,
    purchasesAvailable:Boolean(view.config?.apiKey && (view.config.mode === 'test' || (view.config.mode === 'sandbox' && view.server?.purchasesEnabled) ||
      (view.config.mode === 'production' && view.config.productionPurchases && view.server?.purchasesEnabled && view.server.premium))),
    adsAvailable:Boolean(view.config?.ads && eligibleForAds(view.server, view.customerInfo)),
    adsConfigured:Boolean(view.config?.ads && view.server?.adsEnabled),
    adsPrivacyAvailable:Boolean(view.config?.ads && view.server?.adsEnabled && view.server?.adult === true),
    confirmAdvertisingAge,
    isBlocking:() => working.current || adPresentationBlocking(), sessionDismissed,
    refresh:async () => { if (view.config && active(uid)) await Promise.allSettled([verifyStatus(uid,view.config),refreshNative(uid,view.config,true)]); },
    buy:planId=>storeAction('purchase',planId), restore:()=>storeAction('restore'), manage:()=>storeAction('manage'),
    paywall:()=>storeAction('paywall'), showReward, privacyOptions};
}
