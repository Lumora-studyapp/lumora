import assert from 'node:assert/strict';
import test from 'node:test';
import { firebaseKeys, readLumoraConfig } from './firebaseConfig.js';

const demoEnv = Object.fromEntries(Object.values(firebaseKeys).map(key => [key, 'local-audit-value']));
demoEnv.VITE_FIREBASE_PROJECT_ID = 'lumora-c8437';

test('iOS build configuration accepts complete Lumora settings', () => {
  const config = readLumoraConfig(demoEnv);
  assert.equal(config.projectId, 'lumora-c8437');
  assert.equal(config.apiKey, 'local-audit-value');
});

test('iOS build configuration rejects missing, placeholder and other-project settings', () => {
  const invalid = {
    ...demoEnv,
    VITE_FIREBASE_API_KEY: '[sensitive]',
    VITE_FIREBASE_AUTH_DOMAIN: '',
    VITE_FIREBASE_PROJECT_ID: 'demo-other-project',
    VITE_FIREBASE_APP_ID: '${FIREBASE_APP_ID}',
  };
  assert.throws(() => readLumoraConfig(invalid), error => {
    assert.equal(error.code, 'lumora/configuration');
    for (const key of ['VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_AUTH_DOMAIN', 'VITE_FIREBASE_PROJECT_ID', 'VITE_FIREBASE_APP_ID']) assert.ok(error.message.includes(key));
    assert.ok(!error.message.includes('demo-other-project'));
    assert.ok(!error.message.includes('local-audit-value'));
    return true;
  });
});
