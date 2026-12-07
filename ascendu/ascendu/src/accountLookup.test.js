import test from 'node:test';
import assert from 'node:assert/strict';
import { lookupAccountMapping } from './accountLookup.js';

test('existing accounts can sign in before directory rules are deployed', async () => {
  assert.equal(await lookupAccountMapping(
    async () => { throw Object.assign(new Error('Denied'), {code:'permission-denied'}); },
    async () => 'existing_user',
  ), 'existing_user');
});
test('directory match avoids legacy lookup', async () => {
  assert.equal(await lookupAccountMapping(async () => 'user', async () => { throw new Error('unexpected'); }), 'user');
});
test('missing directory entry checks legacy accounts', async () => {
  assert.equal(await lookupAccountMapping(async () => null, async () => 'legacy'), 'legacy');
});
test('failed authoritative lookup is not mistaken for a new account', async () => {
  await assert.rejects(lookupAccountMapping(async () => null, async () => { throw new Error('offline'); }), /offline/);
});
test('network failures remain errors', async () => {
  await assert.rejects(lookupAccountMapping(async () => { throw new Error('offline'); }, async () => null), /offline/);
});
