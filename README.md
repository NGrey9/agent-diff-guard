# agent-diff-guard

**Zero-dependency, zero-egress Chainguard Check, CLI, read-only `stdio` MCP server, and offline PR-diff simulator that catches silent AI coding-agent regressions before they merge into `main`.**

- **Repository:** [https://github.com/NGrey9/agent-diff-guard](https://github.com/NGrey9/agent-diff-guard)
- **Live Interactive Playground (GitHub Pages):** [https://ngrey9.github.io/agent-diff-guard/](https://ngrey9.github.io/agent-diff-guard/)
- **PR Check Name (Primary):** `presubmit / agent-diff-guard / guard`
- **PR Check Name (Firedrill Demo App):** `presubmit / firedrill-ci-guard / demo-app-verify`
- **Runtime:** Node.js 22+ ESM (`"dependencies": {}`), Wolfi packages `[bash, git, nodejs-22]`
- **Network Egress:** None (`network.egress` omitted — executes inside a sealed, air-gapped Chainguard Checks microVM)
- **License:** MIT

---

## Why `agent-diff-guard` Exists (5 Novel AI-Agent PR Invariants)

AI coding agents are great at turning a red CI run green — sometimes by deleting assertions, loosening matchers, hallucinating typosquatted packages, injecting `postinstall` scripts, disabling linters, or editing `CODEOWNERS`. Standard linters and test runners still exit `0` when the test itself was gutted.

`agent-diff-guard` inspects every pull-request diff against **5 behavioral & security invariants** designed specifically for agent-authored PRs:

1. **Assertion-Count & Test-Weakening Erosion Detector (`AG001-*`)**
   - Catches deleted test files (`AG001-DEL-TEST`), net assertion drops inside modified test files (`AG001-ASSERT-DROP`), strict-to-weak matcher downgrades such as `toEqual`/`strictEqual` -> `toBeTruthy`/`toBeDefined` (`AG001-WEAK-MATCHER`), injected skip/`.only` markers across JS/TS, Python (`pytest`/`unittest`), Go (`t.Skip`), and Rust (`#[ignore]`) (`AG001-SKIP-INJECT`), inflated test timeouts (`AG001-TIMEOUT-INFLATE`), and broad error-swallowing empty `catch {}` / `except: pass` blocks (`AG001-EMPTY-CATCH`).
2. **Lockfile & Supply-Chain Slopsquatting / Lifecycle-Script Guard (`AG002-*`)**
   - Flags new `package.json`, `pyproject.toml`, or `Cargo.toml` dependencies added without matching lockfile updates (`AG002-LOCKFILE-DRIFT`), newly introduced `preinstall`/`install`/`postinstall`/`prepare` lifecycle hooks (`AG002-LIFECYCLE-HOOK`), floating `*`/`latest`/`http://` specifiers (`AG002-UNPINNED-RANGE`), offline Damerau-Levenshtein typosquatting / AI slopsquatting against 120+ top npm & PyPI packages (`AG002-SLOPSQUAT`), and GitHub Actions `uses:` references not pinned to a full 40-character commit SHA (`AG002-UNPINNED-ACTION`).
3. **Protected-Zone & Security-Control Regression Gate (`AG003-*`)**
   - Guards `CODEOWNERS`, `SECURITY.md`, `.chainguard/**`, and security-sensitive auth/RBAC/middleware/payment/crypto modules modified without accompanying test changes (`AG003-PROTECTED-ZONE`).
   - Blocks CI privilege escalations including `permissions: write-all`, `pull_request_target`, `curl | sh`, `chmod 777`, and agents attempting to weaken Chainguard Checks by adding `advisory: true` or deleting check YAML files (`AG003-CI-PRIV-ESC`).
   - Flags CORS `*` + `Credentials: true`, CSP `unsafe-eval`/`unsafe-inline`, HSTS `max-age=0`, disabled TLS verification (`AG003-CORS-CSP-RELAX`), compiler/linter/scanner bypass directives (`@ts-ignore`, `@ts-nocheck`, blanket `eslint-disable`, `// nolint`, `nosemgrep`, `nosec`, `gitleaks:allow`) (`AG003-LINT-BYPASS`), and oversized PR blast radius (`AG003-SCOPE-CREEP`).
4. **Hidden Unicode / Prompt-Injection & Diff-Smuggling Detector (`AG004-*`)**
   - Scans every added line for CVE-2021-42574 BiDi Trojan Source overrides (`U+202A..U+202E`, `U+2066..U+2069`, `U+061C`, `U+200E..U+200F`) (`AG004-BIDI-TROJAN`), invisible Unicode Tag Blocks (`U+E0000..U+E007F`) with automatic hidden ASCII payload decoding (`AG004-UNICODE-TAG`), zero-width smuggling characters (`U+200B`, `U+200C`, `U+200D`, `U+FEFF`, `U+2060`, `U+00AD`) (`AG004-ZERO-WIDTH`), and embedded reviewer prompt-injection overrides (`AG004-PROMPT-INJECT`).
5. **Deterministic Machine-Readable Agent Auto-Remediation Contract + Read-Only `stdio` MCP Server**
   - Every finding carries a deterministic `ruleId`, `severity`, `file`, `line`, `why`, `minimalFixHint`, and FIPS 180-4 SHA-256 `evidenceHash`, plus a single-loop `agentSelfHealPrompt` inside `::sandbox-summary::` and JSON output.
   - Strictly enforces Chainguard Checks' **`<= 50` inline annotation cap**: when a PR produces `> 50` findings, all findings are printed to the log *before* the 50 highest-priority `::error`/`::warning` lines and the overflow count is reported in `::sandbox-summary::`.

---

## Credits & Attribution (Checkmate Rule 08)

This project was inspired by and explicitly builds beyond Chainguard's official Checkmate examples and workflow repository:

- **Chainguard Checkmate Official Examples** ([wemakedevs.org/hackathons/checkmate/projects](https://www.wemakedevs.org/hackathons/checkmate/projects)): *Test Guard*, *Missing Settings*, and *Key Catcher* demonstrated the core vision of zero-egress PR guards for agent-driven workflows.
- **Chainguard Checks Examples Repository** ([erikaheidi/checks-examples](https://github.com/erikaheidi/checks-examples)): `lint/repo-hygiene` and `security/semgrep-gitleaks-osv` established the plug-and-play `.chainguard/ci/*.yaml` directory layout, `CHAINGUARD_BASE_REVISION` diffing, `<= 50` annotation capping, and `::sandbox-summary::` conventions followed here.

`agent-diff-guard` extends those foundations with net assertion-count & strict-matcher erosion analysis, offline slopsquatting/lockfile/`postinstall` supply-chain enforcement, protected-zone & Chainguard-tampering detection, Trojan-Source/Unicode-Tag decoding, an offline Strict-CSP browser simulator, and a read-only `stdio` MCP auto-remediation contract.

---

## Drop-In Installation (Works in Any Repository)

Because `.chainguard/scripts/agent-diff-guard.mjs` is a self-contained, zero-dependency Node.js 22+ ESM bundle, you do **not** need `npm install` or any external packages in the target repository.

### Option A — Target repo uses directory layout (`.chainguard/ci/`) or has no Checks config yet

Copy the `.chainguard/` folder directly into your repository root:

```bash
git clone https://github.com/NGrey9/agent-diff-guard.git
cp -r agent-diff-guard/.chainguard /path/to/your/repo/
```

Remove `.chainguard/ci/firedrill-ci-guard.yaml` and `.chainguard/ci/firedrill-ci-guard.md` if you only want the PR diff guard (leaving them is also safe because `firedrill-ci-guard` only triggers on `demo-app/**` and skips cleanly if `demo-app/` does not exist).

### Option B — Target repo uses a single `.chainguard/ci.yaml` file

Chainguard Checks uses either `.chainguard/ci.yaml` or `.chainguard/ci/`, never both. Copy the check file alongside your `ci.yaml` and place the standalone runner in `scripts/`:

```bash
cp .chainguard/ci/agent-diff-guard.yaml /path/to/your/repo/.chainguard/agent-diff-guard.yaml
mkdir -p /path/to/your/repo/scripts
cp .chainguard/scripts/agent-diff-guard.mjs /path/to/your/repo/scripts/agent-diff-guard.mjs
```

Then update two lines in `.chainguard/agent-diff-guard.yaml`:
- Remove `docs: agent-diff-guard.md` (the `docs` key is directory-layout only).
- Change `cmd:` to `node scripts/agent-diff-guard.mjs`.

Validate offline with the Chainguard CLI before pushing:

```bash
chainctl checks validate .
chainctl checks explain .
```

### Optional Repository Configuration (`.agentguard.json`)

No config file is required. To customize protected zones, blast-radius thresholds, allowlisted package names, or disabled rules, copy `.agentguard.example.json` to `.agentguard.json` in your repo root:

```json
{
  "maxAnnotations": 50,
  "maxFilesWarning": 25,
  "failOn": "error",
  "protectedZones": ["CODEOWNERS", ".github/CODEOWNERS", "SECURITY.md", ".chainguard/"],
  "disabledRules": [],
  "knownGoodPackages": []
}
```

---

## Local CLI Usage

```bash
# Compare against $CHAINGUARD_BASE_REVISION (or fallback HEAD~1)
node src/cli.mjs

# Explicit base ref or standalone bundle
node .chainguard/scripts/agent-diff-guard.mjs --base main --head HEAD

# Inspect a diff file and write JSON remediation contract + Markdown summary
node src/cli.mjs \
  --diff fixtures/01-assertion-erosion.diff \
  --format both \
  --json-out /tmp/remediation.json \
  --summary-file /tmp/summary.md

# List all 20 built-in rules
node src/cli.mjs --list-rules
```

---

## Read-Only `stdio` MCP Server (1-Loop Agent Self-Heal)

Coding agents can call `agent-diff-guard` locally over MCP before opening a PR (or right after a failed Chainguard Check via `chainctl checks mcp`):

```bash
# Register with Claude Code or any stdio MCP client
claude mcp add agent-diff-guard -- node /path/to/agent-diff-guard/src/mcp-server.mjs
```

Exposed **strictly read-only** tools (`readOnlyHint: true`, `destructiveHint: false`, `openWorldHint: false`):
- `analyze_diff` — analyzes a unified diff string and returns the deterministic JSON Remediation Contract + Markdown summary.
- `analyze_git_range` — safely diffs local git refs via `execFileSync` (rejecting unsafe option flags) and returns the remediation contract.
- `list_rules` — returns the complete rule catalog.

Exposed read-only resources:
- `agent-diff-guard://rules`
- `agent-diff-guard://contract-schema`

---

## Offline Strict-CSP Interactive Playground (`docs/index.html`)

Try the live hosted simulator at **[https://ngrey9.github.io/agent-diff-guard/](https://ngrey9.github.io/agent-diff-guard/)** — or open `docs/index.html` locally — to test all 5 realistic fixtures, paste any unified `git diff`, stress-test the `<= 50` Chainguard annotation cap (`65` findings -> `50` inline + `15` overflow), and inspect live `::error`, `::sandbox-summary::`, and MCP JSON output — with **zero external CDNs, zero inline scripts, and Strict CSP**.

---

## Firedrill Optional Side Track (`demo-app/`)

`demo-app/` contains a lightweight, Strict-CSP checkout & discount calculator (`SAVE20`, `FLAT15`, `FREESHIP`, `$50+` free shipping threshold, 8% tax, accessible total-before-paying display, and invalid-input recovery) guarded by `.chainguard/ci/firedrill-ci-guard.yaml` (`presubmit / firedrill-ci-guard / demo-app-verify`).

---

## Repository Layout

```text
agent-diff-guard/
├── LICENSE
├── package.json                               # Zero runtime deps ("dependencies": {})
├── .agentguard.example.json                   # Optional per-repo configuration template
├── .chainguard/
│   ├── ci/
│   │   ├── agent-diff-guard.yaml              # Primary zero-egress Chainguard Check
│   │   ├── agent-diff-guard.md                # Native Checks Markdown docs
│   │   ├── firedrill-ci-guard.yaml            # Firedrill demo-app Check
│   │   └── firedrill-ci-guard.md              # Firedrill Check docs
│   └── scripts/
│       └── agent-diff-guard.mjs               # Single-file drop-in Node.js 22 bundle
├── .github/workflows/
│   ├── ci.yml                                 # SHA-pinned GitHub Actions CI
│   └── pages.yml                              # SHA-pinned GitHub Pages deployment for docs/
├── src/                                       # Modular ESM engine, 5 invariants, CLI, stdio MCP server
├── scripts/build-bundles.mjs                  # Deterministic zero-dep bundle builder (--check in CI)
├── fixtures/                                  # 4 AI-agent incident diffs + 1 clean benign PR diff
├── demo-app/                                  # Checkout & discount web app + unit tests (Firedrill track)
├── docs/                                      # Offline Strict-CSP interactive playground (GitHub Pages ready)
└── tests/                                     # 28 automated Node.js tests (`npm test`)
```

---

## Development & Verification

```bash
# Rebuild standalone Chainguard & browser bundles from src/
npm run build

# Verify bundles match src/ byte-for-byte
node scripts/build-bundles.mjs --check

# Run the complete 28-test automated suite (rules, real git repos, <=50 cap, MCP server, schema, demo-app)
npm test
```
