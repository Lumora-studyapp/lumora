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
