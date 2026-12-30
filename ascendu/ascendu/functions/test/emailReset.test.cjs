const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../../src/App.jsx'), 'utf8');
const start = source.indexOf('async function fbSendEmailPasswordReset(');
const end = source.indexOf('\nasync function fbSavePassword', start);
function resetWith(send) {
  return vm.runInNewContext(source.slice(start,end)+'\nfbSendEmailPasswordReset', {
    auth: 'fixture-auth', sendPasswordResetEmail: send, directAuthError: () => 'Try again.',
  });
}
test('email recovery validates email, uses Firebase, and does not enumerate unknown accounts', async () => {
  const calls = [];
  const reset = resetWith(async (...args) => { calls.push(args); });
  assert.equal((await reset('legacy_username')).ok, false);
  assert.equal(calls.length, 0);
  assert.equal((await reset(' Test@Example.com ')).ok, true);
  assert.deepEqual(calls, [['fixture-auth', 'test@example.com']]);
  const missing = resetWith(async () => { throw {code:'auth/user-not-found'}; });
  assert.equal((await missing('missing@example.com')).ok, true);
  const limited = resetWith(async () => { throw {code:'auth/too-many-requests'}; });
  assert.equal((await limited('test@example.com')).ok, false);
});
