const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../../src/App.jsx'), 'utf8');
const start = source.indexOf('  const sendAccountReset = async email => {');
const end = source.indexOf('  const linkSocial = async kind => {', start);

test('account reset only sends to the current password-linked account email', async () => {
  const auth = {currentUser:{email:'Account@Example.test', providerData:[{providerId:'password'}]}};
  const sent = [];
  const reset = vm.runInNewContext(source.slice(start,end)+'\nsendAccountReset', {
    auth, fbSendEmailPasswordReset:async email=>{sent.push(email);return {ok:true};},
  });
  assert.equal((await reset('account@example.test')).ok,true);
  assert.deepEqual(sent,['account@example.test']);
  assert.equal((await reset('other@example.test')).ok,false);
  auth.currentUser = {email:'account@example.test',providerData:[{providerId:'google.com'}]};
  assert.equal((await reset('account@example.test')).ok,false);
  auth.currentUser = null;
  assert.equal((await reset('account@example.test')).ok,false);
  assert.equal(sent.length,1);
});
