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
assert.deepEqual([...xcode.matchAll(/PRODUCT_BUNDLE_IDENTIFIER = (\S+);/g)].map(match => match[1]).sort(),
  [ids.ios, ids.ios, ids.iosLiveActivity, ids.iosLiveActivity].sort());
assert.equal(info.NSSupportsLiveActivities, true);
assert.equal(info.FirebaseMessagingAutoInitEnabled, false);
assert.equal(info.CFBundleIdentifier, "$(PRODUCT_BUNDLE_IDENTIFIER)");
assert.equal(info.GIDClientID, "$(LUMORA_IOS_GOOGLE_CLIENT_ID)");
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
  const client = resolved.GIDClientID;
  const schemes = resolved.CFBundleURLTypes.flatMap(type => type.CFBundleURLSchemes);
  if (client || process.argv.includes("--require-google")) {
    assert.match(client ?? "", /^\d+-[a-z0-9-]+\.apps\.googleusercontent\.com$/);
    assert.ok(schemes.includes(client.split(".").reverse().join(".")), "Built app must ship the OAuth callback for its client.");
  }
}
console.log("Verified iOS bundle ID and Android application ID: " + ids.ios + " / " + ids.android);
