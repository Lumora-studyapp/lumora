const assert = require("node:assert/strict");
const test = require("node:test");
const { membershipState, secureMatch, tokenValid } = require("../mobileRelease");

const expires = "2027-01-01T00:00:00Z";
const now = Date.parse("2026-12-13T00:00:00Z");
const subscriber = {
  entitlements: { membership: { product_identifier: "study-monthly", expires_date: expires } },
  subscriptions: { "study-monthly": { is_sandbox: false } },
};

test("only an unexpired production subscription grants a mirrored entitlement", () => {
  assert.deepEqual(membershipState(subscriber, "membership", now), { active: true, expiresAt: Date.parse(expires) });
  assert.equal(membershipState(subscriber, "membership", Date.parse(expires)).active, false);
  assert.equal(membershipState(subscriber, "unknown", now).active, false);
  assert.equal(membershipState({ ...subscriber, subscriptions: { "study-monthly": { is_sandbox: true } } }, "membership", now).active, false);
});

test("webhook authorization and FCM registration token input are validated", () => {
  assert.equal(secureMatch("Bearer example", "Bearer example"), true);
  assert.equal(secureMatch("Bearer other", "Bearer example"), false);
  assert.equal(secureMatch(undefined, "Bearer example"), false);
  assert.equal(tokenValid("valid_abc-123:" + "0".repeat(32)), true);
  assert.equal(tokenValid("/path/" + "0".repeat(32)), false);
  assert.equal(tokenValid("0".repeat(513)), false);
});
