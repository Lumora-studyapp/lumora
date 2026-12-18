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

// The environment is a server-side decision; test and production never share a customer ID.
async function readRevenueCatPremium(uid, mode, env = process.env, fetcher = fetch) {
  if (mode === 'test' && env.LUMORA_ALLOW_TEST_MONETIZATION !== 'true') return null;
  const project = env.LUMORA_REVENUECAT_PROJECT_ID;
  const secret = env.LUMORA_REVENUECAT_SECRET_KEY;
  if (!project || !secret) return null;
  const path = '/v2/projects/' + encodeURIComponent(project) + '/customers/' + encodeURIComponent(billingCustomerId(uid, mode)) + '/subscriptions';
  const environment = mode === 'test' ? 'sandbox' : 'production';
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
    if (response.status === 404 && subscriptions.length === 0) return { active:false, expiresAt:null, renewing:false };
    if (!response.ok) throw new Error('RevenueCat subscription service unavailable');
    const data = await response.json();
    if (!Array.isArray(data.items)) throw new Error('Invalid RevenueCat response');
    subscriptions.push(...data.items.filter(item => item.environment === environment));
    next = data.next_page;
  }
  return subscriptionAccess(subscriptions);
}

module.exports = { PREMIUM_ENTITLEMENT, billingCustomerId, subscriptionAccess, readRevenueCatPremium };
