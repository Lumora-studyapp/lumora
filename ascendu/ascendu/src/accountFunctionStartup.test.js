import { execFileSync } from 'node:child_process';
import test from 'node:test';

test('the account function starts when the runtime requires CommonJS-compatible dependencies', () => {
  execFileSync(process.execPath, ['--no-experimental-require-module', '--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import account from './api/account.js';

    for (const [method, expected] of [['GET', 405], ['POST', 401]]) {
      let body;
      const response = {
        setHeader() {},
        end(raw) { body = JSON.parse(raw); },
      };
      await account({ method, headers: {} }, response);
      assert.equal(response.statusCode, expected);
      assert.equal(body.ok, false);
    }
  `], { cwd: new URL('../', import.meta.url) });
});

test('the account identity pool supplies the iterable metadata required by Firestore gRPC', async () => {
  const { IdentityPoolClient } = await import('google-auth-library');
  const { strict: assert } = await import('node:assert');
  const client = new IdentityPoolClient({
    audience: 'fixture',
    subject_token_type: 'urn:ietf:params:oauth:token-type:jwt',
    subject_token_supplier: { getSubjectToken() { throw new Error('Unexpected token exchange'); } },
  });
  client.setCredentials({ access_token: 'fixture', expiry_date: Date.now() + 3600000 });
  const headers = new Map();
  (await client.getRequestHeaders()).forEach((value, key) => headers.set(key, value));
  assert.equal(headers.get('authorization'), 'Bearer fixture');
});
