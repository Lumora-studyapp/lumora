const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { retiredRecovery } = require('../retiredRecovery.cjs');
class HttpsError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
test('all three deployed recovery names reject without touching identity or storage', async () => {
  const forbidden = new Proxy({}, { get() { throw new Error('Unexpected service access'); } });
  const exported = {};
  const factories = new Proxy({}, { get: () => () => ({}) });
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../index.js'), 'utf8'), {
    exports: exported,
    require(name) {
      if (name === 'firebase-functions/v2/https') return { onCall: (...args) => args.at(-1), HttpsError };
      if (name === 'firebase-admin/app') return { initializeApp() {} };
      if (name === 'firebase-admin/auth') return { getAuth: () => forbidden };
      if (name === 'firebase-admin/firestore') return { getFirestore: () => forbidden };
      if (name === 'firebase-admin/storage') return { getStorage: () => forbidden };
      if (name === './retiredRecovery.cjs') return { retiredRecovery };
      if (name === 'firebase-functions/v2/firestore') return { onDocumentDeleted: () => null };
      if (name === 'firebase-functions/params') return { defineSecret: () => null };
      return factories;
    },
  });
  for (const name of ['getRecoveryQuestion', 'resetUsernamePassword', 'setRecoveryQuestion']) {
    for (const request of [undefined, {data: forbidden}, {auth: forbidden, data: forbidden}]) {
      await assert.rejects(exported[name](request), error =>
        error.code === 'failed-precondition' && /email password-reset link/.test(error.message));
    }
  }
});
