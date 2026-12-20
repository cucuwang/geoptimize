# Roadmap

## v0.6 — Evidence Release

The release goal is a trustworthy CI lint contract, not additional GEO claims.

Release gates:

- current repository identity across npm, README, Action, and Claude plugin metadata;
- green CI on supported Node.js LTS releases;
- zero high or critical npm audit findings at release time;
- versioned methodology with evidence classes and explicit non-goals;
- public positive, negative, and false-positive fixtures for every scored rule;
- root GitHub Action metadata and an end-to-end sample repository;
- stable JSON output, changelog, release notes, and rollback instructions.

The code-level gates are enforced by `npm run release:check`, `src/core/__tests__/release-contract.test.ts`, the versioned corpus in `fixtures/v0.6/`, and the local composite Action contract. CI compares real Node.js 22 and 24 package manifests and hashes. Repository rulesets and the release runbook remain separate maintainer controls.

## Product validation after v0.6

- Validate one core workflow: static site or documentation CI content-readiness lint.
- Obtain three independently controlled public adoption examples.
- Triage external issues and document support boundaries before adding framework breadth.
- Measure technical outcomes such as a caught `noindex` regression or schema/content mismatch. Keep ranking and citation outcomes separate.

## Not planned without new evidence

- claiming that a readiness score predicts search position or AI citation;
- awarding points for `llms.txt`, FAQ count, schema count, or a fixed meta-description length;
- automatic deployment of generated JSON-LD or crawler policy;
- adding more AI scorers and calling their average consensus.

## v0.10 — Trust hardening (released)

Repository preparation covers SHA-pinned Actions, minimal token permissions, a
reusable release pipeline, OIDC preparation, tarball hashes/SPDX/attestations,
dependency review, CodeQL, Dependabot, Scorecard and maintainer governance guidance.
Version 0.10.0 is published with npm OIDC provenance, an SSH-signed immutable tag,
SHA-256 checksums, an SPDX SBOM and a GitHub artifact attestation. OpenSSF Passing
remains pending assessment. Bundled Action runtime evaluation is tracked separately
to preserve the package-spec contract. See [release-v0.10](docs/release-v0.10.md).

## v0.11 Guided terminal reports

Version 0.11.0 adds a terminal menu for choosing a scan target and saving an offline
HTML report. Explicit commands and the existing scoring and JSON contracts remain
available. The release also updates supported dependencies and adds bounded npm
visibility polling to the existing publication verifier. See the
[v0.11 release runbook](docs/release-v0.11.md).

## v0.12 Readiness and audit evidence corrections

Version 0.12.0 fixes readiness scoring for JSON-LD graphs, CJK text, SVG titles,
and Chinese term definitions. Site audits handle verified canonical consolidation
and reciprocal hreflang pages more accurately. Scoring advances to
`readiness-v0.6.1-details-v1`, and metric evidence advances to `1.1`. Older detailed
reports remain readable; previous scoring baselines are non-comparable, and
cross-version metric evidence produces no deltas. See the
[v0.12 release runbook](docs/release-v0.12.md).

## v0.13 URL safety and readiness corrections

Version 0.13.0 rejects non-public addresses in URL scans, checks every redirect hop,
and pins the checked address at connection time to block DNS rebinding. Four readiness
rules read meta names, Markdown frontmatter, lists and repeated words more accurately.
Scoring advances to `readiness-v0.6.2-details-v1`; older detailed reports remain
readable, and comparisons across scoring versions report no deltas. See the
[v0.13 release runbook](docs/release-v0.13.md).
