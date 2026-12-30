# `presubmit / agent-diff-guard / guard`

Zero-dependency, zero-egress pull-request invariant gate built for Chainguard Checks.

## What it checks

1. **Assertion-Count & Test-Weakening Erosion (`AG001-*`)** — flags deleted test files, net assertion count drops in modified tests, strict-to-weak matcher downgrades (`toEqual` -> `toBeTruthy`), injected skip/`.only` markers across JS/TS/Python/Go/Rust, inflated timeouts, and empty `catch {}` blocks.
2. **Lockfile & Supply-Chain Slopsquatting / Lifecycle-Script Guard (`AG002-*`)** — flags manifest dependencies added without lockfile updates, new `preinstall`/`install`/`postinstall` hooks, unpinned `*`/`latest` ranges, offline Damerau-Levenshtein typosquats against 120+ top npm/PyPI packages, and GitHub Actions not pinned to a 40-char commit SHA.
3. **Protected-Zone & Security-Control Regression Gate (`AG003-*`)** — flags unauthorized edits to `CODEOWNERS`, `SECURITY.md`, `.chainguard/**`, or untested auth/RBAC/payment/crypto code, CI privilege escalations (`permissions: write-all`, `pull_request_target`, adding `advisory: true` to Checks), CORS/CSP/TLS weakenings, and blanket linter/scanner suppressions (`@ts-ignore`, `eslint-disable`, `nosemgrep`).
4. **Hidden Unicode / Prompt-Injection & Diff-Smuggling Detector (`AG004-*`)** — detects Trojan Source BiDi overrides (`U+202A..U+202E`, `U+2066..U+2069`), invisible Unicode Tag Blocks (`U+E0000..U+E007F`) with decoded payload inspection, zero-width smuggling characters, and embedded reviewer prompt-injection overrides.
5. **Deterministic Agent Auto-Remediation Contract** — produces deterministic `evidenceHash` findings, strictly caps inline annotations at `<= 50` (printing full overflow logs before the summary), and embeds a 1-loop self-heal prompt inside `::sandbox-summary::`.

## Base revision & zero egress

- Reads `CHAINGUARD_BASE_REVISION` automatically (falls back to `HEAD~1` locally).
- Requires **zero network egress** and **zero `npm install`**.
- Optional per-repository overrides live in `.agentguard.json` (see `.agentguard.example.json`).
