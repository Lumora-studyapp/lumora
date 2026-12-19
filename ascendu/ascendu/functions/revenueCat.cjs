const PREMIUM_ENTITLEMENT = 'lumora_premium';

function billingCustomerId(uid, mode) {
  return mode === 'test' ? 'lumora-test:' + uid : uid;
}

function subscriptionAccess(subscriptions) {
  const eligible = subscriptions.filter(subscription => subscription?.gives_access === true &&
    subscription.entitlements?.items?.some(entitlement => entitlement.lookup_key === PREMIUM_ENTITLEMENT));
  if (!eligible.length) return { active:false, expiresAt:null, renewing:false };
  return {
    active:true,
    expiresAt:eligible.some(subscription => subscription.ends_at === null) ? null : Math.max(...eligible.map(subscription => subscription.ends_at || 0)),
    renewing:eligible.some(subscription => ['will_renew', 'will_change_product', 'has_already_renewed'].includes(subscription.auto_renewal_status)),
  };
}

async function readSubscriptions(customerId, environment, env, fetcher) {
  const project = env.LUMORA_REVENUECAT_PROJECT_ID;
  const secret = env.LUMORA_REVENUECAT_SECRET_KEY;
  const path = '/v2/projects/' + encodeURIComponent(project) + '/customers/' + encodeURIComponent(customerId) + '/subscriptions';
  let next = 'https://api.revenuecat.com' + path + '?environment=' + environment + '&limit=100';
  const signal = AbortSignal.timeout(8000);
  const subscriptions = [];
  const seen = new Set();
  while (next) {
    const url = new URL(next, 'https://api.revenuecat.com');
    if (url.origin !== 'https://api.revenuecat.com' || url.pathname !== path || seen.has(url.href) || seen.size >= 20) throw new Error('Unexpected RevenueCat pagination');
    url.searchParams.set('environment', environment);
    seen.add(url.href);
    const response = await fetcher(url, { headers:{ Authorization:'Bearer ' + secret }, signal });
    if (response.status === 404 && seen.size === 1) return { active:false, expiresAt:null, renewing:false };
    if (!response.ok) throw new Error('RevenueCat subscription service unavailable');
    const data = await response.json();
    if (!Array.isArray(data.items)) throw new Error('Invalid RevenueCat response');
    subscriptions.push(...data.items.filter(item => item.environment === environment));
    next = data.next_page;
  }
  return subscriptionAccess(subscriptions);
}

// Test builds use separate customer IDs. The actual App Store review build
// may use a store sandbox receipt with its regular Firebase UID.
async function readRevenueCatPremium(uid, mode, env = process.env, fetcher = fetch) {
  const testEnabled = env.LUMORA_ALLOW_TEST_MONETIZATION === 'true';
  if (!env.LUMORA_REVENUECAT_PROJECT_ID || !env.LUMORA_REVENUECAT_SECRET_KEY || (mode === 'test' && !testEnabled)) return null;
  const customerId = billingCustomerId(uid, mode);
  const environment = mode === 'test' ? 'sandbox' : 'production';
  const premium = await readSubscriptions(customerId, environment, env, fetcher);
  if (mode === 'production' && !premium.active && testEnabled &&
      (env.LUMORA_REVENUECAT_SANDBOX_UIDS || '').split(',').map(id => id.trim()).includes(uid)) {
    return readSubscriptions(customerId, 'sandbox', env, fetcher);
  }
  return premium;
}

module.exports = { PREMIUM_ENTITLEMENT, billingCustomerId, subscriptionAccess, readRevenueCatPremium };
