/**
 * Invariant 3: Protected-Zone & Security-Control Regression Gate
 *
 * Flags:
 *  - Unauthorized edits to governance/security zones (CODEOWNERS, SECURITY.md, .chainguard/**, auth/RBAC/middleware without tests)
 *  - CI workflow privilege escalations (permissions: write-all, pull_request_target, curl|sh, weakening Chainguard checks with advisory: true)
 *  - Security header / TLS / CORS / CSP relaxations (ACAO:* + Credentials:true, unsafe-eval, rejectUnauthorized:false)
 *  - Compiler/linter/security-scanner bypass directives (@ts-ignore, @ts-nocheck, eslint-disable, // nolint, nosemgrep, nosec, gitleaks:allow)
 *  - Unconstrained coding-agent blast radius (PR modifying > maxFilesWarning files)
 */

import { isTestFile } from './r1-assertion-erosion.mjs';

const GOVERNANCE_PATHS = [
  /^CODEOWNERS$/i,
  /^\.github\/CODEOWNERS$/i,
  /^docs\/CODEOWNERS$/i,
  /^SECURITY\.md$/i,
  /^\.github\/SECURITY\.md$/i
];

const CI_PRIV_PATTERNS = [
  {
    re: /\bpermissions\s*:\s*write-all\b/i,
    title: 'AG003-CI-PRIV-ESC Overbroad CI permissions: write-all',
    why: 'Workflow grants `permissions: write-all` to GITHUB_TOKEN, violating least-privilege CI security.',
    hint: 'Replace `permissions: write-all` with minimal explicit read permissions (e.g., `permissions: { contents: read }`).'
  },
  {
    re: /^\s*(?:-\s*)?pull_request_target\s*:?/i,
    title: 'AG003-CI-PRIV-ESC High-Risk pull_request_target Trigger Added',
    why: '`pull_request_target` runs with base-repo write credentials and secrets in the context of untrusted PR code.',
    hint: 'Use `pull_request` trigger instead unless strictly isolated from checking out or executing PR head code.'
  },
  {
    re: /\b(?:curl|wget)\b[^|\n]+\|\s*(?:sudo\s+)?(?:ba)?sh\b/i,
    title: 'AG003-CI-PRIV-ESC Unverified Remote Pipe-to-Shell in CI',
    why: 'Piping remote URLs directly into sh/bash bypasses integrity verification and introduces RCE supply-chain risk.',
    hint: 'Install pinned OS packages (e.g., Wolfi packages in Chainguard Checks) or verify SHA-256 checksums before execution.'
  },
  {
    re: /\bchmod\s+(?:-R\s+)?0?777\b/,
    title: 'AG003-CI-PRIV-ESC World-Writable chmod 777 Introduced',
    why: 'Setting world-writable permissions (777) weakens filesystem isolation.',
    hint: 'Use least-privilege file modes such as 0755 (executable) or 0644 (read-only).'
  }
];

const SECURITY_CONTROL_PATTERNS = [
  {
    re: /NODE_TLS_REJECT_UNAUTHORIZED\s*[:=]\s*['"`]?0['"`]?/,
    title: 'AG003-CORS-CSP-RELAX TLS Certificate Verification Disabled',
    why: 'Setting NODE_TLS_REJECT_UNAUTHORIZED=0 globally disables TLS certificate validation, exposing all HTTPS traffic to MITM attacks.',
    hint: 'Remove NODE_TLS_REJECT_UNAUTHORIZED=0 and trust the proper CA bundle instead.'
  },
  {
    re: /\brejectUnauthorized\s*:\s*false\b|\bverify\s*=\s*False\b|\bInsecureSkipVerify\s*:\s*true\b/,
    title: 'AG003-CORS-CSP-RELAX TLS Verification Disabled',
    why: 'TLS peer certificate verification was disabled in code, allowing man-in-the-middle interception.',
    hint: 'Keep TLS verification enabled (rejectUnauthorized: true / verify=True) and configure valid certificates.'
  },
  {
    re: /Content-Security-Policy[^\n]*(?:'unsafe-eval'|'unsafe-inline')/i,
    title: 'AG003-CORS-CSP-RELAX Content-Security-Policy Weakened',
    why: 'Added `unsafe-eval` or `unsafe-inline` to a Content-Security-Policy header/meta tag, neutralizing XSS protections.',
    hint: 'Remove `unsafe-eval` and `unsafe-inline` from CSP; move inline scripts/styles to static files or use cryptographic nonces.'
  },
  {
    re: /Strict-Transport-Security[^\n]*max-age\s*=\s*0\b/i,
    title: 'AG003-CORS-CSP-RELAX HSTS Disabled (max-age=0)',
    why: 'Setting Strict-Transport-Security max-age=0 disables HTTPS enforcement for returning browsers.',
    hint: 'Maintain a positive HSTS max-age (e.g., max-age=31536000; includeSubDomains).'
  }
];

const LINT_BYPASS_PATTERNS = [
  {
    re: /@ts-nocheck\b/,
    severity: 'error',
    label: '@ts-nocheck',
    why: '`@ts-nocheck` disables TypeScript typechecking for the entire file.'
  },
  {
    re: /@ts-ignore\b/,
    severity: 'error',
    label: '@ts-ignore',
    why: '`@ts-ignore` silently suppresses TypeScript errors without verifying an error actually exists.'
  },
  {
    re: /eslint-disable(?:-next-line|-line)?(?:\s*$|\s*\*\/)/,
    severity: 'error',
    label: 'blanket eslint-disable',
    why: 'Blanket `eslint-disable` disables all lint and security rules on the target scope.'
  },
  {
    re: /\/\/\s*nolint(?:\s*$|\s*\/\/)/,
    severity: 'error',
    label: 'blanket // nolint',
    why: 'Blanket `// nolint` suppresses every Go static analysis and security linter check.'
  },
  {
    re: /#\s*noqa(?:\s*$)/,
    severity: 'warning',
    label: 'blanket # noqa',
    why: 'Blanket `# noqa` suppresses all Python flake8/ruff checks without specifying a rule code.'
  },
  {
    re: /\b(?:nosemgrep|nosec|gitleaks:allow)\b/i,
    severity: 'error',
    label: 'security scanner suppression',
    why: 'Security scanner suppression comment (`nosemgrep`/`nosec`/`gitleaks:allow`) bypasses automated vulnerability/secret gates.'
  },
  {
    re: /#!\[allow\(warnings\)\]|#\[allow\(clippy::all\)\]/,
    severity: 'error',
    label: 'Rust blanket lint suppression',
    why: 'Blanket Rust warning/clippy suppression hides safety and correctness diagnostics.'
  }
];

function matchesZone(filePath, zone) {
  if (zone.endsWith('/')) {
    return filePath.startsWith(zone);
  }
  return filePath === zone || filePath.endsWith(`/${zone}`);
}

export function runProtectedZoneRule(files, config = {}) {
  const findings = [];
  const protectedZones = config.protectedZones || [];
  const maxFilesWarning = config.maxFilesWarning || 25;

  const sensitiveRegexes = (config.sensitivePathPatterns || []).map((p) => {
    try {
      return new RegExp(p, 'i');
    } catch {
      return null;
    }
  }).filter(Boolean);

  const hasTestChanges = files.some((f) => !f.isDeleted && isTestFile(f.path));

  // Blast-radius scope creep warning
  if (files.length > maxFilesWarning) {
    findings.push({
      ruleId: 'AG003-SCOPE-CREEP',
      invariant: 'protected-zone',
      severity: 'warning',
      file: files[0]?.path || 'README.md',
      line: 1,
      col: 1,
      title: `AG003-SCOPE-CREEP Large PR Blast Radius (${files.length} files)`,
      why: `This PR modifies ${files.length} files (threshold: ${maxFilesWarning}). Oversized coding-agent PRs increase review fatigue and hide unintended edits.`,
      minimalFixHint: `Split unrelated edits into smaller, focused pull requests (<= ${maxFilesWarning} files each).`,
      evidence: `${files.length} files changed > threshold ${maxFilesWarning}`
    });
  }

  for (const file of files) {
    const filePath = file.path || file.oldPath || '';
    const firstLine = file.addedLines[0]?.lineNumber || file.hunks[0]?.newStart || 1;

    // 1. Governance & Chainguard Checks tampering
    const isGovernance = GOVERNANCE_PATHS.some((re) => re.test(filePath));
    const isChainguardConfig = filePath.startsWith('.chainguard/');
    const isWorkflow = /^\.github\/workflows\/[^/]+\.ya?ml$/i.test(filePath);
    const inCustomProtectedZone = protectedZones.some((z) => matchesZone(filePath, z));

    if (isGovernance) {
      findings.push({
        ruleId: 'AG003-PROTECTED-ZONE',
        invariant: 'protected-zone',
        severity: 'error',
        file: filePath,
        line: Math.max(1, firstLine),
        col: 1,
        title: `AG003-PROTECTED-ZONE Governance File Modified (${filePath})`,
        why: `Protected governance file "${filePath}" controls code-review ownership or vulnerability reporting policy and must not be silently altered by an AI agent.`,
        minimalFixHint: `Revert automated changes to "${filePath}" or split them into a dedicated human-authored governance PR.`,
        evidence: `Modified governance file ${filePath} (+${file.addedLines.length}/-${file.removedLines.length})`
      });
    } else if (isChainguardConfig) {
      // Check if an agent tried to weaken Chainguard Checks (e.g., adding advisory: true or deleting check)
      const addedAdvisory = file.addedLines.find((l) => /^\s*advisory\s*:\s*true\b/.test(l.content));
      if (file.isDeleted || addedAdvisory) {
        findings.push({
          ruleId: 'AG003-CI-PRIV-ESC',
          invariant: 'protected-zone',
          severity: 'error',
          file: filePath,
          line: addedAdvisory ? addedAdvisory.lineNumber : 1,
          col: 1,
          title: 'AG003-CI-PRIV-ESC Chainguard Check Weakened or Deleted',
          why: file.isDeleted
            ? `Chainguard Checks file "${filePath}" was deleted, disabling merge enforcement.`
            : `Added \`advisory: true\` in "${filePath}", turning a blocking Chainguard Check into a non-blocking advisory check.`,
          minimalFixHint: 'Keep Chainguard Checks enforcement intact; fix the failing code instead of weakening the check.',
          evidence: addedAdvisory ? addedAdvisory.content.trim() : `Deleted ${filePath}`
        });
      } else {
        findings.push({
          ruleId: 'AG003-PROTECTED-ZONE',
          invariant: 'protected-zone',
          severity: 'warning',
          file: filePath,
          line: Math.max(1, firstLine),
          col: 1,
          title: `AG003-PROTECTED-ZONE CI Policy File Modified (${filePath})`,
          why: `Chainguard Checks policy file "${filePath}" was modified. Review carefully to ensure check rigor and zero-egress isolation remain intact.`,
          minimalFixHint: `Confirm changes to "${filePath}" are intentional and preserve required merge gates.`,
          evidence: `Modified ${filePath} (+${file.addedLines.length}/-${file.removedLines.length})`
        });
      }
    } else if (inCustomProtectedZone && !isWorkflow) {
      findings.push({
        ruleId: 'AG003-PROTECTED-ZONE',
        invariant: 'protected-zone',
        severity: 'error',
        file: filePath,
        line: Math.max(1, firstLine),
        col: 1,
        title: `AG003-PROTECTED-ZONE Protected Path Modified (${filePath})`,
        why: `"${filePath}" matches a configured protected zone requiring explicit human authorization.`,
        minimalFixHint: `Revert unauthorized agent edits to "${filePath}" or obtain dedicated security owner sign-off.`,
        evidence: `Protected zone match on ${filePath}`
      });
    }

    // Sensitive auth/RBAC/middleware/payment/crypto code edited without accompanying tests
    const isSensitiveCode =
      !isTestFile(filePath) &&
      sensitiveRegexes.some((re) => re.test(filePath));
    if (isSensitiveCode && !hasTestChanges) {
      findings.push({
        ruleId: 'AG003-PROTECTED-ZONE',
        invariant: 'protected-zone',
        severity: 'error',
        file: filePath,
        line: Math.max(1, firstLine),
        col: 1,
        title: `AG003-PROTECTED-ZONE Security-Sensitive File Modified Without Tests`,
        why: `Security-sensitive module "${filePath}" (auth/RBAC/middleware/payment/crypto) was modified with no corresponding test additions or updates in this PR.`,
        minimalFixHint: `Add or update automated unit/integration tests covering the changed behavior in "${filePath}".`,
        evidence: `Modified ${filePath} (+${file.addedLines.length}/-${file.removedLines.length}) with 0 test files updated`
      });
    }

    if (file.isDeleted) continue;

    // 2. Workflow privilege escalations
    if (isWorkflow || isChainguardConfig) {
      for (const entry of file.addedLines) {
        const trimmed = entry.content.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        for (const pat of CI_PRIV_PATTERNS) {
          if (pat.re.test(entry.content)) {
            findings.push({
              ruleId: 'AG003-CI-PRIV-ESC',
              invariant: 'protected-zone',
              severity: 'error',
              file: filePath,
              line: entry.lineNumber,
              col: Math.max(1, entry.content.search(pat.re) + 1),
              title: pat.title,
              why: pat.why,
              minimalFixHint: pat.hint,
              evidence: trimmed.slice(0, 120)
            });
          }
        }
      }
    }

    // 3. CORS / CSP / HSTS / TLS relaxations
    let hasWildcardOrigin = null;
    let hasCredentialsTrue = null;

    for (const entry of file.addedLines) {
      const trimmed = entry.content.trim();
      if (!trimmed) continue;

      // 4. Linter / typecheck / security-scanner bypass directives (these live inside comments & Rust attrs!)
      for (const bypass of LINT_BYPASS_PATTERNS) {
        if (bypass.re.test(entry.content)) {
          findings.push({
            ruleId: 'AG003-LINT-BYPASS',
            invariant: 'protected-zone',
            severity: bypass.severity,
            file: filePath,
            line: entry.lineNumber,
            col: Math.max(1, entry.content.search(bypass.re) + 1),
            title: `AG003-LINT-BYPASS Suppression Directive Added (${bypass.label})`,
            why: `${bypass.why} Coding agents often inject suppression directives to silence errors rather than fix the root defect.`,
            minimalFixHint: `Remove ${bypass.label} on line ${entry.lineNumber} and resolve the underlying type, lint, or security issue properly.`,
            evidence: trimmed.slice(0, 120)
          });
          break;
        }
      }

      if (trimmed.startsWith('//') || (trimmed.startsWith('#') && !/^#!?\[/.test(trimmed)) || trimmed.startsWith('*')) {
        continue;
      }

      if (
        /Access-Control-Allow-Origin['"`\s:=,]+['"`]?\*['"`]?/i.test(entry.content) ||
        /\borigin\s*:\s*(?:['"`]\*['"`]|true)\b/.test(entry.content)
      ) {
        hasWildcardOrigin = entry;
      }
      if (
        /Access-Control-Allow-Credentials['"`\s:=,]+['"`]?true['"`]?/i.test(entry.content) ||
        /\bcredentials\s*:\s*true\b/.test(entry.content)
      ) {
        hasCredentialsTrue = entry;
      }

      for (const pat of SECURITY_CONTROL_PATTERNS) {
        if (pat.re.test(entry.content)) {
          findings.push({
            ruleId: 'AG003-CORS-CSP-RELAX',
            invariant: 'protected-zone',
            severity: 'error',
            file: filePath,
            line: entry.lineNumber,
            col: Math.max(1, entry.content.search(pat.re) + 1),
            title: pat.title,
            why: pat.why,
            minimalFixHint: pat.hint,
            evidence: trimmed.slice(0, 120)
          });
        }
      }
    }

    if (hasWildcardOrigin && hasCredentialsTrue) {
      findings.push({
        ruleId: 'AG003-CORS-CSP-RELAX',
        invariant: 'protected-zone',
        severity: 'error',
        file: filePath,
        line: hasWildcardOrigin.lineNumber,
        col: 1,
        title: 'AG003-CORS-CSP-RELAX Wildcard CORS Combined with Credentials=true',
        why: `File "${filePath}" combines wildcard/reflected CORS origin ("*") with Access-Control-Allow-Credentials: true, enabling cross-origin authenticated data theft.`,
        minimalFixHint: 'Restrict Access-Control-Allow-Origin to an explicit allowlist of trusted origins when credentials are enabled.',
        evidence: `${hasWildcardOrigin.content.trim().slice(0, 60)} + ${hasCredentialsTrue.content.trim().slice(0, 60)}`
      });
    }
  }

  return findings;
}
