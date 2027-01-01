import assert from 'node:assert/strict';
import test from 'node:test';
import { nativeAccountOrigin, publicOrigin } from './publicOrigin.js';

test('native account requests default to the published Lumora app', () => {
  assert.equal(publicOrigin(true, ''), 'https://lumora-omega-brown.vercel.app');
  assert.equal(publicOrigin(false, ''), '');
});

test('configured service origins require HTTPS without URL credentials', () => {
  assert.equal(publicOrigin(true, ' https://stage.example.test/delete-account '), 'https://stage.example.test');
  for (const value of ['http://stage.example.test', 'https://user:password@stage.example.test', 'invalid']) {
    assert.equal(publicOrigin(true, value), '');
  }
});

test('a signed build can route monetization to the AdMob and RevenueCat backend', () => {
  const billingOrigin = 'https://lumora-one.vercel.app';
  assert.equal(nativeAccountOrigin('monetization', billingOrigin), billingOrigin);
  assert.equal(nativeAccountOrigin('monetization', 'http://lumora-one.vercel.app'), '');
  assert.equal(nativeAccountOrigin('monetization', ''), publicOrigin(true));
  assert.equal(nativeAccountOrigin('account', billingOrigin), publicOrigin(true));
});
