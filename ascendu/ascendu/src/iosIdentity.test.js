import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { googleClientSettings } from "../scripts/configure-ios-google.mjs";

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
