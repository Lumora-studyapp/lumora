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

export function plansFromOffering(offering) {
  const packages = offering?.availablePackages || [];
  return [
    {id:'monthly', name:'Monthly', period:'month', pkg:offering?.monthly || packages.find(item => item.packageType === 'MONTHLY')},
    {id:'yearly', name:'Yearly', period:'year', pkg:offering?.annual || packages.find(item => item.packageType === 'ANNUAL')},
  ].filter(plan => plan.pkg?.product?.priceString).map(plan => ({...plan, offeringId:offering.identifier}));
}

export function matchingStorePlan(displayed, latest) {
  return Boolean(displayed && latest && displayed.id === latest.id &&
    displayed.offeringId === latest.offeringId && displayed.pkg.identifier === latest.pkg.identifier &&
    displayed.pkg.product.identifier === latest.pkg.product.identifier &&
    displayed.pkg.product.priceString === latest.pkg.product.priceString &&
    displayed.pkg.product.currencyCode === latest.pkg.product.currencyCode &&
    displayed.pkg.product.price === latest.pkg.product.price);
}

export function purchaseMessage(error, codes) {
  if (error?.userCancelled || String(error?.code) === String(codes.PURCHASE_CANCELLED_ERROR)) return 'Purchase cancelled.';
  if (String(error?.code) === String(codes.PAYMENT_PENDING_ERROR)) return 'Payment is pending approval. Premium will update when it is verified.';
  return 'The store could not complete your request. Please try again.';
}
