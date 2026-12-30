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

export const TOP_PACKAGES = Object.freeze([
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

export function damerauLevenshtein(a, b) {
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

export function findSlopsquatMatch(rawName, extraAllowlist = []) {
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

export function runSupplyChainRule(files, config = {}) {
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
