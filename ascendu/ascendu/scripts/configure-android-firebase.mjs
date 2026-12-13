import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import ids from "../native-app-ids.json" with { type: "json" };

export function verifyAndroidFirebase(config) {
  assert.equal(config.project_info?.project_id, "lumora-c8437", "Use the existing Lumora Firebase project.");
  const client = config.client?.find(entry => entry.client_info?.android_client_info?.package_name === ids.android);
  assert.ok(client, "Android Firebase registration must use " + ids.android);
  assert.ok(client.oauth_client?.some(entry => entry.client_type === 3 && entry.client_id?.endsWith(".apps.googleusercontent.com")),
    "Android Firebase configuration is missing the Google web client.");
  assert.ok(client.oauth_client?.some(entry => entry.client_type === 1 && entry.android_info?.package_name === ids.android &&
    /^[a-f0-9]{40}$/i.test(entry.android_info?.certificate_hash)),
    "Add the app signing SHA-1 in Firebase before downloading google-services.json.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const path = "android/app/google-services.json";
  const encoded = process.env.LUMORA_ANDROID_GOOGLE_SERVICES_BASE64?.trim();
  assert.ok(encoded || existsSync(path), "Provide LUMORA_ANDROID_GOOGLE_SERVICES_BASE64 for Android release builds.");
  const json = encoded ? Buffer.from(encoded, "base64").toString("utf8") : readFileSync(path, "utf8");
  verifyAndroidFirebase(JSON.parse(json));
  if (encoded) writeFileSync(path, json);
  console.log("Verified Android Firebase registration and Google OAuth client.");
}
