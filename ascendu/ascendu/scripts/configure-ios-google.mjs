import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import plist from "plist";
import ids from "../native-app-ids.json" with { type: "json" };

export function googleClientSettings(config) {
  assert.ok(config?.BUNDLE_ID === ids.ios, "GoogleService-Info.plist must belong to " + ids.ios);
  assert.ok(config.PROJECT_ID === "lumora-c8437", "GoogleService-Info.plist must belong to the existing Lumora Firebase project.");
  const client = config.CLIENT_ID;
  assert.ok(typeof client === "string" && /^\d+-[a-z0-9-]+\.apps\.googleusercontent\.com$/.test(client),
    "Missing iOS Google OAuth client ID. Enable Google in Firebase Auth and download the new iOS plist.");
  const reversed = client.split(".").reverse().join(".");
  assert.ok(config.REVERSED_CLIENT_ID === reversed, "The Google callback scheme must match the iOS OAuth client ID.");
  return { client, reversed };
}

function configure({ required }) {
  const generated = "ios/LumoraGoogleAuth.local.xcconfig";
  const local = "ios/GoogleService-Info.plist";
  const encoded = process.env.LUMORA_IOS_GOOGLE_PLIST_BASE64?.trim();
  const hasLocalConfig = existsSync(local);
  if (!encoded && !hasLocalConfig && !required) {
    rmSync(generated, { force: true });
    console.log("No new iOS Google plist supplied. The simulator can still use email.");
    return;
  }

  const source = hasLocalConfig ? local : new URL("../ios/LumoraGoogleAuth.production.plist", import.meta.url);
  const xml = encoded ? Buffer.from(encoded, "base64").toString("utf8") : readFileSync(source, "utf8");
  const { client, reversed } = googleClientSettings(plist.parse(xml));
  writeFileSync(generated, "LUMORA_IOS_GOOGLE_CLIENT_ID = " + client + "\nLUMORA_IOS_GOOGLE_REVERSED_CLIENT_ID = " + reversed + "\n");
  console.log("iOS Google OAuth settings match the Lumora Firebase project and bundle ID.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { configure({ required: process.argv.includes("--required") }); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
