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
assert.match(xcode, /dstSubfolderSpec = 13;/);
assert.match(xcode, /LiveActivity\.appex in Embed App Extensions/);
assert.match(xcode, /productType = "com.apple.product-type.app-extension"/);
const widget = plist.parse(read("ios/App/LiveActivity/Info.plist"));
assert.equal(widget.NSExtension.NSExtensionPointIdentifier, "com.apple.widgetkit-extension");
assert.equal(info.CFBundleIdentifier, "$(PRODUCT_BUNDLE_IDENTIFIER)");
assert.equal(info.GIDClientID, "$(LUMORA_IOS_GOOGLE_CLIENT_ID)");
assert.equal(info.GADApplicationIdentifier, "$(LUMORA_IOS_ADMOB_APP_ID)");
assert.equal(info.GADDelayAppMeasurementInit, true);
assert.ok(info.NSUserTrackingUsageDescription);
assert.match(xcode, /com\.apple\.InAppPurchase\s*=\s*\{\s*enabled\s*=\s*1;/);
const archiveScript = read("scripts/build-ios-archive.sh");
assert.match(archiveScript, /"LUMORA_CODE_SIGN_IDENTITY=Apple Distribution"/);
assert.match(archiveScript, /"LUMORA_DEVELOPMENT_TEAM=\$team"/);
assert.doesNotMatch(archiveScript, /^\s*"(CODE_SIGN_IDENTITY|CODE_SIGN_STYLE|DEVELOPMENT_TEAM|PROVISIONING_PROFILE_SPECIFIER)=/m,
  "Archive signing overrides must not propagate to Swift package targets");
assert.equal([...xcode.matchAll(/CODE_SIGN_IDENTITY = "\$\(LUMORA_CODE_SIGN_IDENTITY\)";/g)].length, 2);
assert.equal([...xcode.matchAll(/DEVELOPMENT_TEAM = "\$\(LUMORA_DEVELOPMENT_TEAM\)";/g)].length, 2);
assert.ok(info.SKAdNetworkItems.some(item => item.SKAdNetworkIdentifier === 'cstr6suwn9.skadnetwork'));
assert.deepEqual(info.CFBundleURLTypes.flatMap(type => type.CFBundleURLSchemes), ["$(LUMORA_IOS_GOOGLE_REVERSED_CLIENT_ID)", "lumora-study-timer"]);
assert.equal(read("../../codemagic.yaml").match(/^\s*bundle_identifier: (\S+)$/m)?.[1], ids.ios);
const gradle = read("android/app/build.gradle");
assert.equal(gradle.match(/applicationId "([^"]+)"/)?.[1], ids.android);
assert.equal(gradle.match(/namespace = "([^"]+)"/)?.[1], ids.android);
assert.notEqual(ids.ios, ids.android);

const builtPlist = process.argv[2];
if (builtPlist) {
  const resolved = plist.parse(execFileSync("/usr/bin/plutil", ["-convert", "xml1", "-o", "-", builtPlist], { encoding: "utf8" }));
  assert.equal(resolved.CFBundleIdentifier, ids.ios);
  assert.equal(resolved.NSSupportsLiveActivities, true);
  const extensionPlist = process.argv[3];
  assert.ok(extensionPlist && !extensionPlist.startsWith("--"), "Supply the embedded Live Activity Info.plist");
  const extension = plist.parse(execFileSync("/usr/bin/plutil", ["-convert", "xml1", "-o", "-", extensionPlist], { encoding: "utf8" }));
  assert.equal(extension.CFBundleIdentifier, ids.iosLiveActivity);
  assert.equal(extension.NSExtension.NSExtensionPointIdentifier, "com.apple.widgetkit-extension");
  assert.equal(extension.CFBundleVersion, resolved.CFBundleVersion, "The app and extension build numbers must match");
  assert.equal(extension.CFBundleShortVersionString, resolved.CFBundleShortVersionString, "The app and extension marketing versions must match");
  assert.match(resolved.GADApplicationIdentifier ?? "", /^ca-app-pub-\d{16}~\d{10}$/, "Built iOS app must contain a resolved AdMob app ID.");
  const mode = process.env.VITE_LUMORA_MONETIZATION_MODE;
  if (mode === 'test' || mode === 'sandbox') assert.equal(resolved.GADApplicationIdentifier, 'ca-app-pub-3940256099942544~1458002511');
  if (mode === 'production' && process.env.VITE_LUMORA_ENABLE_PRODUCTION_ADS === 'true') {
    assert.equal(resolved.GADApplicationIdentifier, process.env.VITE_LUMORA_ADMOB_IOS_APP_ID);
    assert.notEqual(resolved.GADApplicationIdentifier, 'ca-app-pub-3940256099942544~1458002511');
  }
  const client = resolved.GIDClientID;
  const schemes = resolved.CFBundleURLTypes.flatMap(type => type.CFBundleURLSchemes);
  if (client || process.argv.includes("--require-google")) {
    assert.match(client ?? "", /^\d+-[a-z0-9-]+\.apps\.googleusercontent\.com$/);
    assert.ok(schemes.includes(client.split(".").reverse().join(".")), "Built app must ship the OAuth callback for its client.");
  }
}
console.log("Verified iOS bundle ID and Android application ID: " + ids.ios + " / " + ids.iosLiveActivity + " / " + ids.android);
