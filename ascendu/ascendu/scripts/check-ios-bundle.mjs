import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(process.argv[2] ?? 'ios/App/App/public');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const assets = [...index.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map(match => match[1]);
assert(assets.some(asset => asset.endsWith('.js')), 'Bundled JavaScript entry is missing');
assert(index.includes('lumora-startup'), 'App is missing the Lumora startup shell');
for (const asset of assets) {
  assert(!/^(?:[a-z]+:|\/\/)/i.test(asset), 'Expected a bundled asset');
  assert(fs.statSync(path.join(root, asset.replace(/^\/+/, ''))).size > 0, 'Missing packaged asset: '+asset);
}
const logo = fs.readFileSync(path.join(root, 'icon.svg'), 'utf8');
assert(logo.startsWith('<svg '), 'Packaged Lumora logo is missing or invalid');
console.log('Verified packaged index, logo and '+assets.length+' JavaScript/CSS resources.');
