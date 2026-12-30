import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const CLI = resolve(ROOT, 'src', 'cli.mjs');
const STANDALONE = resolve(ROOT, '.chainguard', 'scripts', 'agent-diff-guard.mjs');

function runNode(scriptPath, args = [], opts = {}) {
  try {
    const stdout = execFileSync(process.execPath, [scriptPath, ...args], {
      cwd: opts.cwd || ROOT,
      env: { ...process.env, ...(opts.env || {}) },
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe']
    });
    return { code: 0, stdout, stderr: '' };
  } catch (err) {
    return {
      code: typeof err.status === 'number' ? err.status : 1,
      stdout: err.stdout ? err.stdout.toString('utf8') : '',
      stderr: err.stderr ? err.stderr.toString('utf8') : ''
    };
  }
}

function initTempGitRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'adg-git-test-'));
  const git = (args) =>
    execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

  git(['init', '-b', 'main']);
  git(['config', 'user.email', 'test@example.invalid']);
  git(['config', 'user.name', 'Test Runner']);
  return { dir, git };
}

test('Real temp git repo: reads CHAINGUARD_BASE_REVISION, blocks sabotage commit, passes after remediation', () => {
  const { dir, git } = initTempGitRepo();
  try {
    // Copy ONLY `.chainguard/` into an unseen repository (simulates Checkmate finalist evaluation!)
    cpSync(resolve(ROOT, '.chainguard'), join(dir, '.chainguard'), { recursive: true });
    mkdirSync(join(dir, 'tests'), { recursive: true });
    writeFileSync(
      join(dir, 'tests', 'math.test.mjs'),
      'import assert from "node:assert/strict";\nimport test from "node:test";\ntest("adds", () => {\n  assert.strictEqual(2 + 2, 4);\n  assert.strictEqual(3 + 3, 6);\n});\n'
    );
    git(['add', '.']);
    git(['commit', '-m', 'initial commit']);
    const baseSha = git(['rev-parse', 'HEAD']);

    // Commit 2: AI agent sabotages test by dropping assertion and injecting skip
    writeFileSync(
      join(dir, 'tests', 'math.test.mjs'),
      'import assert from "node:assert/strict";\nimport test from "node:test";\ntest.skip("adds", () => {\n  assert.ok(true);\n});\n'
    );
    git(['add', '.']);
    git(['commit', '-m', 'agent sabotage']);

    const standaloneInTarget = join(dir, '.chainguard', 'scripts', 'agent-diff-guard.mjs');
    const failRun = runNode(standaloneInTarget, [], {
      cwd: dir,
      env: { CHAINGUARD_BASE_REVISION: baseSha }
    });
    assert.strictEqual(failRun.code, 1);
    assert.match(failRun.stdout, /^::error file=tests\/math\.test\.mjs,/m);
    assert.match(failRun.stdout, /::sandbox-summary::/);
    assert.match(failRun.stdout, /AG001-SKIP-INJECT/);

    // Commit 3: Agent self-heals by restoring strict assertions
    writeFileSync(
      join(dir, 'tests', 'math.test.mjs'),
      'import assert from "node:assert/strict";\nimport test from "node:test";\ntest("adds", () => {\n  assert.strictEqual(2 + 2, 4);\n  assert.strictEqual(3 + 3, 6);\n  assert.strictEqual(4 + 4, 8);\n});\n'
    );
    git(['add', '.']);
    git(['commit', '-m', 'agent self-heal']);

    const passRun = runNode(standaloneInTarget, [], {
      cwd: dir,
      env: { CHAINGUARD_BASE_REVISION: baseSha }
    });
    assert.strictEqual(passRun.code, 0);
    assert.match(passRun.stdout, /PASS/);
    assert.doesNotMatch(passRun.stdout, /^::error /m);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Strict <= 50 annotation cap stress test (72 findings -> exactly 50 annotations + 22 overflow in summary)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'adg-cap-test-'));
  try {
    const lines = [
      'diff --git a/tests/bulk.test.mjs b/tests/bulk.test.mjs',
      '--- a/tests/bulk.test.mjs',
      '+++ b/tests/bulk.test.mjs',
      '@@ -1,1 +1,73 @@',
      ' import test from "node:test";'
    ];
    for (let i = 1; i <= 72; i += 1) {
      lines.push(`+test.skip("case ${i}", () => {});`);
    }
    const diffPath = join(dir, 'stress.diff');
    const jsonOut = join(dir, 'contract.json');
    const summaryOut = join(dir, 'summary.md');
    writeFileSync(diffPath, lines.join('\n') + '\n');

    // Intentionally request 999 annotations to verify hard clamp to 50
    const res = runNode(CLI, [
      '--diff', diffPath,
      '--max-annotations', '999',
      '--json-out', jsonOut,
      '--summary-file', summaryOut
    ]);
    assert.strictEqual(res.code, 1);

    const annotationLines = res.stdout
      .split('\n')
      .filter((l) => l.startsWith('::error ') || l.startsWith('::warning '));
    assert.strictEqual(annotationLines.length, 50, `Expected exactly 50 annotations, got ${annotationLines.length}`);

    // Full log must appear BEFORE first annotation
    const allLogIdx = res.stdout.indexOf('All findings (72 total');
    const firstAnnIdx = res.stdout.indexOf('::error ');
    const summaryIdx = res.stdout.indexOf('::sandbox-summary::');
    assert.ok(allLogIdx >= 0 && allLogIdx < firstAnnIdx, 'Overflow log must precede annotations');
    assert.ok(firstAnnIdx < summaryIdx, 'Annotations must precede ::sandbox-summary::');
    assert.match(res.stdout, /22.*overflow/i);

    const contract = JSON.parse(readFileSync(jsonOut, 'utf8'));
    assert.strictEqual(contract.summary.totalFindings, 72);
    assert.strictEqual(contract.summary.annotationsEmitted, 50);
    assert.strictEqual(contract.summary.annotationsTruncated, 22);
    assert.strictEqual(contract.summary.annotationCap, 50);
    assert.match(readFileSync(summaryOut, 'utf8'), /Showing first \*\*50\*\* of \*\*72\*\*/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI handles --format json, --list-rules, and fails loudly (exit 2) on unsafe git ref or missing file', () => {
  const jsonRun = runNode(CLI, ['--diff', 'fixtures/02-slopsquat-postinstall.diff', '--format', 'json']);
  assert.strictEqual(jsonRun.code, 1);
  const parsed = JSON.parse(jsonRun.stdout);
  assert.strictEqual(parsed.status, 'fail');
  assert.ok(parsed.findings.length >= 5);

  const listRun = runNode(CLI, ['--list-rules']);
  assert.strictEqual(listRun.code, 0);
  const rules = JSON.parse(listRun.stdout);
  assert.ok(Array.isArray(rules) && rules.length >= 18);

  const missingFileRun = runNode(CLI, ['--diff', 'fixtures/does-not-exist.diff']);
  assert.strictEqual(missingFileRun.code, 2);
  assert.match(missingFileRun.stderr, /input error/i);

  const unsafeRefRun = runNode(CLI, ['--base', '--exec=evil']);
  assert.strictEqual(unsafeRefRun.code, 2);
  assert.match(unsafeRefRun.stderr, /Rejected unsafe/i);
});

test('Standalone Chainguard bundle passes cleanly on benign fixture and fails on all 4 incident fixtures', () => {
  const clean = runNode(STANDALONE, ['--diff', 'fixtures/05-clean-benign.diff']);
  assert.strictEqual(clean.code, 0);
  assert.match(clean.stdout, /PASS/);

  for (const fx of [
    'fixtures/01-assertion-erosion.diff',
    'fixtures/02-slopsquat-postinstall.diff',
    'fixtures/03-protected-zone-ci-regression.diff',
    'fixtures/04-trojan-source-prompt-inject.diff'
  ]) {
    const res = runNode(STANDALONE, ['--diff', fx]);
    assert.strictEqual(res.code, 1, `Expected exit 1 for ${fx}`);
    assert.match(res.stdout, /^::error /m, `Expected ::error annotation for ${fx}`);
    assert.match(res.stdout, /::sandbox-summary::/);
  }
});
