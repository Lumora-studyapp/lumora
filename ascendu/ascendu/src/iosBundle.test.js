import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const checker = fileURLToPath(new URL('../scripts/check-ios-bundle.mjs', import.meta.url));
function fixture(t) {
  const temp = mkdtempSync(path.join(tmpdir(), 'lumora-bundle-test-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const root = path.join(temp, 'public');
  mkdirSync(root);
  writeFileSync(path.join(temp, 'capacitor.config.json'), JSON.stringify({ appId: 'com.lumorastudy.app' }));
  const manifest = {
    'index.html': { isEntry: true, file: 'assets/index.js', dynamicImports: ['src/main.jsx'] },
    'src/main.jsx': { isDynamicEntry: true, file: 'assets/main.js', imports: ['shared.js'], css: ['assets/main.css'] },
    'shared.js': { file: 'assets/shared.js' },
  };
  mkdirSync(path.join(root, 'assets'));
  writeFileSync(path.join(root, 'index.html'), '<section id="lumora-startup"></section><script src="/assets/index.js"></script>');
  writeFileSync(path.join(root, 'icon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  writeFileSync(path.join(root, 'lumora-bundle-manifest.json'), JSON.stringify(manifest));
  for (const file of ['index.js', 'main.js', 'shared.js', 'main.css']) writeFileSync(path.join(root, 'assets', file), 'content');
  return { root, check: () => spawnSync(process.execPath, [checker, root], { encoding: 'utf8' }) };
}

test('native bundle checker validates the complete Vite manifest', t => {
  const { check } = fixture(t);
  assert.equal(check().status, 0);
});

test('native bundle checker rejects executable and CSS resources missing from the index HTML', t => {
  const { root, check } = fixture(t);
  rmSync(path.join(root, 'assets', 'main.js'));
  const missingMain = check();
  assert.equal(missingMain.status, 1);
  assert.match(missingMain.stderr, /Missing packaged asset: assets\/main.js/);
  writeFileSync(path.join(root, 'assets', 'main.js'), 'content');
  rmSync(path.join(root, 'assets', 'main.css'));
  const missingCSS = check();
  assert.equal(missingCSS.status, 1);
  assert.match(missingCSS.stderr, /Missing packaged asset: assets\/main.css/);
});
