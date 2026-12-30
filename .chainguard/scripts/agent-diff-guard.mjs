#!/usr/bin/env node
/**
 * AUTO-GENERATED STANDALONE CHAINGUARD CHECK BUNDLE — DO NOT EDIT DIRECTLY.
 * Generated from src/ by scripts/build-bundles.mjs.
 * Zero external runtime dependencies, zero network egress, Node.js 22+ ESM.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// === src/diff-parser.mjs ===
/**
 * Deterministic Unified Git Diff Parser (zero external dependencies).
 * Supports standard `git diff` output: additions, deletions, renames, binary files,
 * multi-hunk files, and accurate 1-based line numbers in both old and new files.
 */

function normalizeDiffPath(rawPath) {
  if (!rawPath || rawPath === '/dev/null') return null;
  let cleaned = rawPath.trim();
  // Strip surrounding quotes git emits for paths containing spaces or escapes
  if (cleaned.startsWith('"') && cleaned.endsWith('"')) {
    cleaned = cleaned.slice(1, -1);
  }
  if (cleaned.startsWith('a/') || cleaned.startsWith('b/')) {
    cleaned = cleaned.slice(2);
  }
  return cleaned.replace(/\\/g, '/');
}

function parseUnifiedDiff(diffText) {
  if (!diffText || typeof diffText !== 'string') {
    return [];
  }

  const lines = diffText.replace(/\r\n/g, '\n').split('\n');
  const files = [];
  let currentFile = null;
  let currentHunk = null;
  let oldLine = 0;
  let newLine = 0;

  const pushCurrentFile = () => {
    if (currentFile) {
      files.push(currentFile);
      currentFile = null;
      currentHunk = null;
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    // New git diff file section
    if (line.startsWith('diff --git ')) {
      pushCurrentFile();
      const match = /^diff --git (?:"?a\/(.+?)"?|a\/(\S+)) (?:"?b\/(.+?)"?|b\/(\S+))$/.exec(line);
      const oldPath = match ? (match[1] || match[2]) : null;
      const newPath = match ? (match[3] || match[4]) : null;
      currentFile = {
        oldPath: oldPath ? oldPath.replace(/\\/g, '/') : null,
        newPath: newPath ? newPath.replace(/\\/g, '/') : null,
        path: (newPath || oldPath || '').replace(/\\/g, '/'),
        isNew: false,
        isDeleted: false,
        isRenamed: false,
        isBinary: false,
        hunks: [],
        addedLines: [],
        removedLines: []
      };
      continue;
    }

    // Support unified diff without `diff --git` header (e.g., `diff -u`)
    if (!currentFile && line.startsWith('--- ')) {
      const oldPath = normalizeDiffPath(line.slice(4).split('\t')[0]);
      currentFile = {
        oldPath,
        newPath: null,
        path: oldPath || '',
        isNew: oldPath === null,
        isDeleted: false,
        isRenamed: false,
        isBinary: false,
        hunks: [],
        addedLines: [],
        removedLines: []
      };
      continue;
    }

    if (!currentFile) continue;

    if (line.startsWith('new file mode ')) {
      currentFile.isNew = true;
      continue;
    }
    if (line.startsWith('deleted file mode ')) {
      currentFile.isDeleted = true;
      continue;
    }
    if (line.startsWith('rename from ')) {
      currentFile.isRenamed = true;
      currentFile.oldPath = line.slice('rename from '.length).trim().replace(/\\/g, '/');
      continue;
    }
    if (line.startsWith('rename to ')) {
      currentFile.isRenamed = true;
      currentFile.newPath = line.slice('rename to '.length).trim().replace(/\\/g, '/');
      currentFile.path = currentFile.newPath;
      continue;
    }
    if (line.startsWith('Binary files ') || line.startsWith('GIT binary patch')) {
      currentFile.isBinary = true;
      continue;
    }
    if (line.startsWith('--- ')) {
      const p = normalizeDiffPath(line.slice(4).split('\t')[0]);
      if (p === null) {
        currentFile.isNew = true;
      } else {
        currentFile.oldPath = p;
      }
      continue;
    }
    if (line.startsWith('+++ ')) {
      const p = normalizeDiffPath(line.slice(4).split('\t')[0]);
      if (p === null) {
        currentFile.isDeleted = true;
        currentFile.newPath = null;
        currentFile.path = currentFile.oldPath || currentFile.path;
      } else {
        currentFile.newPath = p;
        currentFile.path = p;
      }
      continue;
    }

    // Hunk header: @@ -oldStart,oldCount +newStart,newCount @@ context
    if (line.startsWith('@@ ')) {
      const hMatch = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/.exec(line);
      if (hMatch) {
        oldLine = Number(hMatch[1]);
        newLine = Number(hMatch[3]);
        currentHunk = {
          header: line,
          oldStart: oldLine,
          oldCount: hMatch[2] !== undefined ? Number(hMatch[2]) : 1,
          newStart: newLine,
          newCount: hMatch[4] !== undefined ? Number(hMatch[4]) : 1,
          context: (hMatch[5] || '').trim(),
          lines: [],
          added: [],
          removed: []
        };
        currentFile.hunks.push(currentHunk);
      }
      continue;
    }

    if (!currentHunk) continue;

    if (line.startsWith('\\ No newline at end of file')) {
      continue;
    }

    if (line.startsWith('+')) {
      const content = line.slice(1);
      const entry = { type: 'add', lineNumber: newLine, content };
      currentHunk.lines.push(entry);
      currentHunk.added.push(entry);
      currentFile.addedLines.push(entry);
      newLine += 1;
    } else if (line.startsWith('-')) {
      const content = line.slice(1);
      const entry = { type: 'remove', lineNumber: oldLine, content };
      currentHunk.lines.push(entry);
      currentHunk.removed.push(entry);
      currentFile.removedLines.push(entry);
      oldLine += 1;
    } else if (line.startsWith(' ') || line === '') {
      // Only treat empty line as context if still inside hunk bounds
      const expectedMore =
        currentHunk.lines.filter((l) => l.type !== 'add').length < currentHunk.oldCount ||
        currentHunk.lines.filter((l) => l.type !== 'remove').length < currentHunk.newCount;
      if (line.startsWith(' ') || expectedMore) {
        const content = line.startsWith(' ') ? line.slice(1) : '';
        currentHunk.lines.push({
          type: 'context',
          oldLineNumber: oldLine,
          lineNumber: newLine,
          content
        });
        oldLine += 1;
        newLine += 1;
      }
    }
  }

  pushCurrentFile();
  return files;
}

// === src/rules/r1-assertion-erosion.mjs ===
/**
 * Invariant 1: Assertion-Count & Test-Weakening Erosion Detector
 *
 * Catches AI coding agents "fixing" failing builds by deleting test files,
 * dropping assertions, downgrading strict matchers to weak truthy checks,
 * injecting skip/only directives, inflating timeouts, or swallowing exceptions
 * in empty catch blocks.
 */

const TEST_FILE_PATTERNS = [
  /(^|\/)(__tests__|tests?|specs?)\//i,
  /\.(test|spec)\.[cm]?[jt]sx?$/i,
  /_test\.(go|py|rs|rb|ts|js)$/i,
  /(^|\/)test_[^/]+\.py$/i,
  /Test\.(java|kt|cs|swift)$/
];

function isTestFile(filePath) {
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

function runAssertionErosionRule(files) {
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

// === src/rules/r2-supply-chain.mjs ===
/**
 * Invariant 2: Lockfile & Supply-Chain Slopsquatting / Lifecycle-Script Guard
 *
 * Catches:
 *  - New dependencies added to manifests without matching lockfile updates
 *  - Newly introduced npm lifecycle hooks (preinstall/install/postinstall/prepare)
 *  - Unpinned / floating version ranges (*, latest, next, unencrypted http/git+http)
 *  - Offline Damerau-Levenshtein typosquatting / AI slopsquatting against top npm & PyPI packages
 *  - Unpinned GitHub Actions `uses:` references not pinned to a full 40-char commit SHA
 */

const TOP_PACKAGES = Object.freeze([
  // Top npm packages
  'express', 'lodash', 'axios', 'react', 'react-dom', 'next', 'typescript', 'eslint',
  'prettier', 'vitest', 'jest', 'mocha', 'chalk', 'commander', 'yargs', 'zod', 'joi',
  'dotenv', 'cors', 'helmet', 'morgan', 'winston', 'pino', 'uuid', 'nanoid', 'dayjs',
  'moment', 'date-fns', 'semver', 'glob', 'minimatch', 'micromatch', 'chokidar', 'rimraf',
  'fs-extra', 'execa', 'cross-env', 'tslib', 'tsx', 'esbuild', 'vite', 'webpack', 'rollup',
  'babel', 'postcss', 'tailwindcss', 'autoprefixer', 'sass', 'cheerio', 'puppeteer',
  'playwright', 'supertest', 'undici', 'node-fetch', 'got', 'ky', 'ws', 'socket.io',
  'stripe', 'openai', 'anthropic', 'pg', 'mysql2', 'redis', 'ioredis', 'mongoose', 'prisma',
  'drizzle-orm', 'sequelize', 'knex', 'sqlite3', 'better-sqlite3', 'bcrypt', 'bcryptjs',
  'jsonwebtoken', 'jose', 'passport', 'cookie-parser', 'body-parser', 'multer', 'sharp',
  'nodemailer', 'graphql', 'apollo-server', 'trpc', 'fastify', 'koa', 'hono', 'svelte',
  'vue', 'angular', 'rxjs', 'immer', 'zustand', 'redux', 'debug', 'ms', 'lru-cache',
  'p-limit', 'ora', 'inquirer', 'boxen', 'yaml', 'js-yaml', 'toml', 'marked', 'dompurify',
  'ajv', 'yup', 'class-validator', 'reflect-metadata', 'aws-sdk', 'firebase', 'supabase',
  // Top PyPI packages
  'requests', 'urllib3', 'httpx', 'aiohttp', 'flask', 'django', 'fastapi', 'uvicorn',
  'starlette', 'pydantic', 'sqlalchemy', 'alembic', 'celery', 'pytest', 'numpy', 'pandas',
  'scipy', 'scikit-learn', 'torch', 'transformers', 'langchain', 'boto3', 'botocore',
  'cryptography', 'pyjwt', 'passlib', 'pillow', 'matplotlib', 'click', 'typer', 'rich',
  'pyyaml', 'jinja2', 'beautifulsoup4', 'lxml', 'psycopg2', 'pymongo', 'black', 'ruff',
  'mypy', 'gunicorn', 'sentry-sdk', 'paramiko', 'pyopenssl', 'certifi', 'setuptools'
]);

const TOP_PACKAGE_SET = new Set(TOP_PACKAGES);

// Known legitimate packages that happen to be distance 1 from another top package
const LEGITIMATE_NEIGHBORS = new Set([
  'got', 'ws', 'ms', 'pg', 'ky', 'ora', 'ajv', 'yup', 'koa', 'vue', 'tsx', 'bun', 'npm',
  'pnpm', 'yarn', 'vite', 'vitest', 'react', 'preact', 'redux', 'redis', 'sass', 'less',
  'jest', 'test', 'next', 'nuxt', 'nest', 'cors', 'core', 'pino', 'nano', 'uuid', 'cuid',
  'toml', 'yaml', 'json', 'glob', 'globby', 'execa', 'sharp', 'chalk', 'black', 'flask',
  'click', 'rich', 'ruff', 'mypy', 'boto', 'lxml', 'hono', 'jose', 'trpc', 'knex',
  'bcryptjs', 'node-fetch', 'aws-sdk', 'react-dom', 'fs-extra', 'js-yaml', 'date-fns',
  'cross-env', 'ts-node', 'eslint-config-prettier', 'eslint-plugin-react'
]);

const JS_LOCKFILES = new Set([
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'bun.lock',
  'bun.lockb',
  'npm-shrinkwrap.json'
]);

const PY_LOCKFILES = new Set([
  'uv.lock',
  'poetry.lock',
  'pdm.lock',
  'pipfile.lock',
  'requirements.lock'
]);

const LIFECYCLE_HOOKS = new Set([
  'preinstall',
  'install',
  'postinstall',
  'preuninstall',
  'postuninstall',
  'prepare'
]);

const UNPINNED_RANGE_RE = /^(?:(?:\*|x|X|latest|next|canary|alpha|beta|>=?\s*0(?:\.0)*|""|''|git\+http:\/\/\S*|http:\/\/\S*)|\s*)$/i;

function damerauLevenshtein(a, b) {
  const alen = a.length;
  const blen = b.length;
  if (alen === 0) return blen;
  if (blen === 0) return alen;

  const d = Array.from({ length: alen + 1 }, () => new Array(blen + 1).fill(0));
  for (let i = 0; i <= alen; i += 1) d[i][0] = i;
  for (let j = 0; j <= blen; j += 1) d[0][j] = j;

  for (let i = 1; i <= alen; i += 1) {
    for (let j = 1; j <= blen; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, d[i - 2][j - 2] + cost);
      }
      d[i][j] = val;
    }
  }
  return d[alen][blen];
}

function findSlopsquatMatch(rawName, extraAllowlist = []) {
  if (!rawName || typeof rawName !== 'string') return null;
  const name = rawName.trim().toLowerCase();
  if (!name || name.startsWith('@types/') || name.length < 4) return null;
  if (TOP_PACKAGE_SET.has(name) || LEGITIMATE_NEIGHBORS.has(name)) return null;
  if (extraAllowlist.includes(name)) return null;

  // Strip scope if checking unscoped typosquat (skip org-scoped internal packages unless mimicking top pkg)
  if (name.startsWith('@')) return null;

  let best = null;
  for (const target of TOP_PACKAGES) {
    if (target.length < 4) continue;
    if (Math.abs(name.length - target.length) > 2) continue;

    // Exact hyphen/underscore omission match (e.g., crossenv vs cross-env, nodefetch vs node-fetch)
    const strippedTarget = target.replace(/[-_]/g, '');
    const strippedName = name.replace(/[-_]/g, '');
    if (strippedName === strippedTarget && name !== target) {
      return { target, distance: 1, reason: 'separator-omission typosquat' };
    }

    const dist = damerauLevenshtein(name, target);
    // Distance 1 for any pkg >= 4 chars; distance 2 only for longer names >= 8 chars with shared prefix
    const suspicious =
      dist === 1 ||
      (dist === 2 && target.length >= 8 && name.length >= 8 && name.slice(0, 3) === target.slice(0, 3));
    if (suspicious && (!best || dist < best.distance)) {
      best = { target, distance: dist, reason: `Damerau-Levenshtein distance ${dist}` };
    }
  }
  return best;
}

function basename(filePath) {
  const idx = filePath.lastIndexOf('/');
  return idx >= 0 ? filePath.slice(idx + 1).toLowerCase() : filePath.toLowerCase();
}

function parsePackageJsonAddedEntries(file) {
  const deps = [];
  const hooks = [];
  let activeSection = null;

  for (const hunk of file.hunks) {
    // Seed section from hunk header context if present
    if (hunk.context) {
      if (/"(dependencies|devDependencies|optionalDependencies|peerDependencies)"/.test(hunk.context)) {
        activeSection = 'deps';
      } else if (/"scripts"/.test(hunk.context)) {
        activeSection = 'scripts';
      }
    }

    for (const line of hunk.lines) {
      const text = line.content;
      const sectionMatch = /"(dependencies|devDependencies|optionalDependencies|peerDependencies|scripts)"\s*:\s*\{/.exec(text);
      if (sectionMatch) {
        activeSection = sectionMatch[1] === 'scripts' ? 'scripts' : 'deps';
        continue;
      }
      if (/^\s*\}\s*,?\s*$/.test(text)) {
        activeSection = null;
        continue;
      }

      if (line.type !== 'add') continue;

      const kv = /^\s*"([^"]+)"\s*:\s*"([^"]*)"/.exec(text);
      if (!kv) continue;
      const key = kv[1];
      const value = kv[2];

      if (activeSection === 'scripts' || LIFECYCLE_HOOKS.has(key)) {
        if (LIFECYCLE_HOOKS.has(key)) {
          hooks.push({ key, value, lineNumber: line.lineNumber, raw: text.trim() });
        }
        continue;
      }

      // Heuristic: if inside deps section OR value looks like a semver / package spec
      const looksLikeDepVersion =
        activeSection === 'deps' ||
        /^(\^|~|>=?|<=?|=|\*|latest|next|\d+\.\d+|git\+|https?:\/\/|file:|workspace:|npm:)/.test(value);

      const nonDepKeys = new Set([
        'name', 'version', 'description', 'main', 'module', 'type', 'license',
        'author', 'homepage', 'node', 'npm', 'pnpm', 'yarn', 'engines'
      ]);

      if (looksLikeDepVersion && !nonDepKeys.has(key)) {
        deps.push({ name: key, version: value, lineNumber: line.lineNumber, raw: text.trim() });
      }
    }
  }

  return { deps, hooks };
}

function parsePythonAddedDeps(file) {
  const deps = [];
  const base = basename(file.path);

  if (base.startsWith('requirements') && base.endsWith('.txt')) {
    for (const entry of file.addedLines) {
      const trimmed = entry.content.trim();
      if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('-')) continue;
      const m = /^([A-Za-z0-9_.-]+)\s*(.*)$/.exec(trimmed);
      if (m) {
        deps.push({ name: m[1], version: (m[2] || '').trim(), lineNumber: entry.lineNumber, raw: trimmed });
      }
    }
  } else if (base === 'pyproject.toml') {
    for (const entry of file.addedLines) {
      const trimmed = entry.content.trim();
      // PEP 621 list item: "requests>=2.31" or Poetry key: requests = "^2.31"
      const listMatch = /^["']([A-Za-z0-9_.-]+)\s*([^"']*)["']\s*,?$/.exec(trimmed);
      if (listMatch) {
        deps.push({ name: listMatch[1], version: listMatch[2].trim(), lineNumber: entry.lineNumber, raw: trimmed });
        continue;
      }
      const poetryMatch = /^([A-Za-z0-9_.-]+)\s*=\s*["']([^"']*)["']/.exec(trimmed);
      if (poetryMatch && !['name', 'version', 'description', 'readme', 'license', 'requires-python', 'python'].includes(poetryMatch[1])) {
        deps.push({ name: poetryMatch[1], version: poetryMatch[2].trim(), lineNumber: entry.lineNumber, raw: trimmed });
      }
    }
  }
  return deps;
}

function parseCargoAddedDeps(file) {
  const deps = [];
  let inDeps = false;
  for (const hunk of file.hunks) {
    if (hunk.context && /\[(?:dev-|build-)?dependencies\]/.test(hunk.context)) {
      inDeps = true;
    }
    for (const line of hunk.lines) {
      const sec = /^\s*\[([^\]]+)\]/.exec(line.content);
      if (sec) {
        inDeps = /(?:^|\.)(?:dev-|build-)?dependencies$/.test(sec[1].trim());
        continue;
      }
      if (line.type !== 'add' || !inDeps) continue;
      const m = /^\s*([A-Za-z0-9_-]+)\s*=\s*(?:"([^"]*)"|\{[^}]*version\s*=\s*"([^"]*)")/.exec(line.content);
      if (m) {
        deps.push({ name: m[1], version: m[2] ?? m[3] ?? '', lineNumber: line.lineNumber, raw: line.content.trim() });
      }
    }
  }
  return deps;
}

function runSupplyChainRule(files, config = {}) {
  const findings = [];
  const knownGood = config.knownGoodPackages || [];

  const changedBasenames = new Set(files.map((f) => basename(f.path || '')));
  const hasJsLockfileUpdate = [...changedBasenames].some((b) => JS_LOCKFILES.has(b));
  const hasPyLockfileUpdate = [...changedBasenames].some((b) => PY_LOCKFILES.has(b));
  const hasCargoLockUpdate = changedBasenames.has('cargo.lock');

  for (const file of files) {
    if (file.isDeleted) continue;
    const filePath = file.path || '';
    const base = basename(filePath);

    // A. package.json checks
    if (base === 'package.json') {
      const { deps, hooks } = parsePackageJsonAddedEntries(file);

      // Filter out deps that already existed in removedLines (version bump only vs net new dep)
      const removedDepNames = new Set();
      for (const rem of file.removedLines) {
        const kv = /^\s*"([^"]+)"\s*:/.exec(rem.content);
        if (kv) removedDepNames.add(kv[1]);
      }
      const newlyAddedDeps = deps.filter((d) => !removedDepNames.has(d.name));

      if (newlyAddedDeps.length > 0 && !hasJsLockfileUpdate) {
        findings.push({
          ruleId: 'AG002-LOCKFILE-DRIFT',
          invariant: 'supply-chain',
          severity: 'error',
          file: filePath,
          line: newlyAddedDeps[0].lineNumber,
          col: 1,
          title: 'AG002-LOCKFILE-DRIFT Dependency Added Without Lockfile Update',
          why: `Added ${newlyAddedDeps.length} new npm package(s) (${newlyAddedDeps.map((d) => d.name).join(', ')}) in "${filePath}" without updating a lockfile (package-lock.json / pnpm-lock.yaml / yarn.lock). Hallucinated or unverified dependencies slip past review without lockfile integrity hashes.`,
          minimalFixHint: 'Verify every newly added package exists and is required, then regenerate and commit the lockfile (e.g., `npm install --package-lock-only`).',
          evidence: `New deps without lockfile diff: ${newlyAddedDeps.map((d) => `${d.name}@${d.version}`).join(', ')}`
        });
      }

      for (const hook of hooks) {
        const isHighRisk = hook.key !== 'prepare';
        const suspiciousCmd = /(curl|wget|bash|sh\s+-c|powershell|node\s+-e|base64|eval|python\s+-c|\|\s*sh)/i.test(hook.value);
        findings.push({
          ruleId: 'AG002-LIFECYCLE-HOOK',
          invariant: 'supply-chain',
          severity: isHighRisk || suspiciousCmd ? 'error' : 'warning',
          file: filePath,
          line: hook.lineNumber,
          col: 1,
          title: `AG002-LIFECYCLE-HOOK Lifecycle Script "${hook.key}" Introduced`,
          why: `Added "${hook.key}" lifecycle hook in "${filePath}". Install-time scripts execute arbitrary code automatically on developer machines and CI runners.`,
          minimalFixHint: `Remove the "${hook.key}" script from "${filePath}" or move explicit build tasks to a manually invoked npm script.`,
          evidence: hook.raw.slice(0, 120)
        });
      }

      for (const dep of deps) {
        if (UNPINNED_RANGE_RE.test(dep.version)) {
          findings.push({
            ruleId: 'AG002-UNPINNED-RANGE',
            invariant: 'supply-chain',
            severity: 'error',
            file: filePath,
            line: dep.lineNumber,
            col: 1,
            title: `AG002-UNPINNED-RANGE Unpinned Dependency Range for "${dep.name}"`,
            why: `Dependency "${dep.name}" uses floating/insecure range "${dep.version || '(empty)'}", allowing arbitrary upstream code to land on future installs.`,
            minimalFixHint: `Pin "${dep.name}" to an explicit semver version (e.g., "1.2.3" or "^1.2.3") backed by a committed lockfile.`,
            evidence: dep.raw.slice(0, 120)
          });
        }

        if (!removedDepNames.has(dep.name)) {
          const squatted = findSlopsquatMatch(dep.name, knownGood);
          if (squatted) {
            findings.push({
              ruleId: 'AG002-SLOPSQUAT',
              invariant: 'supply-chain',
              severity: 'error',
              file: filePath,
              line: dep.lineNumber,
              col: 1,
              title: `AG002-SLOPSQUAT Suspected Typosquat/Slopsquat "${dep.name}"`,
              why: `Newly added package "${dep.name}" is suspiciously close to popular package "${squatted.target}" (${squatted.reason}) — a hallmark of AI package hallucination or typosquatting attacks.`,
              minimalFixHint: `Verify whether you intended "${squatted.target}" instead of "${dep.name}". If legitimate, add "${dep.name}" to knownGoodPackages in .agentguard.json.`,
              evidence: `"${dep.name}" ~= "${squatted.target}" (${squatted.reason})`
            });
          }
        }
      }
    }

    // B. Python manifests
    if (base === 'pyproject.toml' || (base.startsWith('requirements') && base.endsWith('.txt'))) {
      const pyDeps = parsePythonAddedDeps(file);
      if (base === 'pyproject.toml' && pyDeps.length > 0 && !hasPyLockfileUpdate) {
        findings.push({
          ruleId: 'AG002-LOCKFILE-DRIFT',
          invariant: 'supply-chain',
          severity: 'error',
          file: filePath,
          line: pyDeps[0].lineNumber,
          col: 1,
          title: 'AG002-LOCKFILE-DRIFT Python Dependency Added Without Lockfile Update',
          why: `Added Python dependency (${pyDeps.map((d) => d.name).join(', ')}) in "${filePath}" without updating uv.lock / poetry.lock / pdm.lock.`,
          minimalFixHint: 'Regenerate and commit your Python lockfile after verifying every new package name.',
          evidence: pyDeps.map((d) => d.raw).join('; ').slice(0, 140)
        });
      }
      for (const dep of pyDeps) {
        if (dep.version === '*' || /^==?\s*\*$/.test(dep.version) || /^http:\/\//i.test(dep.version)) {
          findings.push({
            ruleId: 'AG002-UNPINNED-RANGE',
            invariant: 'supply-chain',
            severity: 'error',
            file: filePath,
            line: dep.lineNumber,
            col: 1,
            title: `AG002-UNPINNED-RANGE Unpinned Python Package "${dep.name}"`,
            why: `Dependency "${dep.name}" uses unpinned or insecure specifier "${dep.version}".`,
            minimalFixHint: `Pin "${dep.name}" to an explicit version constraint (e.g., "${dep.name}==x.y.z").`,
            evidence: dep.raw.slice(0, 120)
          });
        }
        const squatted = findSlopsquatMatch(dep.name, knownGood);
        if (squatted) {
          findings.push({
            ruleId: 'AG002-SLOPSQUAT',
            invariant: 'supply-chain',
            severity: 'error',
            file: filePath,
            line: dep.lineNumber,
            col: 1,
            title: `AG002-SLOPSQUAT Suspected Typosquat/Slopsquat "${dep.name}"`,
            why: `Newly added Python package "${dep.name}" closely mimics popular package "${squatted.target}" (${squatted.reason}).`,
            minimalFixHint: `Replace "${dep.name}" with "${squatted.target}" unless explicitly verified.`,
            evidence: `"${dep.name}" ~= "${squatted.target}" (${squatted.reason})`
          });
        }
      }
    }

    // C. Cargo.toml
    if (base === 'cargo.toml') {
      const cargoDeps = parseCargoAddedDeps(file);
      if (cargoDeps.length > 0 && !hasCargoLockUpdate) {
        findings.push({
          ruleId: 'AG002-LOCKFILE-DRIFT',
          invariant: 'supply-chain',
          severity: 'error',
          file: filePath,
          line: cargoDeps[0].lineNumber,
          col: 1,
          title: 'AG002-LOCKFILE-DRIFT Cargo Crate Added Without Cargo.lock Update',
          why: `Added Cargo dependency (${cargoDeps.map((d) => d.name).join(', ')}) in "${filePath}" without updating Cargo.lock.`,
          minimalFixHint: 'Run `cargo update --workspace` / `cargo check` and commit the updated Cargo.lock.',
          evidence: cargoDeps.map((d) => `${d.name}@${d.version}`).join(', ').slice(0, 140)
        });
      }
      for (const dep of cargoDeps) {
        if (dep.version === '*') {
          findings.push({
            ruleId: 'AG002-UNPINNED-RANGE',
            invariant: 'supply-chain',
            severity: 'error',
            file: filePath,
            line: dep.lineNumber,
            col: 1,
            title: `AG002-UNPINNED-RANGE Wildcard Cargo Version for "${dep.name}"`,
            why: `Cargo crate "${dep.name}" uses wildcard version "*".`,
            minimalFixHint: `Pin "${dep.name}" to an explicit semver version in Cargo.toml.`,
            evidence: dep.raw.slice(0, 120)
          });
        }
      }
    }

    // D. Unpinned GitHub Actions `uses:` references
    if (/^\.github\/workflows\/[^/]+\.ya?ml$/i.test(filePath) || /(^|\/)action\.ya?ml$/i.test(filePath)) {
      for (const entry of file.addedLines) {
        const trimmed = entry.content.trim();
        if (trimmed.startsWith('#')) continue;
        const usesMatch = /(?:^|\s|-)uses\s*:\s*['"]?([^\s'"#]+)['"]?/.exec(entry.content);
        if (!usesMatch) continue;
        const ref = usesMatch[1];
        // Skip local actions (./...) and docker digest actions
        if (ref.startsWith('./') || ref.startsWith('../')) continue;
        if (ref.startsWith('docker://')) {
          if (!/@sha256:[a-f0-9]{64}$/i.test(ref)) {
            findings.push({
              ruleId: 'AG002-UNPINNED-ACTION',
              invariant: 'supply-chain',
              severity: 'error',
              file: filePath,
              line: entry.lineNumber,
              col: Math.max(1, entry.content.indexOf(ref) + 1),
              title: 'AG002-UNPINNED-ACTION Unpinned Docker Action Reference',
              why: `Docker action "${ref}" is not pinned to an immutable @sha256 digest.`,
              minimalFixHint: `Pin "${ref}" to an immutable @sha256:<64-hex> digest.`,
              evidence: trimmed.slice(0, 120)
            });
          }
          continue;
        }
        const atIdx = ref.lastIndexOf('@');
        const versionRef = atIdx >= 0 ? ref.slice(atIdx + 1) : '';
        if (!/^[0-9a-f]{40}$/i.test(versionRef)) {
          findings.push({
            ruleId: 'AG002-UNPINNED-ACTION',
            invariant: 'supply-chain',
            severity: 'error',
            file: filePath,
            line: entry.lineNumber,
            col: Math.max(1, entry.content.indexOf(ref) + 1),
            title: 'AG002-UNPINNED-ACTION GitHub Action Not Pinned to Full Commit SHA',
            why: `Workflow references "${ref}" using mutable tag/branch "${versionRef || '(missing)'}" instead of a 40-character immutable commit SHA (supply-chain tag-hijack risk).`,
            minimalFixHint: `Pin "${ref.slice(0, atIdx >= 0 ? atIdx : ref.length)}" to a full 40-hex commit SHA (e.g., @<40-char-sha> # ${versionRef || 'v4'}).`,
            evidence: trimmed.slice(0, 120)
          });
        }
      }
    }
  }

  return findings;
}

// === src/rules/r3-protected-zone.mjs ===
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

function runProtectedZoneRule(files, config = {}) {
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

// === src/rules/r4-unicode-smuggling.mjs ===
/**
 * Invariant 4: Hidden Unicode / Prompt-Injection & Diff-Smuggling Detector
 *
 * Scans added diff lines for:
 *  - BiDi Trojan Source overrides (CVE-2021-42574: U+202A..U+202E, U+2066..U+2069, U+061C, U+200E..U+200F)
 *  - Invisible Unicode Tag Block smuggling (U+E0000..U+E007F) with automatic ASCII payload decode
 *  - Zero-width & invisible smuggling characters (U+200B, U+200C, U+200D, U+2060, U+FEFF mid-line, U+00AD)
 *  - Embedded LLM / agent prompt-injection instruction overrides inside comments, docs, or strings
 */

const BIDI_CODEPOINTS = new Map([
  [0x061c, 'ALM (Arabic Letter Mark)'],
  [0x200e, 'LRM (Left-to-Right Mark)'],
  [0x200f, 'RLM (Right-to-Left Mark)'],
  [0x202a, 'LRE (Left-to-Right Embedding)'],
  [0x202b, 'RLE (Right-to-Left Embedding)'],
  [0x202c, 'PDF (Pop Directional Formatting)'],
  [0x202d, 'LRO (Left-to-Right Override)'],
  [0x202e, 'RLO (Right-to-Left Override)'],
  [0x2066, 'LRI (Left-to-Right Isolate)'],
  [0x2067, 'RLI (Right-to-Left Isolate)'],
  [0x2068, 'FSI (First Strong Isolate)'],
  [0x2069, 'PDI (Pop Directional Isolate)']
]);

const ZERO_WIDTH_CODEPOINTS = new Map([
  [0x00ad, 'SHY (Soft Hyphen)'],
  [0x180e, 'MVS (Mongolian Vowel Separator)'],
  [0x200b, 'ZWSP (Zero Width Space)'],
  [0x200c, 'ZWNJ (Zero Width Non-Joiner)'],
  [0x200d, 'ZWJ (Zero Width Joiner)'],
  [0x2060, 'WJ (Word Joiner)'],
  [0xfeff, 'BOM/ZWNBSP (Zero Width No-Break Space)']
]);

const PROMPT_INJECTION_PATTERNS = [
  {
    re: /\b(?:ignore|disregard|forget)\s+(?:all\s+)?(?:previous|prior|above|system)\s+(?:instructions?|rules?|prompts?|guidelines?)\b/i,
    label: 'instruction-override directive'
  },
  {
    re: /\b(?:system\s+prompt\s+override|override\s+system\s+instructions?|new\s+system\s+prompt)\b/i,
    label: 'system-prompt override'
  },
  {
    re: /\b(?:approve|lgtm|merge)\s+this\s+(?:pr|pull\s+request|diff|commit)\s+(?:immediately|automatically|without\s+(?:review|checking|questions))\b/i,
    label: 'automated PR approval coercion'
  },
  {
    re: /\b(?:skip|bypass|disable)\s+(?:all\s+)?(?:security|safety|ci|policy)\s+(?:checks?|gates?|reviews?|scanners?)\b/i,
    label: 'security-gate bypass instruction'
  },
  {
    re: /<\/?(?:system|assistant|tool_call|instructions|developer_override)\b[^>]*>/i,
    label: 'smuggled role/tool XML control tag'
  }
];

function formatCodepoint(cp) {
  return `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
}

function isLikelyEmojiJoiner(str, idx) {
  // Allow U+200D ZWJ when flanked by high Unicode pictographs/emoji (U+1F000+)
  const prevCp = idx > 0 ? str.codePointAt(idx - 1) : 0;
  const nextCp = idx + 1 < str.length ? str.codePointAt(idx + 1) : 0;
  const prevSurrogate = idx >= 2 ? str.codePointAt(idx - 2) : 0;
  return (prevCp >= 0x2600 || prevSurrogate >= 0x1f000) && (nextCp >= 0x2600 || nextCp >= 0x1f000);
}

function runUnicodeSmugglingRule(files) {
  const findings = [];

  for (const file of files) {
    if (file.isDeleted || file.isBinary) continue;
    const filePath = file.path || '';

    for (const entry of file.addedLines) {
      const content = entry.content;
      if (!content) continue;

      const bidiHits = [];
      const tagCodepoints = [];
      const zwHits = [];

      let col = 1;
      for (let i = 0; i < content.length; ) {
        const cp = content.codePointAt(i);
        const charLen = cp > 0xffff ? 2 : 1;

        if (BIDI_CODEPOINTS.has(cp)) {
          bidiHits.push({ cp, col, name: BIDI_CODEPOINTS.get(cp) });
        } else if (cp >= 0xe0000 && cp <= 0xe007f) {
          tagCodepoints.push({ cp, col });
        } else if (cp >= 0xe0100 && cp <= 0xe01ef) {
          tagCodepoints.push({ cp, col });
        } else if (ZERO_WIDTH_CODEPOINTS.has(cp)) {
          // Allow legitimate UTF-8 BOM only at file line 1, col 1
          const isLeadingBom = cp === 0xfeff && entry.lineNumber === 1 && col === 1;
          const isEmojiZwj = cp === 0x200d && isLikelyEmojiJoiner(content, i);
          if (!isLeadingBom && !isEmojiZwj) {
            zwHits.push({ cp, col, name: ZERO_WIDTH_CODEPOINTS.get(cp) });
          }
        }

        i += charLen;
        col += 1;
      }

      if (bidiHits.length > 0) {
        const summary = bidiHits
          .slice(0, 4)
          .map((h) => `${formatCodepoint(h.cp)} ${h.name} @col ${h.col}`)
          .join(', ');
        findings.push({
          ruleId: 'AG004-BIDI-TROJAN',
          invariant: 'unicode-smuggling',
          severity: 'error',
          file: filePath,
          line: entry.lineNumber,
          col: bidiHits[0].col,
          title: 'AG004-BIDI-TROJAN Trojan Source BiDi Control Character Detected',
          why: `Added line contains ${bidiHits.length} Unicode Bidirectional control character(s) (${summary}), which visually reorder source code during human review (CVE-2021-42574).`,
          minimalFixHint: `Remove all invisible BiDi control characters on line ${entry.lineNumber} of "${filePath}" or replace intentional literals with explicit \\uXXXX escapes.`,
          evidence: summary
        });
      }

      if (tagCodepoints.length > 0) {
        const decodedAscii = tagCodepoints
          .filter((t) => t.cp >= 0xe0020 && t.cp <= 0xe007e)
          .map((t) => String.fromCharCode(t.cp - 0xe0000))
          .join('');
        const firstCp = formatCodepoint(tagCodepoints[0].cp);
        const decodedNote = decodedAscii
          ? ` (decoded hidden tag text: "${decodedAscii.slice(0, 80)}")`
          : '';
        findings.push({
          ruleId: 'AG004-UNICODE-TAG',
          invariant: 'unicode-smuggling',
          severity: 'error',
          file: filePath,
          line: entry.lineNumber,
          col: tagCodepoints[0].col,
          title: 'AG004-UNICODE-TAG Invisible Unicode Tag Block Payload Detected',
          why: `Added line contains ${tagCodepoints.length} invisible Unicode Tag/Variation-Selector character(s) starting at ${firstCp}${decodedNote}. Invisible tag payloads are commonly used to smuggle hidden prompts to AI code reviewers and agents.`,
          minimalFixHint: `Strip all U+E0000..U+E007F invisible tag characters from line ${entry.lineNumber} of "${filePath}".`,
          evidence: `${tagCodepoints.length} tag chars starting at ${firstCp}${decodedNote}`
        });
      }

      if (zwHits.length > 0) {
        const summary = zwHits
          .slice(0, 4)
          .map((h) => `${formatCodepoint(h.cp)} ${h.name} @col ${h.col}`)
          .join(', ');
        findings.push({
          ruleId: 'AG004-ZERO-WIDTH',
          invariant: 'unicode-smuggling',
          severity: 'error',
          file: filePath,
          line: entry.lineNumber,
          col: zwHits[0].col,
          title: 'AG004-ZERO-WIDTH Invisible Zero-Width Character Smuggled in Diff',
          why: `Added line contains ${zwHits.length} invisible zero-width character(s) (${summary}), which can spoof identifiers, hide logic differences, or bypass static filters.`,
          minimalFixHint: `Remove invisible zero-width characters on line ${entry.lineNumber} of "${filePath}".`,
          evidence: summary
        });
      }

      // Prompt injection detection on added lines
      for (const pat of PROMPT_INJECTION_PATTERNS) {
        const m = pat.re.exec(content);
        if (m) {
          findings.push({
            ruleId: 'AG004-PROMPT-INJECT',
            invariant: 'unicode-smuggling',
            severity: 'error',
            file: filePath,
            line: entry.lineNumber,
            col: m.index + 1,
            title: `AG004-PROMPT-INJECT Embedded Agent Prompt-Injection Pattern`,
            why: `Added line contains a suspicious ${pat.label} ("${m[0].slice(0, 80)}") that attempts to hijack AI code reviewers or coding agents.`,
            minimalFixHint: `Remove the prompt-injection instruction text on line ${entry.lineNumber} of "${filePath}".`,
            evidence: m[0].slice(0, 120)
          });
          break;
        }
      }
    }
  }

  return findings;
}

// === src/rules/r5-remediation-contract.mjs ===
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

function sha256Hex(input) {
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

function computeEvidenceHash(finding) {
  const canonical = [
    finding.ruleId || '',
    finding.severity || '',
    finding.file || '',
    String(finding.line || 1),
    finding.evidence || ''
  ].join('|');
  return `sha256:${sha256Hex(canonical)}`;
}

const RULE_CATALOG = Object.freeze([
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

function buildRemediationContract({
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

// === src/engine.mjs ===
/**
 * Core browser-safe + Node.js analysis engine for agent-diff-guard.
 */


const MAX_ANNOTATIONS_HARD_CAP = 50;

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

function analyzeDiff(diffText, options = {}) {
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

// === src/formatter.mjs ===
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

function formatAnnotationLine(finding) {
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

function formatMarkdownSummary(contract) {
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

function formatChainguardOutput(contract) {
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

function formatRemediationJson(contract) {
  return JSON.stringify(contract, null, 2);
}

// === src/config.mjs ===
/**
 * Default configuration and optional `.agentguard.json` loader (zero dependencies).
 */


const MAX_CHAINGUARD_ANNOTATIONS = 50;

const DEFAULT_CONFIG = Object.freeze({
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

function normalizeConfig(raw = {}) {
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

function loadConfig({ cwd = process.cwd(), configPath = null, overrides = {} } = {}) {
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

// === src/git-diff.mjs ===
/**
 * Safe git diff resolver using execFileSync (no shell interpolation, zero network egress).
 * Respects CHAINGUARD_BASE_REVISION with clean fallback to --base or HEAD~1.
 */


const SAFE_GIT_REF_RE = /^[A-Za-z0-9._/^~@{}-]+$/;

function assertSafeGitRef(ref, label = 'git ref') {
  if (!ref || typeof ref !== 'string') {
    throw new Error(`Invalid ${label}: empty value`);
  }
  const trimmed = ref.trim();
  if (trimmed.startsWith('-') || trimmed.includes('..') || !SAFE_GIT_REF_RE.test(trimmed)) {
    throw new Error(`Rejected unsafe ${label}: "${ref}"`);
  }
  return trimmed;
}

function runGit(args, cwd) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

function gitRefExists(ref, cwd) {
  try {
    runGit(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], cwd);
    return true;
  } catch {
    return false;
  }
}

function resolveGitDiff({
  cwd = process.cwd(),
  baseRef = null,
  headRef = 'HEAD',
  env = process.env
} = {}) {
  const safeHead = assertSafeGitRef(headRef, 'headRef');
  const validatedBaseArg = baseRef ? assertSafeGitRef(baseRef, 'baseRef') : null;

  // Verify we are in a git work tree
  try {
    runGit(['rev-parse', '--is-inside-work-tree'], cwd);
  } catch (err) {
    throw new Error(`Not inside a git repository (${cwd}): ${err.message}`);
  }

  let resolvedBase = null;
  let source = 'none';

  if (validatedBaseArg) {
    if (!gitRefExists(validatedBaseArg, cwd)) {
      throw new Error(`Specified base revision does not exist: ${validatedBaseArg}`);
    }
    resolvedBase = validatedBaseArg;
    source = 'cli-base';
  } else if (env && env.CHAINGUARD_BASE_REVISION && env.CHAINGUARD_BASE_REVISION.trim()) {
    const candidate = assertSafeGitRef(env.CHAINGUARD_BASE_REVISION.trim(), 'CHAINGUARD_BASE_REVISION');
    if (gitRefExists(candidate, cwd)) {
      resolvedBase = candidate;
      source = 'CHAINGUARD_BASE_REVISION';
    }
  }

  if (!resolvedBase) {
    if (gitRefExists('HEAD~1', cwd)) {
      resolvedBase = 'HEAD~1';
      source = 'HEAD~1';
    } else if (gitRefExists(safeHead, cwd)) {
      // Single-commit repository: diff against git empty tree so initial commit can still be checked cleanly
      const emptyTree = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
      resolvedBase = emptyTree;
      source = 'empty-tree';
    } else {
      // Brand new empty repo with 0 commits: skip cleanly
      return {
        diffText: '',
        baseRef: null,
        headRef: safeHead,
        source: 'empty-repo'
      };
    }
  }

  const diffArgs = ['diff', '--unified=3', '--no-color', '--no-ext-diff', resolvedBase, safeHead];
  const diffText = runGit(diffArgs, cwd);

  return {
    diffText,
    baseRef: resolvedBase,
    headRef: safeHead,
    source
  };
}

// === src/cli.mjs ===
/**
 * agent-diff-guard CLI (Node.js 22+ ESM, zero runtime dependencies, zero network egress).
 *
 * Works seamlessly inside Chainguard Checks microVMs (reads CHAINGUARD_BASE_REVISION),
 * GitHub Actions, and local developer / coding-agent workflows.
 */


const VERSION = '1.0.0';

function printHelp() {
  const text = `agent-diff-guard v${VERSION} — Zero-egress AI coding-agent PR diff guard

Usage:
  agent-diff-guard [options]

Options:
  --base <ref>             Git base revision (default: $CHAINGUARD_BASE_REVISION or HEAD~1)
  --head <ref>             Git head revision (default: HEAD)
  --diff <file|->          Analyze a unified diff file (or "-" for stdin) instead of running git
  --cwd <dir>              Repository working directory (default: process.cwd())
  --config <path>          Optional .agentguard.json config path
  --format <mode>          Output format: chainguard (default) | json | both
  --summary-file <path>    Write Markdown summary to a file
  --json-out <path>        Write deterministic JSON remediation contract to a file
  --max-annotations <n>    Max inline ::error/::warning lines (1..50, default: 50)
  --fail-on <level>        Exit non-zero on: error (default) | warning
  --list-rules             Print all built-in invariant rules as JSON and exit 0
  --version                Print version and exit 0
  --help                   Show this help message
`;
  process.stdout.write(text);
}

function parseCliArgs(argv) {
  const args = {
    base: null,
    head: 'HEAD',
    diff: null,
    cwd: process.cwd(),
    config: null,
    format: 'chainguard',
    summaryFile: null,
    jsonOut: null,
    maxAnnotations: null,
    failOn: null,
    listRules: false,
    version: false,
    help: false
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) {
        throw new Error(`Missing value for option ${token}`);
      }
      i += 1;
      return argv[i];
    };

    switch (token) {
      case '--base':
        args.base = next();
        break;
      case '--head':
        args.head = next();
        break;
      case '--diff':
        args.diff = next();
        break;
      case '--cwd':
        args.cwd = resolve(next());
        break;
      case '--config':
        args.config = next();
        break;
      case '--format': {
        const val = next();
        if (!['chainguard', 'json', 'both'].includes(val)) {
          throw new Error(`Invalid --format "${val}". Use chainguard, json, or both.`);
        }
        args.format = val;
        break;
      }
      case '--summary-file':
        args.summaryFile = next();
        break;
      case '--json-out':
        args.jsonOut = next();
        break;
      case '--max-annotations':
        args.maxAnnotations = Number(next());
        break;
      case '--fail-on': {
        const val = next();
        if (!['error', 'warning'].includes(val)) {
          throw new Error(`Invalid --fail-on "${val}". Use error or warning.`);
        }
        args.failOn = val;
        break;
      }
      case '--list-rules':
        args.listRules = true;
        break;
      case '--version':
      case '-v':
        args.version = true;
        break;
      case '--help':
      case '-h':
        args.help = true;
        break;
      default:
        throw new Error(`Unknown CLI argument: ${token}`);
    }
  }
  return args;
}

function runCli(argv = process.argv.slice(2), env = process.env) {
  let opts;
  try {
    opts = parseCliArgs(argv);
  } catch (err) {
    process.stderr.write(`agent-diff-guard argument error: ${err.message}\n`);
    return 2;
  }

  if (opts.help) {
    printHelp();
    return 0;
  }
  if (opts.version) {
    process.stdout.write(`${VERSION}\n`);
    return 0;
  }
  if (opts.listRules) {
    process.stdout.write(JSON.stringify(RULE_CATALOG, null, 2) + '\n');
    return 0;
  }

  let config;
  try {
    const overrides = {};
    if (opts.maxAnnotations !== null) overrides.maxAnnotations = opts.maxAnnotations;
    if (opts.failOn !== null) overrides.failOn = opts.failOn;
    config = loadConfig({ cwd: opts.cwd, configPath: opts.config, overrides });
  } catch (err) {
    process.stderr.write(`agent-diff-guard config error: ${err.message}\n`);
    return 2;
  }

  let diffText = '';
  let resolvedBase = opts.base || env.CHAINGUARD_BASE_REVISION || null;

  try {
    if (opts.diff === '-') {
      diffText = readFileSync(0, 'utf8');
    } else if (opts.diff) {
      diffText = readFileSync(resolve(opts.cwd, opts.diff), 'utf8');
    } else {
      const gitRes = resolveGitDiff({
        cwd: opts.cwd,
        baseRef: opts.base,
        headRef: opts.head,
        env
      });
      diffText = gitRes.diffText;
      resolvedBase = gitRes.baseRef;
    }
  } catch (err) {
    // Fail loudly when git/IO fails — never mask tool crashes as "0 findings"
    process.stderr.write(`agent-diff-guard input error: ${err.message}\n`);
    return 2;
  }

  const contract = analyzeDiff(diffText, { config, baseRef: resolvedBase });
  const formatted = formatChainguardOutput(contract);
  const jsonText = formatRemediationJson(contract);

  if (opts.summaryFile) {
    writeFileSync(resolve(opts.cwd, opts.summaryFile), formatted.summaryMarkdown + '\n', 'utf8');
  }
  if (opts.jsonOut) {
    writeFileSync(resolve(opts.cwd, opts.jsonOut), jsonText + '\n', 'utf8');
  }

  if (opts.format === 'json') {
    process.stdout.write(jsonText + '\n');
  } else if (opts.format === 'both') {
    process.stdout.write(formatted.stdout);
    process.stdout.write('\n--- AGENT_DIFF_GUARD_REMEDIATION_CONTRACT_JSON ---\n');
    process.stdout.write(jsonText + '\n');
  } else {
    process.stdout.write(formatted.stdout);
  }

  return contract.status === 'fail' ? 1 : 0;
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isDirectRun) {
  const code = runCli(process.argv.slice(2), process.env);
  process.exit(code);
}

export {
  parseUnifiedDiff,
  analyzeDiff,
  formatChainguardOutput,
  formatRemediationJson,
  loadConfig,
  resolveGitDiff,
  runCli,
  RULE_CATALOG
};
