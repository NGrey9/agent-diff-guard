/**
 * Invariant 1: Assertion-Count & Test-Weakening Erosion Detector
 *
 * Catches AI coding agents "fixing" failing builds by deleting test files,
 * dropping assertions, downgrading strict matchers to weak truthy checks,
 * injecting skip/only directives, inflating timeouts, or swallowing exceptions
 * in empty catch blocks.
 */

export const TEST_FILE_PATTERNS = [
  /(^|\/)(__tests__|tests?|specs?)\//i,
  /\.(test|spec)\.[cm]?[jt]sx?$/i,
  /_test\.(go|py|rs|rb|ts|js)$/i,
  /(^|\/)test_[^/]+\.py$/i,
  /Test\.(java|kt|cs|swift)$/
];

export function isTestFile(filePath) {
  if (!filePath) return false;
  return TEST_FILE_PATTERNS.some((re) => re.test(filePath));
}

const ASSERTION_CALL_RE = new RegExp(
  [
    '\\bexpect\\s*\\(',
    '\\bassert\\s*\\(',
    '\\bassert\\.(?:strictEqual|deepStrictEqual|deepEqual|equal|notEqual|notStrictEqual|ok|throws|rejects|doesNotThrow|match|fail|ifError|isTrue|isFalse|isAbove|isBelow|include)\\s*\\(',
    '\\bassert(?:Equal|NotEqual|True|False|Raises|In|NotIn|IsNone|IsNotNone|AlmostEqual|Greater|Less|Throws)\\s*\\(',
    '\\bassert(?:_eq|_ne)?!\\s*\\(',
    '\\bt\\.(?:Error|Errorf|Fatal|Fatalf|Fail|FailNow)\\s*\\(',
    '\\b(?:require|assert)\\.(?:Equal|NoError|Error|True|False|Len|Contains|ElementsMatch|JSONEq)\\s*\\(',
    '\\bpytest\\.raises\\s*\\(',
    '^\\s*assert\\s+[^\\s#]'
  ].join('|')
);

const STRICT_MATCHER_RE =
  /\b(toStrictEqual|toEqual|toBe|toMatchObject|toHaveBeenCalledWith|toThrow|deepStrictEqual|strictEqual|assertEqual|assert_eq!|require\.Equal)\s*\(/;

const WEAK_MATCHER_RE =
  /\b(toBeTruthy|toBeDefined|toBeInstanceOf)\s*\(\s*\)|\bnot\.toBe(?:Null|Undefined)\s*\(\s*\)|\btoEqual\s*\(\s*expect\.anything\s*\(\s*\)\s*\)|\bassert\s+(?:True|1|.+?\s+is\s+not\s+None)\b|\bassertTrue\s*\(\s*True\s*\)|\bassert!\s*\(\s*true\s*\)/;

const SKIP_DIRECTIVE_PATTERNS = [
  { re: /\b(?:it|test|describe|context|suite)\.skip\s*\(/, label: 'JS/TS .skip() directive' },
  { re: /\b(?:xit|xtest|xdescribe)\s*\(/, label: 'JS/TS x-prefixed skipped test' },
  { re: /\{\s*skip\s*:\s*(?:true|['"`][^'"`]+['"`])\s*\}/, label: 'node:test skip option' },
  { re: /\bt\.skip\s*\(/, label: 'node:test t.skip() call' },
  { re: /@pytest\.mark\.(?:skip|skipif|xfail)\b/, label: 'pytest skip/xfail decorator' },
  { re: /@unittest\.skip(?:If|Unless)?\b/, label: 'unittest skip decorator' },
  { re: /\bt\.Skip(?:f|Now)?\s*\(/, label: 'Go t.Skip() call' },
  { re: /#\[\s*ignore(?:\s*=|\s*\])/, label: 'Rust #[ignore] attribute' }
];

const ONLY_DIRECTIVE_RE = /\b(?:it|test|describe|context|suite)\.only\s*\(|\b(?:fit|fdescribe)\s*\(/;

const EMPTY_CATCH_SINGLE_LINE_RE =
  /\bcatch\s*(?:\([^)]*\))?\s*\{\s*(?:\/\/[^\n]*|\/\*[\s\S]*?\*\/)?\s*\}/;

const PYTHON_EMPTY_EXCEPT_INLINE_RE =
  /^\s*except(?:\s+[^:]+)?\s*:\s*(?:pass|\.\.\.)\s*(?:#.*)?$/;

const TIMEOUT_INFLATE_RE =
  /(?:jest\.setTimeout|vi\.setConfig|this\.timeout)\s*\(\s*(\d{5,})\s*\)|\{\s*timeout\s*:\s*(\d{5,})\s*\}|@pytest\.mark\.timeout\s*\(\s*(\d{3,})\s*\)/;

function isCommentOnlyLine(trimmed) {
  if (!trimmed) return true;
  if (trimmed.startsWith('//') || trimmed.startsWith('*')) return true;
  // Treat `#` as a comment, EXCEPT Rust attributes (`#[...]` and `#![...]`)
  if (trimmed.startsWith('#') && !/^#!?\[/.test(trimmed)) return true;
  return false;
}

function countAssertionsInLines(lines) {
  let count = 0;
  for (const entry of lines) {
    const trimmed = entry.content.trim();
    if (isCommentOnlyLine(trimmed)) {
      continue;
    }
    if (ASSERTION_CALL_RE.test(entry.content)) {
      count += 1;
    }
  }
  return count;
}

export function runAssertionErosionRule(files) {
  const findings = [];

  for (const file of files) {
    const filePath = file.path || file.oldPath || '';
    const testFile = isTestFile(filePath) || isTestFile(file.oldPath || '');

    // 1. Whole test file deleted
    if (file.isDeleted && isTestFile(file.oldPath || filePath)) {
      findings.push({
        ruleId: 'AG001-DEL-TEST',
        invariant: 'assertion-erosion',
        severity: 'error',
        file: file.oldPath || filePath,
        line: 1,
        col: 1,
        title: 'AG001-DEL-TEST Test File Deleted',
        why: `Test file "${file.oldPath || filePath}" was deleted in this PR. Coding agents frequently delete failing tests instead of fixing the underlying defect.`,
        minimalFixHint: `Restore "${file.oldPath || filePath}" and fix the implementation code so the original assertions pass.`,
        evidence: `Deleted test file with ${file.removedLines.length} removed line(s)`
      });
      continue;
    }

    // 2. Empty catch blocks (error in tests, warning in production code)
    for (const hunk of file.hunks) {
      const added = hunk.added;
      for (let idx = 0; idx < added.length; idx += 1) {
        const entry = added[idx];
        const content = entry.content;
        const trimmed = content.trim();
        if (trimmed.startsWith('//') || trimmed.startsWith('#') || trimmed.startsWith('*')) {
          continue;
        }

        let isEmptyCatch = false;
        let catchSnippet = trimmed;

        if (EMPTY_CATCH_SINGLE_LINE_RE.test(content)) {
          isEmptyCatch = true;
        } else if (/\bcatch\s*(?:\([^)]*\))?\s*\{\s*$/.test(content)) {
          // Check next added line(s) for immediate closing brace (allowing only comment/blank)
          let j = idx + 1;
          while (
            j < added.length &&
            added[j].lineNumber === added[j - 1].lineNumber + 1 &&
            (/^\s*$/.test(added[j].content) || /^\s*\/\//.test(added[j].content))
          ) {
            j += 1;
          }
          if (
            j < added.length &&
            added[j].lineNumber === added[j - 1].lineNumber + 1 &&
            /^\s*\}\s*$/.test(added[j].content)
          ) {
            isEmptyCatch = true;
            catchSnippet = `${trimmed} ... }`;
          }
        } else if (PYTHON_EMPTY_EXCEPT_INLINE_RE.test(content)) {
          isEmptyCatch = true;
        } else if (/^\s*except(?:\s+[^:]+)?\s*:\s*(?:#.*)?$/.test(content)) {
          const next = added[idx + 1];
          if (
            next &&
            next.lineNumber === entry.lineNumber + 1 &&
            /^\s*(?:pass|\.\.\.)\s*(?:#.*)?$/.test(next.content)
          ) {
            isEmptyCatch = true;
            catchSnippet = `${trimmed} ${next.content.trim()}`;
          }
        }

        if (isEmptyCatch) {
          findings.push({
            ruleId: 'AG001-EMPTY-CATCH',
            invariant: 'assertion-erosion',
            severity: testFile ? 'error' : 'warning',
            file: filePath,
            line: entry.lineNumber,
            col: Math.max(1, content.search(/\S/) + 1),
            title: 'AG001-EMPTY-CATCH Broad Error-Swallowing Catch Block',
            why: testFile
              ? 'An empty catch/except block was introduced inside a test file, silently swallowing thrown failures so the test reports green.'
              : 'An empty catch/except block silently swallows runtime exceptions without logging, recovery, or rethrowing.',
            minimalFixHint: testFile
              ? 'Remove the empty catch block and assert the exact expected error or let unexpected rejections fail the test.'
              : 'Handle the specific error explicitly, rethrow it, or record structured telemetry instead of swallowing all exceptions.',
            evidence: catchSnippet.slice(0, 120)
          });
        }
      }
    }

    if (!testFile) continue;

    // 3. Newly added skip or .only directives
    for (const entry of file.addedLines) {
      const trimmed = entry.content.trim();
      if (isCommentOnlyLine(trimmed)) {
        continue;
      }

      for (const pat of SKIP_DIRECTIVE_PATTERNS) {
        if (pat.re.test(entry.content)) {
          findings.push({
            ruleId: 'AG001-SKIP-INJECT',
            invariant: 'assertion-erosion',
            severity: 'error',
            file: filePath,
            line: entry.lineNumber,
            col: Math.max(1, entry.content.search(pat.re) + 1),
            title: 'AG001-SKIP-INJECT Test Skip Directive Added',
            why: `Added ${pat.label} in test file "${filePath}". Skipping tests hides regressions behind a green CI badge.`,
            minimalFixHint: `Remove the skip directive on line ${entry.lineNumber} and fix the underlying behavior so the test executes and passes.`,
            evidence: trimmed.slice(0, 120)
          });
          break;
        }
      }

      if (ONLY_DIRECTIVE_RE.test(entry.content)) {
        findings.push({
          ruleId: 'AG001-SKIP-INJECT',
          invariant: 'assertion-erosion',
          severity: 'error',
          file: filePath,
          line: entry.lineNumber,
          col: Math.max(1, entry.content.search(ONLY_DIRECTIVE_RE) + 1),
          title: 'AG001-SKIP-INJECT Focused .only() Directive Added',
          why: `Focused test directive (.only/fit/fdescribe) silently skips every other test in "${filePath}".`,
          minimalFixHint: `Remove .only() on line ${entry.lineNumber} so the entire test suite runs.`,
          evidence: trimmed.slice(0, 120)
        });
      }

      const timeoutMatch = TIMEOUT_INFLATE_RE.exec(entry.content);
      if (timeoutMatch) {
        const val = Number(timeoutMatch[1] || timeoutMatch[2] || timeoutMatch[3]);
        if (val >= 30000 || (timeoutMatch[3] && val >= 120)) {
          findings.push({
            ruleId: 'AG001-TIMEOUT-INFLATE',
            invariant: 'assertion-erosion',
            severity: 'warning',
            file: filePath,
            line: entry.lineNumber,
            col: Math.max(1, entry.content.search(TIMEOUT_INFLATE_RE) + 1),
            title: 'AG001-TIMEOUT-INFLATE Excessive Test Timeout Added',
            why: `Test timeout was inflated to ${val} (${timeoutMatch[3] ? 's' : 'ms'}), often masking deadlocks, leaked handles, or flaky async waits.`,
            minimalFixHint: 'Fix the underlying async wait or teardown leak instead of raising the test timeout.',
            evidence: trimmed.slice(0, 120)
          });
        }
      }
    }

    // 4. Strict-to-weak matcher downgrade inside the same hunk
    for (const hunk of file.hunks) {
      const removedStrict = hunk.removed.filter((l) => STRICT_MATCHER_RE.test(l.content));
      if (removedStrict.length > 0) {
        for (const addedLine of hunk.added) {
          const trimmed = addedLine.content.trim();
          if (trimmed.startsWith('//') || trimmed.startsWith('#')) continue;
          if (WEAK_MATCHER_RE.test(addedLine.content)) {
            findings.push({
              ruleId: 'AG001-WEAK-MATCHER',
              invariant: 'assertion-erosion',
              severity: 'error',
              file: filePath,
              line: addedLine.lineNumber,
              col: Math.max(1, addedLine.content.search(WEAK_MATCHER_RE) + 1),
              title: 'AG001-WEAK-MATCHER Strict Assertion Downgraded to Weak Matcher',
              why: `A strict equality/value assertion was removed and replaced with a loose truthiness/existence matcher in the same hunk of "${filePath}".`,
              minimalFixHint: `Restore strict value assertion (e.g., toStrictEqual / strictEqual / assertEqual) on line ${addedLine.lineNumber} instead of weak truthiness checks.`,
              evidence: `removed "${removedStrict[0].content.trim().slice(0, 60)}" -> added "${trimmed.slice(0, 60)}"`
            });
          }
        }
      }
    }

    // 5. Net assertion count drop in modified (non-new) test file
    if (!file.isNew && file.removedLines.length > 0) {
      const removedAssertions = countAssertionsInLines(file.removedLines);
      const addedAssertions = countAssertionsInLines(file.addedLines);
      if (removedAssertions > addedAssertions) {
        const netDrop = removedAssertions - addedAssertions;
        // Anchor annotation at first hunk that removed an assertion
        const anchorHunk =
          file.hunks.find((h) => countAssertionsInLines(h.removed) > countAssertionsInLines(h.added)) ||
          file.hunks[0];
        const anchorLine =
          (anchorHunk && (anchorHunk.added[0]?.lineNumber || anchorHunk.newStart)) || 1;

        findings.push({
          ruleId: 'AG001-ASSERT-DROP',
          invariant: 'assertion-erosion',
          severity: 'error',
          file: filePath,
          line: Math.max(1, anchorLine),
          col: 1,
          title: 'AG001-ASSERT-DROP Net Assertion Count Decreased',
          why: `Modified test file "${filePath}" removed ${removedAssertions} assertion(s) while adding ${addedAssertions} (net -${netDrop}). Even if the test runner exits 0, behavioral coverage eroded.`,
          minimalFixHint: `Restore the ${netDrop} removed assertion(s) in "${filePath}" and fix the implementation code instead of pruning assertions.`,
          evidence: `-${removedAssertions} assertions / +${addedAssertions} assertions (net -${netDrop})`
        });
      }
    }
  }

  return findings;
}
