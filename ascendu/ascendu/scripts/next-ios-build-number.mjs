import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import ids from "../native-app-ids.json" with { type: "json" };

function appStoreConnect(...args) {
  return execFileSync("app-store-connect", [...args, "--log-stream", "stderr"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
}

try {
  const appId = process.env.APP_STORE_APPLE_ID?.trim();
  assert.match(appId ?? "", /^[0-9]+$/, "Set APP_STORE_APPLE_ID to Lumora's numeric Apple ID from App Store Connect.");

  const app = JSON.parse(appStoreConnect("apps", "get", appId, "--json"));
  assert.ok(app.id === appId && app.attributes?.bundleId === ids.ios,
    `APP_STORE_APPLE_ID must identify the existing ${ids.ios} listing.`);

  const latest = appStoreConnect("get-latest-build-number", appId, "--platform", "IOS", "--all-versions");
  if (latest) {
    assert.match(latest, /^\d+(\.\d+){0,2}$/, "App Store Connect returned an unexpected build number.");
  }
  // Increment the first component so the result also exceeds a dotted build number.
  const major = latest.split(".")[0] || "0";
  console.log(String(BigInt(major) + 1n));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
