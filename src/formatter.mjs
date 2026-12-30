/**
 * Chainguard Checks & GitHub Actions Output Formatter (browser-safe + Node.js).
 *
 * Strictly enforces:
 *  - <= 50 inline ::error / ::warning annotations (per Chainguard Checks spec)
 *  - Overflow findings printed to plain log BEFORE annotations & summary
 *  - Rich ::sandbox-summary:: ... ::end-sandbox-summary:: Markdown at end of log
 */

const HARD_ANNOTATION_LIMIT = 50;

function escapeAnnotationProp(val) {
  return String(val ?? '')
    .replace(/%/g, '%25')
    .replace(/\r/g, '%0D')
    .replace(/\n/g, '%0A')
    .replace(/:/g, '%3A')
    .replace(/,/g, '%2C');
}

function escapeAnnotationData(val) {
  return String(val ?? '')
    .replace(/%/g, '%25')
    .replace(/\r/g, '%0D')
    .replace(/\n/g, '%0A');
}

function escapeMdCell(val) {
  return String(val ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

export function formatAnnotationLine(finding) {
  const level = finding.severity === 'warning' ? 'warning' : 'error';
  const props = [
    `file=${escapeAnnotationProp(finding.file)}`,
    `line=${Math.max(1, Number(finding.line) || 1)}`
  ];
  if (finding.col && Number(finding.col) > 1) {
    props.push(`col=${Number(finding.col)}`);
  }
  props.push(`title=${escapeAnnotationProp(finding.title || finding.ruleId)}`);
  const msg = `${finding.why} Fix: ${finding.minimalFixHint}`;
  return `::${level} ${props.join(',')}::${escapeAnnotationData(msg)}`;
}

export function formatMarkdownSummary(contract) {
  const { status, summary, findings, remediationPlan } = contract;

  if (status === 'skipped') {
    return [
      '### agent-diff-guard: Skipped (0 changed files to inspect)',
      '',
      'No diff hunks were found between the base revision and HEAD. Exiting cleanly (`0`).'
    ].join('\n');
  }

  const lines = [];
  const badge = status === 'pass' ? 'PASS' : 'FAIL';
  lines.push(
    `### agent-diff-guard: ${badge} (${summary.errors} error(s), ${summary.warnings} warning(s) across ${summary.filesAnalyzed} file(s))`
  );
  lines.push('');

  if (findings.length === 0) {
    lines.push('All 5 AI-agent PR diff invariants passed with **0 findings**.');
    return lines.join('\n');
  }

  lines.push('| Invariant | Findings |');
  lines.push('|---|---:|');
  lines.push(`| 1. Assertion-Count & Test-Weakening Erosion | ${summary.byInvariant['assertion-erosion'] || 0} |`);
  lines.push(`| 2. Lockfile & Supply-Chain / Slopsquatting | ${summary.byInvariant['supply-chain'] || 0} |`);
  lines.push(`| 3. Protected-Zone & Security-Control Regression | ${summary.byInvariant['protected-zone'] || 0} |`);
  lines.push(`| 4. Hidden Unicode / Prompt-Injection Smuggling | ${summary.byInvariant['unicode-smuggling'] || 0} |`);
  lines.push('');

  if (summary.annotationsTruncated > 0) {
    lines.push(
      `> Showing first **${summary.annotationsEmitted}** of **${summary.totalFindings}** findings as inline annotations (**${summary.annotationsTruncated}** overflow finding(s) logged above and captured in the remediation contract).`
    );
    lines.push('');
  }

  const preview = findings.slice(0, 20);
  lines.push('| Severity | Rule | Location | Minimal Fix Hint |');
  lines.push('|---|---|---|---|');
  for (const f of preview) {
    lines.push(
      `| ${f.severity.toUpperCase()} | \`${escapeMdCell(f.ruleId)}\` | \`${escapeMdCell(f.file)}:${f.line}\` | ${escapeMdCell(f.minimalFixHint)} |`
    );
  }
  if (findings.length > preview.length) {
    lines.push(`| ... | +${findings.length - preview.length} more | See full log | Inspect JSON remediation contract |`);
  }
  lines.push('');
  lines.push('<details>');
  lines.push('<summary>Deterministic Agent Auto-Remediation Prompt (1-Loop Self-Heal)</summary>');
  lines.push('');
  lines.push('```text');
  lines.push(remediationPlan.agentSelfHealPrompt);
  lines.push('```');
  lines.push('</details>');

  return lines.join('\n');
}

export function formatChainguardOutput(contract) {
  const cap = Math.max(1, Math.min(HARD_ANNOTATION_LIMIT, Number(contract.summary?.annotationCap) || HARD_ANNOTATION_LIMIT));
  const findings = contract.findings || [];
  const emitted = findings.slice(0, cap);
  const overflowCount = Math.max(0, findings.length - emitted.length);

  const chunks = [];

  // Per Chainguard Checks CLAUDE.md: when > 50 findings, print full list BEFORE annotations & summary
  if (overflowCount > 0) {
    chunks.push(`All findings (${findings.length} total; capping inline annotations at ${cap}, ${overflowCount} overflow):`);
    for (let i = 0; i < findings.length; i += 1) {
      const f = findings[i];
      chunks.push(
        `  [${i + 1}] ${f.severity.toUpperCase()} ${f.ruleId} ${f.file}:${f.line} — ${f.title} (${f.evidenceHash.slice(0, 19)})`
      );
    }
    chunks.push('');
  }

  for (const f of emitted) {
    chunks.push(formatAnnotationLine(f));
  }

  const summaryMd = formatMarkdownSummary(contract);
  chunks.push('::sandbox-summary::');
  chunks.push(summaryMd);
  chunks.push('::end-sandbox-summary::');

  return {
    stdout: chunks.join('\n') + '\n',
    annotations: emitted.map(formatAnnotationLine),
    annotationsEmitted: emitted.length,
    annotationsTruncated: overflowCount,
    summaryMarkdown: summaryMd
  };
}

export function formatRemediationJson(contract) {
  return JSON.stringify(contract, null, 2);
}
