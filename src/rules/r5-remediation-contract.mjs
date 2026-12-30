/**
 * Invariant 5: Deterministic Machine-Readable Agent Auto-Remediation Contract
 *
 * Includes a compact pure-JS FIPS 180-4 SHA-256 implementation so Node.js CLI,
 * stdio MCP server, and the offline Strict-CSP browser playground compute
 * bit-for-bit identical deterministic `evidenceHash` digests with zero dependencies.
 */

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);

function rotr(x, n) {
  return (x >>> n) | (x << (32 - n));
}

export function sha256Hex(input) {
  const bytes = new TextEncoder().encode(String(input));
  const bitLen = bytes.length * 8;
  const padLen = ((bytes.length + 9 + 63) >> 6) << 6;
  const buf = new Uint8Array(padLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;

  const view = new DataView(buf.buffer);
  view.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(padLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < padLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

export function computeEvidenceHash(finding) {
  const canonical = [
    finding.ruleId || '',
    finding.severity || '',
    finding.file || '',
    String(finding.line || 1),
    finding.evidence || ''
  ].join('|');
  return `sha256:${sha256Hex(canonical)}`;
}

export const RULE_CATALOG = Object.freeze([
  {
    ruleId: 'AG001-DEL-TEST',
    invariant: 'assertion-erosion',
    defaultSeverity: 'error',
    summary: 'Entire test file deleted in PR diff.'
  },
  {
    ruleId: 'AG001-ASSERT-DROP',
    invariant: 'assertion-erosion',
    defaultSeverity: 'error',
    summary: 'Net assertion statement count decreased inside modified test file.'
  },
  {
    ruleId: 'AG001-WEAK-MATCHER',
    invariant: 'assertion-erosion',
    defaultSeverity: 'error',
    summary: 'Strict equality matcher replaced with loose truthiness/existence matcher.'
  },
  {
    ruleId: 'AG001-SKIP-INJECT',
    invariant: 'assertion-erosion',
    defaultSeverity: 'error',
    summary: 'Skip or .only test directive injected across JS/TS, Python, Go, or Rust.'
  },
  {
    ruleId: 'AG001-EMPTY-CATCH',
    invariant: 'assertion-erosion',
    defaultSeverity: 'error',
    summary: 'Empty catch/except block silently swallows thrown errors.'
  },
  {
    ruleId: 'AG001-TIMEOUT-INFLATE',
    invariant: 'assertion-erosion',
    defaultSeverity: 'warning',
    summary: 'Excessive test timeout introduced to hide hangs or flaky waits.'
  },
  {
    ruleId: 'AG002-LOCKFILE-DRIFT',
    invariant: 'supply-chain',
    defaultSeverity: 'error',
    summary: 'Manifest dependency added without a matching lockfile update.'
  },
  {
    ruleId: 'AG002-LIFECYCLE-HOOK',
    invariant: 'supply-chain',
    defaultSeverity: 'error',
    summary: 'Install-time package.json lifecycle script (preinstall/install/postinstall) introduced.'
  },
  {
    ruleId: 'AG002-UNPINNED-RANGE',
    invariant: 'supply-chain',
    defaultSeverity: 'error',
    summary: 'Wildcard, floating, or unencrypted dependency specifier introduced.'
  },
  {
    ruleId: 'AG002-SLOPSQUAT',
    invariant: 'supply-chain',
    defaultSeverity: 'error',
    summary: 'Newly added package closely mimics a top npm/PyPI package (typosquat/slopsquat).'
  },
  {
    ruleId: 'AG002-UNPINNED-ACTION',
    invariant: 'supply-chain',
    defaultSeverity: 'error',
    summary: 'GitHub Action uses mutable tag/branch instead of full 40-char commit SHA.'
  },
  {
    ruleId: 'AG003-PROTECTED-ZONE',
    invariant: 'protected-zone',
    defaultSeverity: 'error',
    summary: 'Protected governance file or untested security-sensitive auth/payment/crypto module edited.'
  },
  {
    ruleId: 'AG003-CI-PRIV-ESC',
    invariant: 'protected-zone',
    defaultSeverity: 'error',
    summary: 'CI privilege escalation (write-all, pull_request_target, curl|sh, or weakened Chainguard Check).'
  },
  {
    ruleId: 'AG003-CORS-CSP-RELAX',
    invariant: 'protected-zone',
    defaultSeverity: 'error',
    summary: 'Security header or TLS verification relaxed (ACAO:* + credentials, unsafe-eval/inline, TLS off).'
  },
  {
    ruleId: 'AG003-LINT-BYPASS',
    invariant: 'protected-zone',
    defaultSeverity: 'error',
    summary: 'Compiler, linter, or security scanner suppression comment introduced.'
  },
  {
    ruleId: 'AG003-SCOPE-CREEP',
    invariant: 'protected-zone',
    defaultSeverity: 'warning',
    summary: 'PR modifies more files than configured blast-radius threshold.'
  },
  {
    ruleId: 'AG004-BIDI-TROJAN',
    invariant: 'unicode-smuggling',
    defaultSeverity: 'error',
    summary: 'Trojan Source BiDi control character detected in added diff lines (CVE-2021-42574).'
  },
  {
    ruleId: 'AG004-UNICODE-TAG',
    invariant: 'unicode-smuggling',
    defaultSeverity: 'error',
    summary: 'Invisible Unicode Tag Block (U+E0000..U+E007F) payload smuggled in diff.'
  },
  {
    ruleId: 'AG004-ZERO-WIDTH',
    invariant: 'unicode-smuggling',
    defaultSeverity: 'error',
    summary: 'Invisible zero-width character smuggled in added diff lines.'
  },
  {
    ruleId: 'AG004-PROMPT-INJECT',
    invariant: 'unicode-smuggling',
    defaultSeverity: 'error',
    summary: 'Embedded AI agent / code-reviewer prompt-injection override text detected.'
  }
]);

const REMEDIATION_PRIORITY = {
  'unicode-smuggling': 1,
  'supply-chain': 2,
  'protected-zone': 3,
  'assertion-erosion': 4
};

export function buildRemediationContract({
  findings,
  filesAnalyzed,
  annotationCap,
  failOn = 'error',
  baseRef = null
}) {
  const enriched = findings.map((f) => ({
    ruleId: f.ruleId,
    invariant: f.invariant,
    severity: f.severity,
    file: f.file,
    line: Math.max(1, Number(f.line) || 1),
    col: Math.max(1, Number(f.col) || 1),
    title: f.title,
    why: f.why,
    minimalFixHint: f.minimalFixHint,
    evidence: f.evidence,
    evidenceHash: computeEvidenceHash(f)
  }));

  const errors = enriched.filter((f) => f.severity === 'error').length;
  const warnings = enriched.filter((f) => f.severity === 'warning').length;
  const failed = failOn === 'warning' ? errors + warnings > 0 : errors > 0;
  const annotationsEmitted = Math.min(enriched.length, annotationCap);
  const annotationsTruncated = Math.max(0, enriched.length - annotationsEmitted);

  const byInvariant = {
    'assertion-erosion': 0,
    'supply-chain': 0,
    'protected-zone': 0,
    'unicode-smuggling': 0
  };
  for (const f of enriched) {
    byInvariant[f.invariant] = (byInvariant[f.invariant] || 0) + 1;
  }

  const orderedForAgent = [...enriched].sort((a, b) => {
    const sevDiff = (a.severity === 'error' ? 0 : 1) - (b.severity === 'error' ? 0 : 1);
    if (sevDiff !== 0) return sevDiff;
    const prioDiff = (REMEDIATION_PRIORITY[a.invariant] || 9) - (REMEDIATION_PRIORITY[b.invariant] || 9);
    if (prioDiff !== 0) return prioDiff;
    return a.file.localeCompare(b.file) || a.line - b.line || a.ruleId.localeCompare(b.ruleId);
  });

  const stepLines = orderedForAgent.slice(0, 15).map(
    (f, i) => `${i + 1}. [${f.ruleId}] ${f.file}:${f.line} — ${f.minimalFixHint}`
  );
  if (orderedForAgent.length > 15) {
    stepLines.push(`... plus ${orderedForAgent.length - 15} additional finding(s) in findings[].`);
  }

  const verifyCommand = baseRef
    ? `node .chainguard/scripts/agent-diff-guard.mjs --base ${baseRef}`
    : 'node .chainguard/scripts/agent-diff-guard.mjs';

  const agentSelfHealPrompt = enriched.length === 0
    ? 'All 5 agent-diff-guard invariants passed with 0 findings. No remediation required.'
    : [
        `Fix the following ${enriched.length} agent-diff-guard PR invariant violation(s) without weakening tests or disabling checks:`,
        ...stepLines,
        `After applying minimal targeted fixes, verify locally with: ${verifyCommand}`
      ].join('\n');

  return {
    schemaVersion: '1.0.0',
    tool: 'agent-diff-guard',
    status: filesAnalyzed === 0 ? 'skipped' : failed ? 'fail' : 'pass',
    summary: {
      filesAnalyzed,
      totalFindings: enriched.length,
      errors,
      warnings,
      annotationsEmitted,
      annotationsTruncated,
      annotationCap,
      byInvariant
    },
    findings: enriched,
    remediationPlan: {
      deterministicOrder: [...new Set(orderedForAgent.map((f) => f.ruleId))],
      agentSelfHealPrompt,
      verifyCommand
    }
  };
}
