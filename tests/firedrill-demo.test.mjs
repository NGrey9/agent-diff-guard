import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

test('demo-app/index.html meets Firedrill Strict-CSP and accessibility static guard', () => {
  const html = readFileSync(resolve(ROOT, 'demo-app', 'index.html'), 'utf8');
  assert.match(html, /http-equiv="Content-Security-Policy"/i);
  assert.doesNotMatch(html, /unsafe-inline|unsafe-eval/i);
  assert.doesNotMatch(html, /https?:\/\/[^\s"']+\.(?:js|css)/i);
  assert.match(html, /<label\s+for="coupon-input"/i);
  assert.match(html, /aria-live="polite"/i);
  assert.match(html, /data:image\/svg\+xml/);
});
