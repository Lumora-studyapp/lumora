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
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'lumora-bundle-manifest.json'), 'utf8'));
const chunks = Object.values(manifest);
if (process.env.VITE_LUMORA_APP_STORE_RELEASE === 'true') {
  assert(!Object.keys(manifest).some(key => key.includes('posthog-js')), 'App Store build must exclude the PostHog SDK.');
}
assert(chunks.some(chunk => chunk.isEntry && assets.includes('/' + chunk.file)), 'Packaged entry does not match the build manifest');
assert(chunks.some(chunk => chunk.isDynamicEntry), 'Dynamically loaded app is missing from the build manifest');
for (const chunk of chunks) {
  assert(typeof chunk.file === 'string', 'Manifest entry has no bundled file');
  for (const dependency of [...(chunk.imports ?? []), ...(chunk.dynamicImports ?? [])]) {
    assert(Object.hasOwn(manifest, dependency), 'Missing manifest dependency: ' + dependency);
  }
  assets.push(chunk.file, ...(chunk.css ?? []), ...(chunk.assets ?? []));
}
for (const asset of new Set(assets)) {
  assert(!/^(?:[a-z]+:|\/\/)/i.test(asset), 'Expected a bundled asset');
  const file = path.resolve(root, asset.replace(/^\/+/, ''));
  assert(file.startsWith(root + path.sep), 'Asset points outside the bundle: ' + asset);
  assert(fs.existsSync(file) && fs.statSync(file).isFile() && fs.statSync(file).size > 0, 'Missing packaged asset: ' + asset);
}
console.log('Verified packaged iOS configuration, index and ' + new Set(assets.map(asset => asset.replace(/^\/+/, ''))).size + ' manifest resources.');
