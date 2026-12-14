import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import plist from "plist";
import ids from "../native-app-ids.json" with { type: "json" };

export function checkSigningProfile(profile, name, now = Date.now()) {
  assert.equal(profile.Name, name, "Wrong Apple provisioning profile");
  const entitlements = profile.Entitlements ?? {};
  assert.ok(
    profile.ApplicationIdentifierPrefix?.some(prefix => entitlements["application-identifier"] === `${prefix}.${ids.ios}`),
    `Provisioning profile must authorize ${ids.ios}`,
  );
  assert.ok(profile.TeamIdentifier?.includes(entitlements["com.apple.developer.team-identifier"]), "Invalid Apple signing team");
  assert.ok(
    entitlements["get-task-allow"] === false && !profile.ProvisionedDevices && !profile.ProvisionsAllDevices,
    "An App Store distribution provisioning profile is required",
  );
  assert.ok(entitlements["com.apple.developer.applesignin"]?.includes("Default"), "Provisioning profile must enable Sign in with Apple");
  assert.ok(Date.parse(profile.ExpirationDate) > now, "Provisioning profile has expired or has an invalid expiration date");
}

function decodeProfile(file) {
  const decoded = execFileSync("/usr/bin/security", ["cms", "-D", "-i", file], { encoding: "utf8" });
  return plist.parse(decoded);
}

function selectProfile(name) {
  const directories = [
    "Library/Developer/Xcode/UserData/Provisioning Profiles",
    "Library/MobileDevice/Provisioning Profiles",
  ];
  const installed = directories.flatMap(directory => {
    const path = join(homedir(), directory);
    try {
      return readdirSync(path)
        .filter(file => file.endsWith(".mobileprovision"))
        .map(file => join(path, file));
    } catch (error) {
      if (error.code === "ENOENT") return [];
      throw error;
    }
  }).map(file => ({ file, profile: decodeProfile(file) }));
  const candidates = installed.filter(({ profile }) => profile.Name === name)
    .sort((a, b) => Date.parse(b.profile.ExpirationDate) - Date.parse(a.profile.ExpirationDate));

  if (!candidates.length) {
    const available = [...new Set(installed.map(({ profile }) =>
      `"${profile.Name}" (${profile.Entitlements?.["application-identifier"] ?? "no App ID"})`
    ))].join(", ") || "none";
    throw new Error(`Required Apple provisioning profile "${name}" for ${ids.ios} was not installed. Installed profiles: ${available}. Check the team's iOS signing identities.`);
  }
  const { file, profile } = candidates[0];
  checkSigningProfile(profile, name);
  console.error(`Selected App Store provisioning profile "${profile.Name}" for ${ids.ios}.`);
  return file;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const name = process.env.LUMORA_IOS_PROVISIONING_PROFILE;
  assert.ok(name, "Set LUMORA_IOS_PROVISIONING_PROFILE to the profile name in Apple Developer.");
  const [mode, file] = process.argv.slice(2);
  if (mode === "select") {
    console.log(selectProfile(name));
  } else if (mode === "verify" && file) {
    checkSigningProfile(decodeProfile(file), name);
    console.log(`Verified the embedded App Store provisioning profile "${name}" for ${ids.ios}.`);
  } else {
    throw new Error("Use check-ios-signing.mjs select or check-ios-signing.mjs verify <profile>.");
  }
}
