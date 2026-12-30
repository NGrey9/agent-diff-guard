/**
 * Safe git diff resolver using execFileSync (no shell interpolation, zero network egress).
 * Respects CHAINGUARD_BASE_REVISION with clean fallback to --base or HEAD~1.
 */

import { execFileSync } from 'node:child_process';

const SAFE_GIT_REF_RE = /^[A-Za-z0-9._/^~@{}-]+$/;

export function assertSafeGitRef(ref, label = 'git ref') {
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

export function resolveGitDiff({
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
