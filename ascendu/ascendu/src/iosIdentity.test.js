import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { googleClientSettings } from "../scripts/configure-ios-google.mjs";

import { checkSigningPair, checkSigningProfile, ipaEntries, selectProfile } from "../scripts/check-ios-signing.mjs";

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

const profileName = "Lumora_AppStore";
const signingProfile = {
  Name: profileName,
  ExpirationDate: new Date("2030-01-01T00:00:00Z"),
  ApplicationIdentifierPrefix: ["EXAMPLETEAM"],
  TeamIdentifier: ["EXAMPLETEAM"],
  Entitlements: {
    "application-identifier": "EXAMPLETEAM.com.lumorastudy.app",
    "com.apple.developer.team-identifier": "EXAMPLETEAM",
    "get-task-allow": false,
    "com.apple.developer.applesignin": ["Default"],
  },
};
const checkProfile = profile => checkSigningProfile(profile, profileName, Date.parse("2026-12-13T00:00:00Z"));

test("accept the configured App Store profile for the new iOS bundle ID", () => {
  checkProfile(signingProfile);
});

test("resolve a Codemagic reference to the unique Apple profile for the exact bundle ID", () => {
  const app = {...signingProfile, UUID:"app-profile"};
  const alternative = {...app, Name:"Other profile", UUID:"other-profile"};
  const sibling = {...app, Name:"Lumora_iOS_Production_2026", UUID:"sibling-profile", Entitlements:{
    ...app.Entitlements, "application-identifier":"EXAMPLETEAM.com.lumorastudy.app.LiveActivity",
  }};
  assert.equal(selectProfile([sibling, app, {...app}], sibling.Name, config.BUNDLE_ID), app);
  assert.equal(selectProfile([alternative, app], app.Name, config.BUNDLE_ID), app);
  assert.throws(() => selectProfile([alternative, app], sibling.Name, config.BUNDLE_ID), /Could not select/);
  assert.throws(() => selectProfile([sibling], sibling.Name, config.BUNDLE_ID), /Could not select/);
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
  assert.throws(() => checkProfile({ ...signingProfile, ProvisionedDevices: ["test-device"] }), /App Store distribution/);
  assert.throws(() => checkProfile({ ...signingProfile, ProvisionsAllDevices: true }), /App Store distribution/);
  assert.throws(() => checkProfile(withEntitlements({ "com.apple.developer.applesignin": [] })), /Sign in with Apple/);
  assert.throws(() => checkProfile({ ...signingProfile, ExpirationDate: new Date(0) }), /expired/);
});

test("require exact profiles for both targets on the same Apple team", () => {
  const extension = {
    ...signingProfile,
    Name: "Lumora_LiveActivity_AppStore",
    Entitlements: {
      "application-identifier": "EXAMPLETEAM.com.lumorastudy.app.LiveActivity",
      "com.apple.developer.team-identifier": "EXAMPLETEAM",
      "get-task-allow": false,
    },
  };
  const names = {app:profileName, extension:extension.Name};
  const now = Date.parse("2026-12-13");
  assert.equal(checkSigningPair(signingProfile,extension,names,now),"EXAMPLETEAM");
  assert.throws(() => checkSigningPair(signingProfile,{...signingProfile,Name:extension.Name},names,now), /must authorize/);
  assert.throws(() => checkSigningPair(signingProfile,{...extension,
    TeamIdentifier:["OTHERTEAM"],Entitlements:{...extension.Entitlements,
      "com.apple.developer.team-identifier":"OTHERTEAM"}},names,now), /same Apple team/);
  assert.throws(() => checkSigningPair({...signingProfile,DeveloperCertificates:[Buffer.from("one")]},
    {...extension,DeveloperCertificates:[Buffer.from("two")]},names,now),/share a distribution certificate/);
});

test("IPA verification locates the embedded extension and requires both profiles", () => {
  const app = "Payload/App.app/";
  const extension = app + "PlugIns/LiveActivity.appex/";
  const files = [app+"Info.plist",extension+"Info.plist",app+"embedded.mobileprovision",extension+"embedded.mobileprovision"];
  assert.deepEqual(ipaEntries(files),{app,extension});
  assert.throws(() => ipaEntries(files.slice(0,3)),/No embedded provisioning profile/);
  assert.throws(() => ipaEntries(files.filter(path=>!path.includes("PlugIns"))),/exactly one embedded/);
});
