import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

function walkFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

test('Chainguard Checks directory layout is strictly compliant (no ci.yaml conflict, valid YAML/MD in .chainguard/ci/)', () => {
  assert.strictEqual(
    existsSync(resolve(ROOT, '.chainguard', 'ci.yaml')),
    false,
    'Directory layout must NOT coexist with .chainguard/ci.yaml'
  );

  const ciDir = resolve(ROOT, '.chainguard', 'ci');
  assert.ok(existsSync(ciDir), '.chainguard/ci/ directory must exist');

  const entries = readdirSync(ciDir);
  assert.ok(entries.includes('agent-diff-guard.yaml'));
  assert.ok(entries.includes('firedrill-ci-guard.yaml'));

  // Official Chainguard Checks rule: .chainguard/ci/ only permits .yaml, .md, and env/resources/services dirs
  for (const entry of entries) {
    assert.match(entry, /\.(yaml|md)$/, `Unexpected file in .chainguard/ci/: ${entry}`);
  }

  for (const yamlName of ['agent-diff-guard.yaml', 'firedrill-ci-guard.yaml']) {
    const text = readFileSync(resolve(ciDir, yamlName), 'utf8');
    assert.match(text, /^version:\s*1\b/m, `${yamlName} must declare version: 1`);
    assert.match(text, /packages:\s*\[bash,\s*git,\s*nodejs-22\]/, `${yamlName} must pin Wolfi packages`);
    assert.match(text, /^\s+trigger:\s*\[.*presubmit.*\]/m, `${yamlName} must set presubmit trigger`);
    assert.doesNotMatch(text, /^\s*network\s*:/m, `${yamlName} must be zero-egress (no network block)`);
    assert.doesNotMatch(text, /^\s*(runs-on|jobs|on)\s*:/m, `${yamlName} must not contain GitHub Actions keys`);

    const docMatch = /^\s+docs:\s*(\S+)/m.exec(text);
    assert.ok(docMatch, `${yamlName} should reference companion Markdown docs`);
    assert.ok(existsSync(resolve(ciDir, docMatch[1])), `Missing docs file ${docMatch[1]}`);
  }
});

test('Zero external runtime dependencies and zero network-egress API calls in source and bundles', () => {
  const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'));
  assert.deepStrictEqual(pkg.dependencies, {});
  assert.deepStrictEqual(pkg.devDependencies, {});

  const codeFiles = [
    ...walkFiles(resolve(ROOT, 'src')),
    resolve(ROOT, '.chainguard', 'scripts', 'agent-diff-guard.mjs'),
    resolve(ROOT, 'docs', 'engine-bundle.js'),
    resolve(ROOT, 'docs', 'app.js')
  ];

  const forbiddenNetApis = /\b(?:fetch\s*\(|XMLHttpRequest|WebSocket|http\.request|https\.request|net\.connect|tls\.connect|dgram\.createSocket|dns\.lookup)\b/;
  const forbiddenNodeNetImports = /from\s+['"]node:(?:http|https|http2|net|tls|dgram|dns)['"]/;

  for (const file of codeFiles) {
    const src = readFileSync(file, 'utf8');
    assert.doesNotMatch(src, forbiddenNetApis, `Network API call found in ${file}`);
    assert.doesNotMatch(src, forbiddenNodeNetImports, `Network module import found in ${file}`);
  }
});

test('Generated standalone Chainguard & browser bundles match src/ byte-for-byte', () => {
  const output = execFileSync(process.execPath, [resolve(ROOT, 'scripts', 'build-bundles.mjs'), '--check'], {
    cwd: ROOT,
    encoding: 'utf8'
  });
  assert.match(output, /byte-for-byte/);
});

test('docs/index.html enforces Strict-CSP, inline SVG favicon, and zero external CDN links', () => {
  const html = readFileSync(resolve(ROOT, 'docs', 'index.html'), 'utf8');
  assert.match(html, /http-equiv="Content-Security-Policy"/i);
  assert.match(html, /default-src 'self'/);
  assert.doesNotMatch(html, /unsafe-inline|unsafe-eval/i);
  assert.match(html, /rel="icon"[^>]*image\/svg\+xml|image\/svg\+xml[^>]*rel="icon"/is);
  assert.doesNotMatch(html, /https?:\/\/[^\s"']+\.(?:js|css|woff2?)/i);
  assert.doesNotMatch(html, /\bon(?:click|change|input|load|submit)\s*=/i);
  assert.doesNotMatch(html, /\sstyle="/i);
});
