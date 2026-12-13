import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ids from "../native-app-ids.json" with { type: "json" };
const root = path.resolve(process.argv[2] ?? 'ios/App/App/public');
const capacitor = JSON.parse(fs.readFileSync(path.join(root, "..", "capacitor.config.json"), "utf8"));
assert.equal(capacitor.appId, ids.ios, "Packaged Capacitor config must use the iOS bundle ID.");
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const assets = [...index.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map(match => match[1]);
assert(assets.some(asset => asset.endsWith('.js')), 'Bundled JavaScript entry is missing');
assert(index.includes('lumora-startup'), 'App is missing the Lumora startup shell');
for (const asset of assets) {
  assert(!/^(?:[a-z]+:|\/\/)/i.test(asset), 'Expected a bundled asset');
  assert(fs.statSync(path.join(root, asset.replace(/^\/+/, ''))).size > 0, 'Missing packaged asset: '+asset);
}
console.log('Verified packaged index and '+assets.length+' JavaScript/CSS resources.');
