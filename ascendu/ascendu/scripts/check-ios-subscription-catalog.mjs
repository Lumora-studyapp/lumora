import { createPrivateKey, sign } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const origin = 'https://api.appstoreconnect.apple.com';
const supportedStates = new Set(['READY_TO_SUBMIT', 'WAITING_FOR_REVIEW', 'IN_REVIEW', 'PENDING_BINARY_APPROVAL', 'APPROVED']);

function integrationToken(env) {
  const { APP_STORE_CONNECT_ISSUER_ID: issuer, APP_STORE_CONNECT_KEY_IDENTIFIER: kid,
    APP_STORE_CONNECT_PRIVATE_KEY: pem } = env;
  if (!issuer || !kid || !pem) return null;
  const key = createPrivateKey(pem.replace(/\\n/g, '\n'));
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const claims = encode({ iss: issuer, iat: now, exp: now + 240, aud: 'appstoreconnect-v1' });
  const payload = encode({ alg: 'ES256', kid, typ: 'JWT' }) + '.' + claims;
  return payload + '.' + sign('sha256', Buffer.from(payload), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
}

async function list(path, token, fetcher) {
  let next = new URL(path, origin);
  const rows = [];
  for (let page = 0; next && page < 10; page++) {
    if (next.origin !== origin) throw new Error('Apple returned an unexpected pagination address.');
    const response = await fetcher(next, {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error('App Store Connect returned HTTP ' + response.status + ' for ' + next.pathname.split('/').at(-1) + '.');
    const result = await response.json();
    if (!Array.isArray(result.data)) throw new Error('Apple returned an incomplete catalog response.');
    rows.push(...result.data);
    next = result.links?.next ? new URL(result.links.next, origin) : null;
  }
  if (next) throw new Error('The Apple catalog check reached its pagination limit.');
  return rows;
}

export async function inspectAppleCatalog(bundleId, token, fetcher = fetch) {
  const query = new URLSearchParams({ 'filter[bundleId]': bundleId, 'fields[apps]': 'bundleId' });
  const apps = await list('/v1/apps?' + query, token, fetcher);
  const app = apps.find(item => item.attributes?.bundleId === bundleId);
  if (!app) return null;
  const groups = await list('/v1/apps/' + encodeURIComponent(app.id) + '/subscriptionGroups', token, fetcher);
  return (await Promise.all(groups.map(async group => {
    const path = '/v1/subscriptionGroups/' + encodeURIComponent(group.id) + '/subscriptions';
    const products = await list(path + '?fields%5Bsubscriptions%5D=productId,subscriptionPeriod,state', token, fetcher);
    return products.map(item => item.attributes).filter(item =>
      /^[A-Za-z0-9._-]+$/.test(item?.productId ?? '') &&
      ['ONE_MONTH','ONE_YEAR'].includes(item.subscriptionPeriod));
  }))).flat();
}

export function describeAppleCatalog(bundleId, products, configured = {}) {
  if (!products) return [`No App Store Connect app was visible for ${bundleId}. Check the integration and the RevenueCat Apple app bundle ID.`];
  if (!products.length) return [`Apple lists no monthly or annual subscriptions for ${bundleId}. Check the subscription group in App Store Connect.`];
  const lines = [`App Store Connect subscription products for ${bundleId}:`];
  for (const product of products) {
    const period = product.subscriptionPeriod === 'ONE_MONTH' ? 'Monthly' : 'Annual';
    const state = /^[A-Z_]+$/.test(product.state ?? '') ? product.state : 'status unavailable';
    lines.push(`  ${period}: ${product.productId} (${state})`);
  }
  for (const [period, expected] of [['ONE_MONTH', configured.monthly], ['ONE_YEAR', configured.annual]]) {
    const matching = products.filter(product => product.subscriptionPeriod === period);
    const label = period === 'ONE_MONTH' ? 'Monthly' : 'Annual';
    if (expected && !matching.some(product => product.productId === expected)) {
      lines.push(`The configured ${label} fallback does not match an Apple product with that renewal period.`);
    }
    if (!matching.some(product => supportedStates.has(product.state))) {
      lines.push(`No ${label} product has a ready or reviewable status. Check product metadata and availability in App Store Connect.`);
    }
  }
  if (!configured.monthly || !configured.annual) {
    lines.push('The StoreKit fallback needs both exact product IDs. Set them after confirming both products are attached to lumora_premium in RevenueCat.');
  }
  lines.push('This check reads Apple product records. Confirm RevenueCat package mapping and price delivery on a signed device.');
  return lines;
}

async function main(bundleId, env = process.env) {
  if (!/^[A-Za-z0-9.-]+$/.test(bundleId ?? '')) {
    console.warn('Apple catalog check skipped because the bundle ID was missing or invalid.');
    return;
  }
  let token;
  try { token = integrationToken(env); }
  catch { console.warn('Apple catalog check could not read the App Store Connect integration key.'); return; }
  if (!token) {
    console.warn('Apple catalog check skipped because Codemagic did not expose the App Store Connect integration credentials to this build step.');
    return;
  }
  try {
    const products = await inspectAppleCatalog(bundleId, token);
    console.log(describeAppleCatalog(bundleId, products, {
      monthly: env.VITE_LUMORA_IOS_MONTHLY_PRODUCT_ID,
      annual: env.VITE_LUMORA_IOS_ANNUAL_PRODUCT_ID,
    }).join('\n'));
  } catch (error) {
    // Report only locally generated status text. Provider errors can contain request details.
    const message = /^App Store Connect returned HTTP \d{3} for [A-Za-z]+\.$/.test(error.message)
      ? error.message : 'The Apple catalog request could not be completed.';
    console.warn(message);
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await main(process.argv[2]);
}
