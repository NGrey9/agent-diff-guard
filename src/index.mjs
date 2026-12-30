export { parseUnifiedDiff, normalizeDiffPath } from './diff-parser.mjs';
export { loadConfig, normalizeConfig, DEFAULT_CONFIG, MAX_CHAINGUARD_ANNOTATIONS } from './config.mjs';
export { analyzeDiff, RULE_CATALOG, MAX_ANNOTATIONS_HARD_CAP } from './engine.mjs';
export {
  formatChainguardOutput,
  formatAnnotationLine,
  formatMarkdownSummary,
  formatRemediationJson
} from './formatter.mjs';
export { resolveGitDiff, assertSafeGitRef } from './git-diff.mjs';
export { sha256Hex, computeEvidenceHash } from './rules/r5-remediation-contract.mjs';
export { damerauLevenshtein, findSlopsquatMatch, TOP_PACKAGES } from './rules/r2-supply-chain.mjs';
