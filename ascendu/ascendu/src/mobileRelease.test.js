import assert from "node:assert/strict";
import test from "node:test";
import { nativeTimerState } from "./mobileTimerState.js";
import { verifyAndroidFirebase } from "../scripts/configure-android-firebase.mjs";

const now = 10_000;
const timer = { sessionId: "study", running: true, phase: "focus", elapsed: 3, limit: 8 };

test("running, paused and elapsed countdowns only schedule active deadlines", () => {
  assert.equal(nativeTimerState(timer, now).endsAt, 15_000);
  assert.equal(nativeTimerState({ ...timer, paused: true }, now).endsAt, null);
  assert.equal(nativeTimerState({ ...timer, elapsed: 9 }, now).remaining, 0);
  assert.equal(nativeTimerState({ ...timer, running: false }, now), null);
  assert.equal(nativeTimerState({ ...timer, limit: null, phase: "stopwatch" }, now).startedAt, 7_000);
});

test("Android build requires the existing Firebase project and a Google OAuth registration with the correct package", () => {
  const android_client_info = { package_name: "com.lumora.app" };
  const web = { client_type: 3, client_id: "1234-test.apps.googleusercontent.com" };
  const settings = {
    project_info: { project_id: "lumora-c8437" },
    client: [{
      client_info: { android_client_info },
      oauth_client: [web, { client_type: 1, android_info: { ...android_client_info, certificate_hash: "0".repeat(40) } }],
    }],
  };
  verifyAndroidFirebase(settings);
  assert.throws(() => verifyAndroidFirebase({ ...settings, project_info: { project_id: "different" } }), /existing Lumora/);
  settings.client[0].oauth_client.pop();
  assert.throws(() => verifyAndroidFirebase(settings), /SHA-1/);
  android_client_info.package_name = "com.lumorastudy.app";
  assert.throws(() => verifyAndroidFirebase(settings), /com.lumora.app/);
});
