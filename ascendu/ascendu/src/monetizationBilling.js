import { PREMIUM_ENTITLEMENT, revenueCatId } from './monetizationConfig.js';

let queue = Promise.resolve();
let configuredKey;

function serialized(operation) {
  const result = queue.then(operation);
  queue = result.catch(() => {});
  return result;
}

export function billingOperation(config, uid, isCurrent, operation) {
  return serialized(async () => {
    if (!config?.apiKey || !uid || !isCurrent()) throw new Error('Purchases are unavailable.');
    const sdk = await import('@revenuecat/purchases-capacitor');
    const {Purchases, ENTITLEMENT_VERIFICATION_MODE} = sdk;
    const appUserID = revenueCatId(uid, config);
    if (configuredKey && configuredKey !== config.apiKey) throw new Error('Restart Lumora after changing purchase configuration.');
    if (!(await Purchases.isConfigured()).isConfigured) {
      await Purchases.configure({apiKey:config.apiKey, appUserID, entitlementVerificationMode:ENTITLEMENT_VERIFICATION_MODE.INFORMATIONAL});
      configuredKey = config.apiKey;
    } else if ((await Purchases.getAppUserID()).appUserID !== appUserID) {
      await Purchases.logIn({appUserID});
    }
    if (!isCurrent() || (await Purchases.getAppUserID()).appUserID !== appUserID) throw new Error('Your signed-in account changed. Please try again.');
    return operation(sdk);
  });
}

export function logoutBilling() {
  return serialized(async () => {
    if (!configuredKey) return;
    const {Purchases} = await import('@revenuecat/purchases-capacitor');
    if ((await Purchases.isConfigured()).isConfigured && !(await Purchases.isAnonymous()).isAnonymous) await Purchases.logOut();
  }).catch(() => {});
}

export function customerHasPremium(info) {
  const entitlement = info?.entitlements?.active?.[PREMIUM_ENTITLEMENT];
  return Boolean(entitlement && entitlement.isActive !== false && entitlement.verification !== 'FAILED' && info.entitlements.verification !== 'FAILED');
}

function recurringPackage(packages, type, period) {
  const standard = packages.find(item => item.packageType === type);
  if (standard) return standard;
  const matching = packages.filter(item => item.packageType === 'CUSTOM' &&
    item.product?.subscriptionPeriod === period && item.product.priceString);
  return matching.length === 1 ? matching[0] : undefined;
}

export function plansFromOffering(offering) {
  const packages = offering?.availablePackages || [];
  return [
    {id:'monthly', name:'Monthly', period:'month', pkg:offering?.monthly || recurringPackage(packages, 'MONTHLY', 'P1M')},
    {id:'yearly', name:'Yearly', period:'year', pkg:offering?.annual || recurringPackage(packages, 'ANNUAL', 'P1Y')},
  ].filter(plan => plan.pkg?.product?.priceString).map(plan => ({...plan, offeringId:offering.identifier}));
}

const productFor = plan => plan?.pkg?.product ?? plan?.storeProduct;

export function matchingStorePlan(displayed, latest) {
  const before = productFor(displayed);
  const after = productFor(latest);
  return Boolean(before && after && displayed.terms === latest.terms && displayed.id === latest.id &&
    displayed.offeringId === latest.offeringId && Boolean(displayed.pkg) === Boolean(latest.pkg) &&
    displayed.pkg?.identifier === latest.pkg?.identifier &&
    before.identifier === after.identifier && before.priceString === after.priceString &&
    before.currencyCode === after.currencyCode && before.price === after.price);
}

function hasStoreCode(error, code) {
  return code != null && error?.code != null && String(error.code) === String(code);
}

export function purchaseWasCancelled(error, codes) {
  return error?.userCancelled === true || hasStoreCode(error, codes?.PURCHASE_CANCELLED_ERROR);
}

export function storePlanError(error, codes, platform) {
  if (error?.code === 'LUMORA_IOS_PRODUCTS_MISSING') {
    return 'Apple’s store didn’t return Lumora’s subscription plans. Please try again later.';
  }
  if (error?.code === 'LUMORA_IOS_PRODUCT_DETAILS') {
    return 'Apple returned subscription plans without a supported renewal period or price.';
  }
  if (hasStoreCode(error, codes?.INVALID_CREDENTIALS_ERROR)) {
    return 'The subscription store could not verify Lumora’s billing setup (RC-11).';
  }
  if (hasStoreCode(error, codes?.CONFIGURATION_ERROR)) {
    return platform === 'ios'
      ? 'Apple did not return the subscription catalog (RC-23).'
      : 'The store catalog could not be configured.';
  }
  if (hasStoreCode(error, codes?.NETWORK_ERROR) || hasStoreCode(error, codes?.OFFLINE_CONNECTION_ERROR)) {
    return 'Could not reach the subscription store. Check your connection and try again.';
  }
  return 'Could not load subscription plans from the store.';
}

export function purchaseMessage(error, codes) {
  if (purchaseWasCancelled(error, codes)) return 'Purchase cancelled.';
  if (hasStoreCode(error, codes?.PAYMENT_PENDING_ERROR)) return 'Payment is pending approval. Premium will update when it is verified.';
  return 'The store could not complete your request. Please try again.';
}

function phaseLength(unit, count, cycles = 1) {
  const label = unit?.toLowerCase();
  const total = count * (cycles ?? 1);
  if (!['day', 'week', 'month', 'year'].includes(label) || !Number.isInteger(total) || total < 1) return '';
  if (label === 'week' && total === 1) return '7 days';
  return total + ' ' + label + (total === 1 ? '' : 's');
}

// Use the SDK's selected Play option throughout. Eligibility on Apple is
// evaluated per product and can change while a sheet is open.
export async function currentPlans(Purchases, platform, {iosProductIds, codes} = {}) {
  const canUseStoreProducts = platform === 'ios' && iosProductIds;
  let plans;
  try {
    const offerings = await Purchases.getOfferings();
    const offering = offerings.current ?? (platform === 'ios' ? offerings.all?.default : undefined);
    plans = plansFromOffering(offering);
  } catch (error) {
    if (!canUseStoreProducts || !hasStoreCode(error, codes?.CONFIGURATION_ERROR)) throw error;
    plans = [];
  }
  if (plans.length < 2 && canUseStoreProducts) {
    const missingPlans = [
      {id:'monthly', name:'Monthly', period:'month', intervals:['P1M']},
      {id:'yearly', name:'Yearly', period:'year', intervals:['P1Y', 'P12M']},
    ].filter(candidate => !plans.some(plan => plan.id === candidate.id));
    const productIdentifiers = missingPlans.map(plan => iosProductIds[plan.id]);
    let products = [];
    try {
      ({products} = await Purchases.getProducts({productIdentifiers}));
    } catch (error) {
      if (!plans.length) throw error;
    }
    const storePlans = missingPlans.flatMap(({intervals, ...plan}) => {
      const storeProduct = products.find(product => product.identifier === iosProductIds[plan.id] &&
        intervals.includes(product.subscriptionPeriod) && product.priceString);
      return storeProduct ? [{...plan, storeProduct}] : [];
    });
    plans = [...plans, ...storePlans];
    if (!plans.length) {
      const hasRequestedProducts = products.some(product => productIdentifiers.includes(product.identifier));
      throw Object.assign(new Error('No usable Apple subscriptions'), {
        code: hasRequestedProducts ? 'LUMORA_IOS_PRODUCT_DETAILS' : 'LUMORA_IOS_PRODUCTS_MISSING',
      });
    }
  }
  let eligibility = {};
  if (platform === 'ios' && plans.length) {
    const productIdentifiers = plans.map(plan => productFor(plan).identifier);
    try {
      eligibility = await Purchases.checkTrialOrIntroductoryPriceEligibility({productIdentifiers}) ?? {};
    } catch { /* The full-price plan is still available without trial eligibility. */ }
  }
  return plans.map(plan => {
    const product = productFor(plan);
    const option = platform === 'android' ? product.defaultOption : null;
    const eligible = eligibility[product.identifier]?.status === 2;
    const intro = eligible ? product.introPrice : null;
    const phases = option?.pricingPhases || [];
    const offers = option ? phases.slice(0, -1).map(phase => ({
      duration: phaseLength(phase.billingPeriod.unit, phase.billingPeriod.value, phase.billingCycleCount),
      free: phase.price.amountMicros === 0, price: phase.price.formatted,
      cycles: phase.billingCycleCount || 1,
    })) : intro ? [{
      duration: phaseLength(intro.periodUnit, intro.periodNumberOfUnits, intro.cycles),
      free: intro.price === 0, price: intro.priceString, cycles: intro.cycles,
    }] : [];
    const price = option?.fullPricePhase?.price.formatted || product.priceString;
    const terms = JSON.stringify([product.subscriptionPeriod, eligible, option?.id, price,
      intro && [intro.periodUnit, intro.periodNumberOfUnits, intro.cycles, intro.price, intro.priceString],
      phases.map(({billingPeriod, billingCycleCount, price, recurrenceMode}) =>
        [billingPeriod.unit, billingPeriod.value, billingCycleCount, recurrenceMode, price.amountMicros, price.currencyCode, price.formatted]),
    ]);
    return {...plan, option, price, terms, offers: offers.filter(offer => offer.duration)};
  });
}
