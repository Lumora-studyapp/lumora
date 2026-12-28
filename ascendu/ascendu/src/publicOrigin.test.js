import assert from 'node:assert/strict';
import test from 'node:test';
import { publicOrigin } from './publicOrigin.js';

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
