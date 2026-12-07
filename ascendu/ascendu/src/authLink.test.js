import test from "node:test";
import assert from "node:assert/strict";
import {isAuthProviderLinked,providerLinkCollisionMessage} from "./authLink.js";

test("provider detection works with multiple linked methods",()=>{
  const data=[{providerId:"password"},{providerId:"google.com"}];
  assert.equal(isAuthProviderLinked(data,"password"),true);
  assert.equal(isAuthProviderLinked(data,"apple.com"),false);
  assert.equal(isAuthProviderLinked(null,"password"),false);
});

test("provider collisions explain that methods cannot merge accounts silently",()=>{
  assert.match(providerLinkCollisionMessage("Google","auth/credential-already-in-use"),/another Lumora sign-in/);
  assert.match(providerLinkCollisionMessage("email","auth/email-already-in-use"),/another Lumora account/);
  assert.equal(providerLinkCollisionMessage("Apple","auth/popup-closed-by-user"),"");
});
