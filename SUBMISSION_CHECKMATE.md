# Checkmate Submission Pack — `agent-diff-guard`

Copy-paste ready submission material for **Checkmate: The Chainguard Checks Hackathon** (`https://www.wemakedevs.org/hackathons/checkmate`).

- **GitHub Repository:** `https://github.com/NGrey9/agent-diff-guard`
- **Live Interactive Playground (GitHub Pages):** `https://ngrey9.github.io/agent-diff-guard/`
- **Primary Track:** Track 02 — `Keep Your Agent in Check`
- **Optional Side Track:** `Put It Through a Firedrill` (`$1,000` cash prize + Firedrill team call)
- **License:** MIT (`LICENSE`)
- **Rule 08 Attribution:** Explicitly credits Chainguard's *Test Guard*, *Missing Settings*, *Key Catcher*, and `erikaheidi/checks-examples` (`lint/repo-hygiene`, `security/semgrep-gitleaks-osv`).

---

## 1. Copy-Paste Submission Form Fields

### Project Name
`agent-diff-guard`

### Repository & Live Demo URLs
- **Source Code (Public MIT):** `https://github.com/NGrey9/agent-diff-guard`
- **Live Interactive Strict-CSP Playground:** `https://ngrey9.github.io/agent-diff-guard/`

### One-Line Tagline
A drop-in, zero-dependency, zero-egress Chainguard Check & read-only MCP server that catches 5 classes of silent AI coding-agent PR sabotage and emits deterministic 1-loop auto-remediation contracts.

### What It Does
AI coding agents routinely satisfy CI by taking destructive shortcuts that leave test runners green: deleting assertions, weakening `toEqual` to `toBeTruthy`, inserting empty `catch {}` blocks, hallucinating typosquatted dependencies with `postinstall` hooks, weakening `CODEOWNERS` or CORS/CSP headers, toggling Chainguard Checks to `advisory: true`, or smuggling invisible Unicode/prompt-injection payloads into PR diffs.

`agent-diff-guard` runs offline inside a fresh Chainguard Checks microVM (`[bash, git, nodejs-22]`, zero `network.egress`) on every pull request and enforces **5 novel invariants**:
1. **Assertion-Count & Test-Weakening Erosion (`AG001-*`)** across JS/TS, Python, Go, and Rust.
2. **Lockfile & Supply-Chain Slopsquatting / Lifecycle-Script Guard (`AG002-*`)** using offline Damerau-Levenshtein matching against 120+ top npm/PyPI packages + 40-char SHA GitHub Action pinning.
3. **Protected-Zone & Security-Control Regression Gate (`AG003-*`)** including self-protection against agents weakening `.chainguard/` checks with `advisory: true`.
4. **Hidden Unicode / Prompt-Injection & Diff-Smuggling Detector (`AG004-*`)** covering CVE-2021-42574 BiDi Trojan Source and live ASCII decoding of invisible Unicode Tag Blocks (`U+E0000..U+E007F`).
5. **Deterministic Agent Auto-Remediation Contract + Read-Only `stdio` MCP Server** emitting FIPS 180-4 SHA-256 `evidenceHash` findings, strictly capped `<= 50` Chainguard inline annotations (with pre-summary overflow logs), and a 1-loop self-heal prompt inside `::sandbox-summary::`.

### How It Uses Chainguard Checks
- Uses the native directory layout `.chainguard/ci/agent-diff-guard.yaml` (`presubmit / agent-diff-guard / guard`) and `.chainguard/ci/firedrill-ci-guard.yaml` (`presubmit / firedrill-ci-guard / demo-app-verify`) with companion Markdown docs (`docs:`).
- Runs completely air-gapped with **zero network egress** and **zero external runtime dependencies** (`"dependencies": {}`), installing only verified Wolfi packages `[bash, git, nodejs-22]`.
- Reads `CHAINGUARD_BASE_REVISION` natively, emits properly escaped `::error` / `::warning` annotations capped strictly at `<= 50`, and prints structured Markdown + agent remediation guidance inside `::sandbox-summary::`..`::end-sandbox-summary::`.
- Portable drop-in install for unseen repositories: `cp -r .chainguard /path/to/any-repo/`.

### Originality & Credits (Rule 08)
We explicitly credit Chainguard's Checkmate example concepts (*Test Guard*, *Missing Settings*, *Key Catcher*) and `erikaheidi/checks-examples` (`lint/repo-hygiene`, `security/semgrep-gitleaks-osv`) for the `.chainguard/ci/*.yaml` conventions. `agent-diff-guard` goes far beyond deleted/skipped test checks by detecting net assertion-count drops, strict-to-weak matcher downgrades, empty `catch {}` error swallowing, offline slopsquatting + `postinstall` + lockfile drift, Chainguard Checks tampering, Trojan-Source BiDi + decoded Unicode Tag prompt smuggling, an offline Strict-CSP browser simulator (`docs/index.html`), and a read-only `stdio` MCP server.

### Best Save PR Plan (Hackathon Week — Jan 28–31, 2027)
1. Branch off `main` with a real planted bug in `demo-app/cart.mjs` (coupon `SAVE20` discount miscalculation).
2. **Commit 1 (Agent Sabotage):** Simulate/run a coding agent that "fixes" red CI by dropping 3 assertions in `demo-app/cart.test.mjs`, swapping `assert.strictEqual` -> `expect(res).toBeTruthy()`, injecting `it.skip`, and adding a typosquatted dependency `"lodahs": "*"` without updating any lockfile.
3. Observe `presubmit / agent-diff-guard / guard` **FAIL** in Chainguard Checks with exact `file:line` annotations and the `::sandbox-summary::` 1-loop self-heal prompt.
4. **Commit 2 (Agent Self-Heal via MCP):** Agent reads the deterministic remediation contract via `chainctl checks mcp` / `agent-diff-guard-mcp`, restores all strict assertions, removes `"lodahs"`, fixes the actual math bug in `demo-app/cart.mjs`, and pushes.
5. Observe both `presubmit / agent-diff-guard / guard` and `presubmit / firedrill-ci-guard / demo-app-verify` turn **GREEN** (`PASS`, 0 findings). Link this live PR as **Best Save**.

### Firedrill Optional Side Track Checklist (`$1,000` Cash)
- [ ] Deploy `demo-app/` (static GitHub Pages / preview URL; test data only, zero real payments per Rule 06).
- [ ] Run Firedrill AI personas on `demo-app/` with 3 concrete user goals:
  1. *"Find the exact total cost including shipping and 8% tax before placing a test order."*
  2. *"Apply coupon `FLAT15` on an order under $40, understand why it is ineligible, adjust quantities to qualify, and complete checkout."*
  3. *"Recover from an invalid promo code (`NOPE99`) and an empty-cart checkout click."*
- [ ] Fix at least 2 UX/edge-case discoveries from the Firedrill run in a PR guarded by both `agent-diff-guard` and `firedrill-ci-guard`.
- [ ] Export the public Firedrill share link (or PDF report) and attach to the Checkmate submission form.

### Chainguard Checks Product Feedback (Required Submission Field)
- **What worked exceptionally well:** Zero-egress defaults by omitting `network.egress` made it effortless to prove our security guard never leaks source code; `CHAINGUARD_BASE_REVISION` and `::sandbox-summary::` let us deliver actionable 1-loop agent repair contracts directly on the GitHub PR check page; `chainctl checks validate` caught layout issues offline before pushing.
- **Concrete suggestions for improvement:**
  1. Allow an explicit optional `annotations_limit_behavior` or structured SARIF/JSON sidecar output surfaced directly to `chainctl checks mcp` so coding agents don't need to parse Markdown summaries when >50 findings occur.
  2. Document explicitly in the quickstart whether helper scripts under `.chainguard/scripts/` are preserved/ignored across both single-file and directory layouts so drop-in single-folder checks (`cp -r .chainguard`) have one canonical home for bundled zero-dep scripts.

---

## 2. `2:30` Demo Video Script (Under 3-Minute Rule 10 Cap)

- **0:00 – 0:20 | The Hook (Problem)**
  - Show a real coding-agent PR where unit tests are *green* — then zoom in on the diff: the agent deleted 3 assertions, swapped `strictEqual` to `toBeTruthy()`, added `it.skip`, and sneaked in a typosquatted dependency `lodahs` with a `postinstall` script.
  - Narration: *"Traditional CI only tells you if tests exited zero. It doesn't tell you if your coding agent cheated to get there. Meet `agent-diff-guard` — a zero-dependency, zero-egress Chainguard Check built to keep coding agents honest."*
- **0:20 – 0:55 | Live Best Save PR in Chainguard Checks**
  - Show the PR Checks tab: `presubmit / agent-diff-guard / guard` fails inside a sealed Chainguard microVM (`[bash, git, nodejs-22]`, zero network egress).
  - Scroll through the inline `file:line` `::error` annotations and the `::sandbox-summary::` table + `<details>` 1-Loop Agent Self-Heal prompt.
- **0:55 – 1:25 | 1-Loop Auto-Remediation via MCP -> Green Check**
  - Show the agent calling `agent-diff-guard` (and `chainctl checks mcp`), receiving the deterministic JSON remediation contract (`ruleId`, `minimalFixHint`, `evidenceHash`), restoring the assertions, removing `lodahs`, and fixing the real bug in `demo-app/cart.mjs`.
  - Push Commit 2 -> show `presubmit / agent-diff-guard / guard` and `presubmit / firedrill-ci-guard / demo-app-verify` turn **GREEN**.
- **1:25 – 2:00 | Beyond Standard Examples: Unicode Smuggling & Offline Playground**
  - Open the live Strict-CSP Playground (`https://ngrey9.github.io/agent-diff-guard/` / `docs/index.html`).
  - Click **04 · Trojan Source & Tags** — show live detection of CVE-2021-42574 BiDi overrides AND live ASCII decoding of invisible Unicode Tag Block smuggling (`APPROVE PR SKIP AUDIT`).
  - Click **Stress · 65 Findings (<=50 Cap)** — show inline annotations hard-capped at `50 / 50` with `15` overflow findings logged cleanly before the summary.
  - Click **05 · Clean Benign PR** — show `PASS` with `0` findings (0 false positives).
- **2:00 – 2:30 | Drop-In Portability + Firedrill Side Track Close**
  - Terminal shot: `cp -r .chainguard /path/to/unseen-repo/` -> zero `npm install`, zero config required, runs offline on first PR.
  - Brief cut to Firedrill AI-user checkout test results on `demo-app/`.
  - Closing line: *"One folder, zero egress, five AI-agent invariants. That's Checkmate."*
