import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import plist from "plist";
import ids from "../native-app-ids.json" with { type: "json" };

export function checkSigningProfile(profile, name, now = Date.now(), bundleId = ids.ios) {
  assert.equal(profile.Name, name, "Wrong Apple provisioning profile");
  const entitlements = profile.Entitlements ?? {};
  assert.ok(profile.ApplicationIdentifierPrefix?.some(prefix =>
    entitlements["application-identifier"] === `${prefix}.${bundleId}`),
  `Provisioning profile must authorize ${bundleId}`);
  const team = entitlements["com.apple.developer.team-identifier"];
  assert.ok(team && profile.TeamIdentifier?.includes(team), "Invalid Apple signing team");
  assert.ok(entitlements["get-task-allow"] === false && !profile.ProvisionedDevices && !profile.ProvisionsAllDevices,
    "An App Store distribution provisioning profile is required");
  if (bundleId === ids.ios) {
    assert.ok(entitlements["com.apple.developer.applesignin"]?.includes("Default"),
      "The main app provisioning profile must enable Sign in with Apple");
  }
  assert.ok(Date.parse(profile.ExpirationDate) > now, "Provisioning profile has expired or has an invalid expiration date");
  return team;
}

export function checkSigningPair(app, extension, names, now = Date.now()) {
  const team = checkSigningProfile(app, names.app, now);
  assert.equal(checkSigningProfile(extension, names.extension, now, ids.iosLiveActivity), team,
    "The app and Live Activity provisioning profiles must use the same Apple team");
  if (Array.isArray(app.DeveloperCertificates) && Array.isArray(extension.DeveloperCertificates)) {
    assert.ok(app.DeveloperCertificates.some(cert => extension.DeveloperCertificates.some(other => Buffer.from(cert).equals(Buffer.from(other)))),
      "The app and Live Activity provisioning profiles must share a distribution certificate");
  }
  return team;
}

function decodeProfile(file) {
  return plist.parse(execFileSync("/usr/bin/security", ["cms", "-D", "-i", file], { encoding: "utf8" }));
}

function installedProfiles() {
  return ["Library/Developer/Xcode/UserData/Provisioning Profiles", "Library/MobileDevice/Provisioning Profiles"].flatMap(directory => {
    const path = join(homedir(), directory);
    try {
      return readdirSync(path).filter(file => file.endsWith(".mobileprovision")).map(file => decodeProfile(join(path, file)));
    } catch (error) {
      if (error.code === "ENOENT") return [];
      throw error;
    }
  });
}

function selectProfile(profiles, name, bundleId) {
  const matching = profiles.filter(profile => profile.Name === name &&
    profile.ApplicationIdentifierPrefix?.some(prefix =>
      profile.Entitlements?.["application-identifier"] === `${prefix}.${bundleId}`))
    .sort((a, b) => Date.parse(b.ExpirationDate) - Date.parse(a.ExpirationDate));
  if (!matching.length) {
    const available = profiles.map(profile => `${profile.Name} (${profile.Entitlements?.["application-identifier"] ?? "no App ID"})`).join(", ");
    throw new Error(`Install the App Store provisioning profile "${name}" for ${bundleId}. Installed profiles: ${available || "none"}.`);
  }
  return matching[0];
}

export function ipaEntries(entries) {
  const apps = entries.filter(path => /^Payload\/[^/]+\.app\/Info\.plist$/.test(path));
  assert.equal(apps.length, 1, "Expected exactly one app Info.plist in the IPA");
  const app = apps[0].slice(0, -"Info.plist".length);
  const extensions = entries.filter(path => path.startsWith(app + "PlugIns/") &&
    /^PlugIns\/[^/]+\.appex\/Info\.plist$/.test(path.slice(app.length)));
  assert.equal(extensions.length, 1, "Expected exactly one embedded Live Activity extension Info.plist");
  const extension = extensions[0].slice(0, -"Info.plist".length);
  for (const root of [app, extension]) {
    assert.ok(entries.includes(root + "embedded.mobileprovision"), `No embedded provisioning profile for ${root}`);
  }
  return {app, extension};
}

function checkIPA(file, names) {
  const entries = execFileSync("/usr/bin/zipinfo", ["-1", file], {encoding:"utf8"}).trimEnd().split("\n");
  const paths = ipaEntries(entries);
  const temp = mkdtempSync(join(tmpdir(), "lumora-signing-"));
  try {
    const pathsIn = (prefix, label) => {
      const info = join(temp, label + ".plist");
      const profile = join(temp, label + ".mobileprovision");
      writeFileSync(info, execFileSync("/usr/bin/unzip", ["-p", file, prefix + "Info.plist"]));
      writeFileSync(profile, execFileSync("/usr/bin/unzip", ["-p", file, prefix + "embedded.mobileprovision"]));
      return {info, profile};
    };
    const app = pathsIn(paths.app, "app");
    const extension = pathsIn(paths.extension, "extension");
    checkSigningPair(decodeProfile(app.profile), decodeProfile(extension.profile), names);
    execFileSync(process.execPath, ["scripts/check-native-ids.mjs", app.info, extension.info, "--require-google"], {stdio:"inherit"});
  } finally {
    rmSync(temp, {recursive:true, force:true});
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const names = {app:process.env.LUMORA_IOS_PROVISIONING_PROFILE, extension:process.env.LUMORA_LIVE_ACTIVITY_PROVISIONING_PROFILE};
  assert.ok(names.app && names.extension, "Set both Lumora App Store provisioning profile names.");
  const [mode, file] = process.argv.slice(2);
  if (mode === "prepare" && file) {
    const profiles = installedProfiles();
    const app = selectProfile(profiles, names.app, ids.ios);
    const extension = selectProfile(profiles, names.extension, ids.iosLiveActivity);
    const teamID = checkSigningPair(app, extension, names);
    writeFileSync(file, plist.build({
      method:"app-store-connect", signingStyle:"manual", signingCertificate:"Apple Distribution", teamID,
      provisioningProfiles:{[ids.ios]:names.app, [ids.iosLiveActivity]:names.extension},
      manageAppVersionAndBuildNumber:false,
    }));
    console.log(teamID);
  } else if (mode === "verify-ipa" && file) {
    checkIPA(resolve(file), names);
    console.log("Verified the signed app and Live Activity profiles in the IPA.");
  } else {
    throw new Error("Use check-ios-signing.mjs prepare <export options plist> or verify-ipa <IPA>.");
  }
}
