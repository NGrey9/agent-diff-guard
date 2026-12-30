#!/usr/bin/env node
/**
 * agent-diff-guard CLI (Node.js 22+ ESM, zero runtime dependencies, zero network egress).
 *
 * Works seamlessly inside Chainguard Checks microVMs (reads CHAINGUARD_BASE_REVISION),
 * GitHub Actions, and local developer / coding-agent workflows.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadConfig } from './config.mjs';
import { analyzeDiff, RULE_CATALOG } from './engine.mjs';
import { formatChainguardOutput, formatRemediationJson } from './formatter.mjs';
import { resolveGitDiff } from './git-diff.mjs';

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

export function parseCliArgs(argv) {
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

export function runCli(argv = process.argv.slice(2), env = process.env) {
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
