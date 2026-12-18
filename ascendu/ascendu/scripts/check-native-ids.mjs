import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import plist from "plist";
import ids from "../native-app-ids.json" with { type: "json" };

const read = path => readFileSync(path, "utf8");
const xcode = read("ios/App/App.xcodeproj/project.pbxproj");
const info = plist.parse(read("ios/App/App/Info.plist"));
assert.ok(read("ios/debug.xcconfig").includes('#include "Lumora.xcconfig"'));
assert.match(xcode, /504EC3171FED79650016851F \/\* Debug \*\/ = \{\s*isa = XCBuildConfiguration;\s*baseConfigurationReference = .*\/\* debug\.xcconfig \*\//);
assert.match(xcode, /504EC3181FED79650016851F \/\* Release \*\/ = \{\s*isa = XCBuildConfiguration;\s*baseConfigurationReference = .*\/\* Lumora\.xcconfig \*\//);
assert.deepEqual([...xcode.matchAll(/PRODUCT_BUNDLE_IDENTIFIER = (\S+);/g)].map(match => match[1]), [ids.ios, ids.ios]);
assert.equal(info.CFBundleIdentifier, "$(PRODUCT_BUNDLE_IDENTIFIER)");
assert.equal(info.GIDClientID, "$(LUMORA_IOS_GOOGLE_CLIENT_ID)");
assert.equal(info.GADApplicationIdentifier, "$(LUMORA_IOS_ADMOB_APP_ID)");
assert.equal(info.GADDelayAppMeasurementInit, true);
assert.ok(info.SKAdNetworkItems.some(item => item.SKAdNetworkIdentifier === 'cstr6suwn9.skadnetwork'));
assert.deepEqual(info.CFBundleURLTypes.flatMap(type => type.CFBundleURLSchemes), ["$(LUMORA_IOS_GOOGLE_REVERSED_CLIENT_ID)"]);
assert.equal(read("../../codemagic.yaml").match(/^\s*bundle_identifier: (\S+)$/m)?.[1], ids.ios);
const gradle = read("android/app/build.gradle");
assert.equal(gradle.match(/applicationId "([^"]+)"/)?.[1], ids.android);
assert.equal(gradle.match(/namespace = "([^"]+)"/)?.[1], ids.android);
assert.notEqual(ids.ios, ids.android);

const builtPlist = process.argv[2];
if (builtPlist) {
  const resolved = plist.parse(execFileSync("/usr/bin/plutil", ["-convert", "xml1", "-o", "-", builtPlist], { encoding: "utf8" }));
  assert.equal(resolved.CFBundleIdentifier, ids.ios);
  assert.match(resolved.GADApplicationIdentifier ?? "", /^ca-app-pub-\d{16}~\d{10}$/, "Built iOS app must contain a resolved AdMob app ID.");
  if (resolved.CAPACITOR_DEBUG === 'true' && process.env.VITE_LUMORA_MONETIZATION_MODE === 'test') assert.equal(resolved.GADApplicationIdentifier, 'ca-app-pub-3940256099942544~1458002511');
  const client = resolved.GIDClientID;
  const schemes = resolved.CFBundleURLTypes.flatMap(type => type.CFBundleURLSchemes);
  if (client || process.argv.includes("--require-google")) {
    assert.match(client ?? "", /^\d+-[a-z0-9-]+\.apps\.googleusercontent\.com$/);
    assert.ok(schemes.includes(client.split(".").reverse().join(".")), "Built app must ship the OAuth callback for its client.");
  }
}
console.log("Verified iOS bundle ID and Android application ID: " + ids.ios + " / " + ids.android);
