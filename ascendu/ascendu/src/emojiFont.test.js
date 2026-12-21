import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const publicRoot = fileURLToPath(new URL('../public/', import.meta.url));
const emojiStyles = readFileSync(new URL('./emoji-font.css', import.meta.url), 'utf8');
const fontSignatures = new Set(['00010000', '4f54544f', '74746366', '774f4646', '774f4632']);

test('shipped font files have valid binary font signatures', () => {
  const fontFiles = readdirSync(publicRoot, { recursive: true })
    .filter(filename => /\.(ttf|otf|ttc|woff2?)$/i.test(filename));
  for (const filename of fontFiles) {
    const content = readFileSync(path.join(publicRoot, filename));
    assert.ok(content.length > 12 && fontSignatures.has(content.subarray(0, 4).toString('hex')),
      `${filename} must contain font data rather than an HTML download page`);
  }
  for (const match of emojiStyles.matchAll(/url\(['"]?(\/[^'"\)]+)['"]?\)/g)) {
    assert.ok(existsSync(path.join(publicRoot, match[1])), `Missing packaged stylesheet asset: ${match[1]}`);
  }
});

test('emoji rendering preserves native font fallback and bundled artwork', () => {
  assert.match(emojiStyles, /font-family:\s*system-ui,\s*'Apple Color Emoji',\s*'Segoe UI Emoji',\s*'Noto Color Emoji'/);
  for (const filename of ['1F4DA.png', '23F8.svg']) {
    assert.ok(readFileSync(path.join(publicRoot, 'Emojis', filename)).length > 0, `Missing bundled emoji ${filename}`);
  }
  assert.match(emojiStyles, /\.lumora-emoji-image\s*\{/);
});
