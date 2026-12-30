/**
 * Core browser-safe + Node.js analysis engine for agent-diff-guard.
 */

import { parseUnifiedDiff } from './diff-parser.mjs';
import { runAssertionErosionRule } from './rules/r1-assertion-erosion.mjs';
import { runSupplyChainRule } from './rules/r2-supply-chain.mjs';
import { runProtectedZoneRule } from './rules/r3-protected-zone.mjs';
import { runUnicodeSmugglingRule } from './rules/r4-unicode-smuggling.mjs';
import { buildRemediationContract, RULE_CATALOG } from './rules/r5-remediation-contract.mjs';

export const MAX_ANNOTATIONS_HARD_CAP = 50;

const DEFAULT_ENGINE_CONFIG = {
  maxAnnotations: MAX_ANNOTATIONS_HARD_CAP,
  maxFilesWarning: 25,
  failOn: 'error',
  protectedZones: [
    'CODEOWNERS',
    '.github/CODEOWNERS',
    'docs/CODEOWNERS',
    'SECURITY.md',
    '.github/SECURITY.md',
    '.chainguard/',
    '.github/workflows/'
  ],
  sensitivePathPatterns: [
    '(^|/)(auth|rbac|acl|permission|middleware|security|session|jwt|oauth|billing|payment|crypto)[^/]*\\.(js|mjs|cjs|ts|tsx|py|go|rs|java|rb)$'
  ],
  disabledRules: [],
  knownGoodPackages: []
};

function sanitizeConfig(config = {}) {
  const merged = { ...DEFAULT_ENGINE_CONFIG, ...(config || {}) };
  const cap = Number.isFinite(Number(merged.maxAnnotations))
    ? Math.floor(Number(merged.maxAnnotations))
    : MAX_ANNOTATIONS_HARD_CAP;
  merged.maxAnnotations = Math.max(1, Math.min(MAX_ANNOTATIONS_HARD_CAP, cap));
  merged.failOn = merged.failOn === 'warning' ? 'warning' : 'error';
  merged.disabledRules = Array.isArray(merged.disabledRules) ? merged.disabledRules : [];
  merged.knownGoodPackages = Array.isArray(merged.knownGoodPackages)
    ? merged.knownGoodPackages.map((s) => String(s).toLowerCase())
    : [];
  return merged;
}

export function analyzeDiff(diffText, options = {}) {
  const config = sanitizeConfig(options.config || options);
  const files = parseUnifiedDiff(diffText);

  if (files.length === 0) {
    return buildRemediationContract({
      findings: [],
      filesAnalyzed: 0,
      annotationCap: config.maxAnnotations,
      failOn: config.failOn,
      baseRef: options.baseRef || null
    });
  }

  const rawFindings = [
    ...runAssertionErosionRule(files, config),
    ...runSupplyChainRule(files, config),
    ...runProtectedZoneRule(files, config),
    ...runUnicodeSmugglingRule(files, config)
  ];

  const disabled = new Set(config.disabledRules);
  const seen = new Set();
  const deduped = [];

  for (const f of rawFindings) {
    if (disabled.has(f.ruleId) || disabled.has(f.invariant)) continue;
    const key = `${f.ruleId}|${f.file}|${f.line}|${f.title}|${f.evidence}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(f);
  }

  // Deterministic ordering: errors before warnings, then file, line, ruleId
  deduped.sort((a, b) => {
    const sevA = a.severity === 'error' ? 0 : 1;
    const sevB = b.severity === 'error' ? 0 : 1;
    if (sevA !== sevB) return sevA - sevB;
    return (
      String(a.file).localeCompare(String(b.file)) ||
      (Number(a.line) || 1) - (Number(b.line) || 1) ||
      String(a.ruleId).localeCompare(String(b.ruleId))
    );
  });

  return buildRemediationContract({
    findings: deduped,
    filesAnalyzed: files.length,
    annotationCap: config.maxAnnotations,
    failOn: config.failOn,
    baseRef: options.baseRef || null
  });
}

export { RULE_CATALOG };
