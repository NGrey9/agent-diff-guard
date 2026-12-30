# `presubmit / firedrill-ci-guard / demo-app-verify`

Zero-egress verification gate for the `demo-app/` checkout & discount application used in the Checkmate **Best Save** PR and optional **$1,000 Firedrill Side Track**.

## What it verifies

- Runs all deterministic checkout, coupon, shipping-threshold, and invalid-input recovery unit tests (`node --test demo-app/*.test.mjs`).
- Enforces Strict-CSP (`no unsafe-inline`, `no unsafe-eval`, zero external CDN scripts/styles) and core accessibility attributes (`<label for=...>`, `aria-live`) on `demo-app/index.html`.
- Uses `when.changed: ["demo-app/**"]` and gracefully reports `Skipped` if copied into a repository without a `demo-app/` directory.
