import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { googleClientSettings } from "../scripts/configure-ios-google.mjs";

import { checkSigningProfile } from "../scripts/check-ios-signing.mjs";

const config = {
  BUNDLE_ID: "com.lumorastudy.app",
  PROJECT_ID: "lumora-c8437",
  CLIENT_ID: "1234-sample.apps.googleusercontent.com",
  REVERSED_CLIENT_ID: "com.googleusercontent.apps.1234-sample",
};

test("iOS and Android identities agree with their native build settings", () => {
  execFileSync(process.execPath, ["scripts/check-native-ids.mjs"]);
});

test("accept a matching Google iOS client and callback scheme", () => {
  assert.deepEqual(googleClientSettings(config), { client: config.CLIENT_ID, reversed: config.REVERSED_CLIENT_ID });
});

test("reject Google credentials tied to the old app, another project, or the wrong scheme", () => {
  assert.throws(() => googleClientSettings({ ...config, BUNDLE_ID: "com.lumora.app" }), /bundle ID|com\.lumorastudy\.app/);
  assert.throws(() => googleClientSettings({ ...config, PROJECT_ID: "other-project" }), /existing Lumora Firebase project/);
  assert.throws(() => googleClientSettings({ ...config, REVERSED_CLIENT_ID: "com.googleusercontent.apps.other" }), /callback scheme/);
  assert.throws(() => googleClientSettings({ ...config, CLIENT_ID: "" }), /Missing iOS Google OAuth client/);
});

const profileName = "Lumora_iOS_Production_2026";
const signingProfile = {
  Name: profileName,
  ExpirationDate: new Date("2030-01-01T00:00:00Z"),
  ApplicationIdentifierPrefix: ["EXAMPLETEAM"],
  TeamIdentifier: ["EXAMPLETEAM"],
  Entitlements: {
    "application-identifier": "EXAMPLETEAM.com.lumorastudy.app",
    "com.apple.developer.team-identifier": "EXAMPLETEAM",
    "get-task-allow": false,
    "aps-environment": "production",
    "com.apple.developer.applesignin": ["Default"],
  },
};
const checkProfile = profile => checkSigningProfile(profile, profileName, Date.parse("2026-12-13T00:00:00Z"));

test("accept the configured App Store profile for the new iOS bundle ID", () => {
  checkProfile(signingProfile);
});

test("reject an incorrect, expired or device-specific signing profile", () => {
  const withEntitlements = overrides => ({
    ...signingProfile,
    Entitlements: { ...signingProfile.Entitlements, ...overrides },
  });
  assert.throws(() => checkProfile({ ...signingProfile, Name: "Different profile" }), /Wrong Apple provisioning profile/);
  assert.throws(() => checkProfile(withEntitlements({ "application-identifier": "EXAMPLETEAM.com.lumora.app" })), /must authorize com\.lumorastudy\.app/);
  assert.throws(() => checkProfile(withEntitlements({ "com.apple.developer.team-identifier": "OTHERTEAM" })), /Invalid Apple signing team/);
  assert.throws(() => checkProfile(withEntitlements({ "get-task-allow": true })), /App Store distribution/);
  assert.throws(() => checkProfile(withEntitlements({ "aps-environment": "development" })), /Push Notifications/);
  assert.throws(() => checkProfile({ ...signingProfile, ProvisionedDevices: ["test-device"] }), /App Store distribution/);
  assert.throws(() => checkProfile({ ...signingProfile, ProvisionsAllDevices: true }), /App Store distribution/);
  assert.throws(() => checkProfile(withEntitlements({ "com.apple.developer.applesignin": [] })), /Sign in with Apple/);
  assert.throws(() => checkProfile({ ...signingProfile, ExpirationDate: new Date(0) }), /expired/);
});
