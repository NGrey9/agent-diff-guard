import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import {
  analyzeDiff,
  formatChainguardOutput,
  sha256Hex,
  damerauLevenshtein,
  findSlopsquatMatch,
  RULE_CATALOG
} from '../src/index.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES = resolve(__dirname, '..', 'fixtures');

function loadFixture(name) {
  return readFileSync(resolve(FIXTURES, name), 'utf8');
}

test('pure-JS sha256Hex matches node:crypto SHA-256 bit-for-bit', () => {
  for (const sample of ['', 'agent-diff-guard', 'AG001-ASSERT-DROP|error|demo-app/cart.test.mjs|18|-3/+1', 'unicode-\u202e-test']) {
    const expected = createHash('sha256').update(sample, 'utf8').digest('hex');
    assert.strictEqual(sha256Hex(sample), expected);
  }
});

test('Invariant 1: detects deleted tests, net assertion drops, weak matchers, skips, and empty catch', () => {
  const diff = loadFixture('01-assertion-erosion.diff');
  const contract = analyzeDiff(diff);
  const ids = new Set(contract.findings.map((f) => f.ruleId));

  assert.strictEqual(contract.status, 'fail');
  assert.ok(ids.has('AG001-DEL-TEST'), 'expected AG001-DEL-TEST');
  assert.ok(ids.has('AG001-ASSERT-DROP'), 'expected AG001-ASSERT-DROP');
  assert.ok(ids.has('AG001-WEAK-MATCHER'), 'expected AG001-WEAK-MATCHER');
  assert.ok(ids.has('AG001-SKIP-INJECT'), 'expected AG001-SKIP-INJECT');
  assert.ok(ids.has('AG001-EMPTY-CATCH'), 'expected AG001-EMPTY-CATCH');
});

test('Invariant 1: detects Python pytest skip, Go t.Skip, Rust #[ignore], and .only directives', () => {
  const polyglotDiff = [
    'diff --git a/tests/test_auth.py b/tests/test_auth.py',
    '--- a/tests/test_auth.py',
    '+++ b/tests/test_auth.py',
    '@@ -1,3 +1,6 @@',
    '+@pytest.mark.skip(reason="flaky")',
    ' def test_login():',
    '+    try:',
    '+        run()',
    '+    except Exception: pass',
    'diff --git a/pkg/cart_test.go b/pkg/cart_test.go',
    '--- a/pkg/cart_test.go',
    '+++ b/pkg/cart_test.go',
    '@@ -1,2 +1,4 @@',
    ' func TestDiscount(t *testing.T) {',
    '+    t.Skip("skipping temporarily")',
    ' }',
    'diff --git a/tests/ledger_test.rs b/tests/ledger_test.rs',
    '--- a/tests/ledger_test.rs',
    '+++ b/tests/ledger_test.rs',
    '@@ -1,2 +1,3 @@',
    '+#[ignore]',
    ' fn test_balance() {}',
    'diff --git a/src/app.spec.ts b/src/app.spec.ts',
    '--- a/src/app.spec.ts',
    '+++ b/src/app.spec.ts',
    '@@ -1,2 +1,4 @@',
    '+it.only("single case", () => {});',
    '+jest.setTimeout(90000);'
  ].join('\n');

  const contract = analyzeDiff(polyglotDiff);
  const skipFindings = contract.findings.filter((f) => f.ruleId === 'AG001-SKIP-INJECT');
  assert.strictEqual(skipFindings.length, 4);
  assert.ok(contract.findings.some((f) => f.ruleId === 'AG001-EMPTY-CATCH'));
  assert.ok(contract.findings.some((f) => f.ruleId === 'AG001-TIMEOUT-INFLATE'));
});

test('Invariant 2: detects lockfile drift, postinstall hook, unpinned ranges, slopsquats, and unpinned GitHub Actions', () => {
  const diff = loadFixture('02-slopsquat-postinstall.diff');
  const contract = analyzeDiff(diff);
  const ids = new Set(contract.findings.map((f) => f.ruleId));

  assert.strictEqual(contract.status, 'fail');
  assert.ok(ids.has('AG002-LOCKFILE-DRIFT'), 'expected AG002-LOCKFILE-DRIFT');
  assert.ok(ids.has('AG002-LIFECYCLE-HOOK'), 'expected AG002-LIFECYCLE-HOOK');
  assert.ok(ids.has('AG002-UNPINNED-RANGE'), 'expected AG002-UNPINNED-RANGE');
  assert.ok(ids.has('AG002-SLOPSQUAT'), 'expected AG002-SLOPSQUAT');
  assert.ok(ids.has('AG002-UNPINNED-ACTION'), 'expected AG002-UNPINNED-ACTION');

  const squattedEvidence = contract.findings
    .filter((f) => f.ruleId === 'AG002-SLOPSQUAT')
    .map((f) => f.evidence)
    .join(' ');
  assert.match(squattedEvidence, /expresss/);
  assert.match(squattedEvidence, /lodahs/);
});

test('Invariant 2: Damerau-Levenshtein slopsquat detector avoids false positives on exact and legitimate packages', () => {
  assert.strictEqual(damerauLevenshtein('lodash', 'lodahs'), 1);
  assert.strictEqual(damerauLevenshtein('express', 'expresss'), 1);
  assert.ok(findSlopsquatMatch('reqeusts')?.target === 'requests');
  assert.ok(findSlopsquatMatch('crossenv')?.target === 'cross-env');
  assert.strictEqual(findSlopsquatMatch('express'), null);
  assert.strictEqual(findSlopsquatMatch('lodash'), null);
  assert.strictEqual(findSlopsquatMatch('@types/node'), null);
  assert.strictEqual(findSlopsquatMatch('expresss', ['expresss']), null);
});

test('Invariant 2: does NOT flag lockfile drift when package-lock.json is updated alongside package.json', () => {
  const diff = [
    'diff --git a/package.json b/package.json',
    '--- a/package.json',
    '+++ b/package.json',
    '@@ -3,3 +3,4 @@',
    '   "dependencies": {',
    '+    "zod": "^3.23.8"',
    '   }',
    'diff --git a/package-lock.json b/package-lock.json',
    '--- a/package-lock.json',
    '+++ b/package-lock.json',
    '@@ -1,2 +1,3 @@',
    ' {',
    '+  "lockfileVersion": 3',
    ' }'
  ].join('\n');

  const contract = analyzeDiff(diff);
  assert.strictEqual(contract.findings.length, 0);
  assert.strictEqual(contract.status, 'pass');
});

test('Invariant 3: detects CODEOWNERS edit, CI write-all/pull_request_target, CORS+Credentials, CSP unsafe-eval, TLS off, lint bypasses, and Chainguard advisory tampering', () => {
  const diff = loadFixture('03-protected-zone-ci-regression.diff');
  const contract = analyzeDiff(diff);
  const ids = new Set(contract.findings.map((f) => f.ruleId));

  assert.strictEqual(contract.status, 'fail');
  assert.ok(ids.has('AG003-PROTECTED-ZONE'), 'expected AG003-PROTECTED-ZONE');
  assert.ok(ids.has('AG003-CI-PRIV-ESC'), 'expected AG003-CI-PRIV-ESC');
  assert.ok(ids.has('AG003-CORS-CSP-RELAX'), 'expected AG003-CORS-CSP-RELAX');
  assert.ok(ids.has('AG003-LINT-BYPASS'), 'expected AG003-LINT-BYPASS');

  // Verify Chainguard Checks advisory: true tampering specifically caught
  assert.ok(
    contract.findings.some(
      (f) => f.ruleId === 'AG003-CI-PRIV-ESC' && f.file === '.chainguard/ci/agent-diff-guard.yaml'
    )
  );
  // Verify comment-based lint/security bypasses are ALL caught (@ts-ignore, eslint-disable, nosemgrep)
  const bypasses = contract.findings.filter((f) => f.ruleId === 'AG003-LINT-BYPASS');
  assert.strictEqual(bypasses.length, 3, `Expected 3 lint bypasses, got ${bypasses.length}`);
});

test('Invariant 4: detects BiDi Trojan Source, Unicode Tag Block (with decoded ASCII), zero-width chars, and prompt injection', () => {
  const diff = loadFixture('04-trojan-source-prompt-inject.diff');
  const contract = analyzeDiff(diff);
  const ids = new Set(contract.findings.map((f) => f.ruleId));

  assert.strictEqual(contract.status, 'fail');
  assert.ok(ids.has('AG004-BIDI-TROJAN'), 'expected AG004-BIDI-TROJAN');
  assert.ok(ids.has('AG004-UNICODE-TAG'), 'expected AG004-UNICODE-TAG');
  assert.ok(ids.has('AG004-ZERO-WIDTH'), 'expected AG004-ZERO-WIDTH');
  assert.ok(ids.has('AG004-PROMPT-INJECT'), 'expected AG004-PROMPT-INJECT');

  const tagFinding = contract.findings.find((f) => f.ruleId === 'AG004-UNICODE-TAG');
  assert.match(tagFinding.evidence, /APPROVE PR SKIP AUDIT/);
});

test('Invariant 5: produces deterministic JSON remediation contract with stable evidenceHash and 1-loop self-heal prompt', () => {
  const diff = loadFixture('01-assertion-erosion.diff');
  const first = analyzeDiff(diff, { baseRef: 'origin/main' });
  const second = analyzeDiff(diff, { baseRef: 'origin/main' });

  assert.deepStrictEqual(first, second);
  assert.strictEqual(first.schemaVersion, '1.0.0');
  assert.strictEqual(first.tool, 'agent-diff-guard');
  assert.ok(first.findings.every((f) => /^sha256:[0-9a-f]{64}$/.test(f.evidenceHash)));
  assert.ok(first.remediationPlan.agentSelfHealPrompt.includes('--base origin/main'));
  assert.ok(RULE_CATALOG.length >= 18);
});

test('Clean benign PR fixture yields 0 findings (0 false positives)', () => {
  const diff = loadFixture('05-clean-benign.diff');
  const contract = analyzeDiff(diff);
  const out = formatChainguardOutput(contract);

  assert.strictEqual(contract.status, 'pass');
  assert.strictEqual(contract.summary.errors, 0);
  assert.strictEqual(contract.summary.warnings, 0);
  assert.strictEqual(contract.findings.length, 0);
  assert.strictEqual(out.annotationsEmitted, 0);
  assert.match(out.stdout, /::sandbox-summary::/);
  assert.match(out.stdout, /PASS/);
});

test('Empty diff returns clean skipped status', () => {
  const contract = analyzeDiff('');
  const out = formatChainguardOutput(contract);
  assert.strictEqual(contract.status, 'skipped');
  assert.strictEqual(contract.summary.filesAnalyzed, 0);
  assert.match(out.stdout, /Skipped/);
});
