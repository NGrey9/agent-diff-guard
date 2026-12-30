/**
 * Default configuration and optional `.agentguard.json` loader (zero dependencies).
 */

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const MAX_CHAINGUARD_ANNOTATIONS = 50;

export const DEFAULT_CONFIG = Object.freeze({
  maxAnnotations: MAX_CHAINGUARD_ANNOTATIONS,
  maxFilesWarning: 25,
  failOn: 'error', // 'error' | 'warning'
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
});

export function normalizeConfig(raw = {}) {
  const merged = {
    ...DEFAULT_CONFIG,
    ...(raw && typeof raw === 'object' ? raw : {})
  };

  const requestedCap = Number.isFinite(Number(merged.maxAnnotations))
    ? Math.floor(Number(merged.maxAnnotations))
    : MAX_CHAINGUARD_ANNOTATIONS;

  // Chainguard Checks strictly shows at most 50 annotations per check.
  merged.maxAnnotations = Math.max(1, Math.min(MAX_CHAINGUARD_ANNOTATIONS, requestedCap));

  const maxFiles = Number.isFinite(Number(merged.maxFilesWarning))
    ? Math.floor(Number(merged.maxFilesWarning))
    : DEFAULT_CONFIG.maxFilesWarning;
  merged.maxFilesWarning = Math.max(1, maxFiles);

  merged.failOn = merged.failOn === 'warning' ? 'warning' : 'error';
  merged.protectedZones = Array.isArray(merged.protectedZones)
    ? merged.protectedZones.map(String)
    : [...DEFAULT_CONFIG.protectedZones];
  merged.sensitivePathPatterns = Array.isArray(merged.sensitivePathPatterns)
    ? merged.sensitivePathPatterns.map(String)
    : [...DEFAULT_CONFIG.sensitivePathPatterns];
  merged.disabledRules = Array.isArray(merged.disabledRules)
    ? merged.disabledRules.map(String)
    : [];
  merged.knownGoodPackages = Array.isArray(merged.knownGoodPackages)
    ? merged.knownGoodPackages.map((s) => String(s).toLowerCase())
    : [];

  return merged;
}

export function loadConfig({ cwd = process.cwd(), configPath = null, overrides = {} } = {}) {
  let fileConfig = {};
  const candidate = configPath
    ? resolve(cwd, configPath)
    : resolve(cwd, '.agentguard.json');

  if (existsSync(candidate)) {
    const raw = readFileSync(candidate, 'utf8');
    fileConfig = JSON.parse(raw);
  } else if (configPath) {
    throw new Error(`Config file not found: ${configPath}`);
  }

  return normalizeConfig({ ...fileConfig, ...overrides });
}
