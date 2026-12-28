import { readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const archive = resolve(process.argv[2] || 'ios/App/build/ios/App.xcarchive');
const resources = join(archive, 'Products', 'Applications');
const manifests = [];

function inspect(directory) {
  for (const entry of readdirSync(directory, { withFileTypes:true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) inspect(path);
    else if (entry.name === 'PrivacyInfo.xcprivacy') {
      const data = JSON.parse(execFileSync('plutil', ['-convert','json','-o','-',path], {encoding:'utf8'}));
      manifests.push({path:relative(resources,path), data});
    }
  }
}
inspect(resources);
if (!manifests.some(item => /^.+\.app\/PrivacyInfo\.xcprivacy$/.test(item.path))) {
  throw new Error('The archived app is missing its privacy manifest.');
}
// Inventory only data declared in privacy manifests, without signing material.
console.log(JSON.stringify({manifests:manifests.sort((a,b)=>a.path.localeCompare(b.path))}, null, 2));
