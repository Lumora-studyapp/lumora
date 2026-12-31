import test from 'node:test';
import assert from 'node:assert/strict';
import { describeAppleCatalog, inspectAppleCatalog } from '../scripts/check-ios-subscription-catalog.mjs';

test('Apple catalog check reads the matching bundle, all groups and both recurring products', async () => {
  const calls = [];
  const bundle = 'com.lumorastudy.app';
  const fixture = {
    '/v1/apps': [{ id: 'fixture-app', attributes: { bundleId: bundle } }],
    '/v1/apps/fixture-app/subscriptionGroups': [{ id: 'fixture-group' }],
    '/v1/subscriptionGroups/fixture-group/subscriptions': [
      { attributes: { productId: 'study.monthly', subscriptionPeriod: 'ONE_MONTH', state: 'READY_TO_SUBMIT' } },
      { attributes: { productId: 'study.annual', subscriptionPeriod: 'ONE_YEAR', state: 'APPROVED' } },
      { attributes: { productId: 'study.weekly', subscriptionPeriod: 'ONE_WEEK', state: 'APPROVED' } },
    ],
  };
  const products = await inspectAppleCatalog(bundle, 'test-token', async (url, options) => {
    assert.equal(url.origin, 'https://api.appstoreconnect.apple.com');
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    assert.equal(options.redirect, 'error');
    if (url.pathname === '/v1/apps') assert.equal(url.searchParams.get('filter[bundleId]'), bundle);
    calls.push(url.pathname);
    return { ok: true, json: async () => ({ data: fixture[url.pathname] }) };
  });
  assert.deepEqual(calls, Object.keys(fixture));
  assert.deepEqual(products.map(product => product.productId), ['study.monthly', 'study.annual']);
  const report = describeAppleCatalog(bundle, products, { monthly: 'study.annual', annual: 'study.annual' }).join('\n');
  assert.match(report, /Monthly fallback does not match/);
  assert.doesNotMatch(report, /Annual fallback does not match/);
});

test('Apple pagination cannot forward the integration token to another host', async () => {
  let calls = 0;
  await assert.rejects(inspectAppleCatalog('com.lumorastudy.app', 'test-token', async () => {
    calls++;
    return { ok: true, json: async () => ({ data: [], links: { next: 'https://example.com/catalog' } }) };
  }), /unexpected pagination address/);
  assert.equal(calls, 1);
});

test('an inaccessible app and an empty catalog are explained separately', () => {
  assert.match(describeAppleCatalog('com.lumorastudy.app', null).join(' '), /No App Store Connect app was visible/);
  assert.match(describeAppleCatalog('com.lumorastudy.app', []).join(' '), /no monthly or annual subscriptions/);
});
