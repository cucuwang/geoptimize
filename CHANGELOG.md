# Changelog

All notable user-visible changes will be documented here. The project follows Semantic Versioning after the v0.6 evidence baseline is released.

## Unreleased

### Security

- `generate` and the Vite and Next.js integrations no longer publish unpublished pages. Markdown marked as a draft or not public in YAML or TOML (`+++`) frontmatter (for example `draft: true`, `published: false`, `private: true`, `robots: noindex`) and HTML with a `noindex`/`none` robots meta tag previously had their title, text and candidate JSON-LD written to `llms.txt`, `llms-full.txt` and `_geo/generated-schemas.json`. Regenerate any artifacts that may contain such pages; a `_geo/generated-schemas.json` from an earlier run is now emptied when no schemas remain. When every page is left out, nothing is written, the CLI exits `1`, and the CLI and both integrations list earlier artifacts that still need to be reviewed or deleted.
- HTML pages and XML sitemaps nested more than 10,000 levels deep are now refused with a clear error instead of being queried. Pages that could be scanned before are unaffected: scanning already overflowed the call stack between about 2,000 and 3,000 levels. `cheerio` 1.2.0 depends on `domutils` 3, which takes quadratic time or overflows the call stack on such input: 100,000 nested `<div>` tags (500 KB) blocked `scan` for about a minute. `npm audit` still reports the `domutils` advisories ([GHSA-42h4-gpjh-8xhf](https://github.com/advisories/GHSA-42h4-gpjh-8xhf), [GHSA-67qx-9g9r-35qr](https://github.com/advisories/GHSA-67qx-9g9r-35qr) and four moderate ones): they are fixed only in `domutils` 4.1.0, which `cheerio` 1.2.0 cannot run with. `geoptimize` does not parse feeds and queries each document from its single root, which the two high-severity advisories do not cover.
- The repository lockfile now resolves `parse5` 8.1.1 ([GHSA-wp8c-jm64-5g84](https://github.com/advisories/GHSA-wp8c-jm64-5g84)) and `css-what` 8.1.0 ([GHSA-4x64-245j-54h4](https://github.com/advisories/GHSA-4x64-245j-54h4), [GHSA-2xp8-p559-r942](https://github.com/advisories/GHSA-2xp8-p559-r942), [GHSA-9j36-46c5-8qff](https://github.com/advisories/GHSA-9j36-46c5-8qff)) through npm `overrides`, because `cheerio` 1.2.0 still requires the older major versions. npm applies `overrides` only from the root project: projects that install `geoptimize` need the same `overrides` entries until `cheerio` updates its ranges.

### Fixed

- The release workflow verifies the public npm package and GitHub Release in a separate job with read-only permissions, and the public verifier sends `GH_TOKEN` or `GITHUB_TOKEN` (on stdin, never in the command line) to the GitHub Release lookup. Anonymous lookups from shared CI runners could return HTTP 403 and mark a successful release as failed.

## 0.13.0 (2026-12-20)

### Changed

- Readiness scoring advances to `readiness-v0.6.2-details-v1`. Rule weights are unchanged, but four rules now read pages more accurately, so scores can change for the same content. Detailed reports from `readiness-v0.6.0-details-v1` and `readiness-v0.6.1-details-v1` remain readable; comparisons across versions report no deltas.
  - Meta names are matched case-insensitively, and the first non-empty value of a repeated name is kept (`ParsedDocument.metaTags` keys are now lower case). `<meta name="Description">` counts as a description, and `robots-txt-ai-config` reads every `robots` and `googlebot` value, including `none`, so an upper-case, duplicated or googlebot-only `noindex` is no longer missed. Parameter values such as `max-image-preview: none` are not read as `none`.
  - `keyword-stuffing-detection` compares whole words and ignores common function words, so natural prose that repeats `to` or `in` is no longer flagged.
  - `attribution` reads Markdown frontmatter `author`/`authors` and `date`/`published`/`publishDate`/`datePublished`/`pubDate`.
  - `list-usage` recognizes `<ul>`/`<ol>` with attributes or in upper case, and ignores Markdown list markers in frontmatter and fenced code.

### Added

- Added `scan --fail-under <score>` to gate the deterministic overall score. Complete reports remain on stdout and threshold explanations on stderr.
- Shared JSON-LD structural diagnostics include source lines, block numbers and object or graph paths. The build audit reports missing context or type and other new structural diagnostics as warnings; malformed JSON and invalid roots remain failures. In `scan` and `audit`, malformed JSON and missing or empty `@context`/`@type` stay warnings, while non-object roots or graph entries and context or type values of the wrong kind (for example a number) are reported as critical issues.

### Fixed

- Propagate directory scan failures, exclude fenced Markdown code from content extraction, fall back from non-string titles, and handle whitespace in robots parameters.
- Reject oversized Action score thresholds before scanning without integer overflow.
- The guided CLI asks for another output filename when the chosen report file already exists, instead of exiting. The check runs before the scan, and the existing file is still never overwritten.

- Report JSON-LD parse errors as `scan` warnings instead of the misleading "No JSON-LD structured data found" note, and point to `audit-build` for the syntax check. Readiness scores remain unchanged.
- Fixed pre-commit scoring of staged HTML and Markdown by preserving temporary file names and extensions; failed scans now emit a warning with the first stderr line instead of silently skipping the file. Staged names with brackets or non-ASCII characters are no longer globbed or quoted away.
- The pre-commit hook now also scores staged files that were renamed (`git mv`) and then edited. `hook install` and `hook uninstall` write to the hooks directory Git actually runs (`git rev-parse --git-path hooks/pre-commit`), so they work from linked worktrees and honour `core.hooksPath`. `--min-score` accepts only whole numbers from 0 to 100 and rejects values such as `1e2` or `60abc` that were previously truncated. Run `hook install` again to pick up the rename fix.
- `audit` on a Markdown file no longer passes `document-title` by using the file name as the title: it reads the frontmatter `title`, then the first H1, and fails when neither exists.
- `audit-site` no longer treats `max-image-preview: none` or `max-snippet: none` (with a space after the colon) as `noindex`, matching `audit`. An empty canonical `href` is reported as malformed by `audit-site` and fails `canonical-link` in `audit`, instead of resolving to the page itself.
- `generate` recognizes existing JSON-LD types declared as an `@type` array or inside `@graph`, so it no longer proposes a second Article or BreadcrumbList.
- `scan --multi-ai` no longer crashes with an unhandled `EPIPE` when an external AI CLI exits before reading its prompt; that scorer is reported as unavailable.
- The GitHub Action reports a failed scan as a `::error::` annotation with the scan's first stderr lines (for example a missing `path`) instead of exiting without output.
- `seo record` rejects dates that do not exist, such as `--start-date 2026-02-31` (previously stored after rolling over to March 3), and requires `--observed-at` to be an ISO 8601 date-time with a time zone.

### Security

- URL scanning (`scan`, `audit`, `audit-site`, and the `--multi-ai` page fetch) now rejects non-public addresses that the old pattern missed: `[::1]`, `[::]`, `localhost.` and `*.localhost`, `0.0.0.0`, IPv4-mapped and NAT64 IPv6 literals, IPv6 link-local and unique-local ranges, CGNAT, multicast and reserved IPv4 ranges. Hostnames are also resolved before each request and each redirect hop, and a hostname that resolves to a non-public address is rejected. Requests pass an `undici` dispatcher to the global `fetch`; its connect lookup refuses non-public addresses, so the address the socket connects to is the one that was checked: a DNS answer that changes after the up-front check (DNS rebinding) cannot redirect the request to a private network. A replaced `globalThis.fetch` (for example in tests) still receives every request, and keeps the check only if it forwards the `dispatcher` option. `undici` is now a direct dependency (`^7.30.5`, already installed through `cheerio`). Browser rendering still checks only literal addresses. The `--multi-ai` path previously fetched the page a second time with automatic redirects and no address check.
- Browser rendering of script-heavy pages keeps Chrome's sandbox unless the process runs as root or `GEO_CHROME_NO_SANDBOX=1` is set, and requests made by the rendered page (redirects and subresources) to non-public literal addresses are aborted.
- Updated the locked `ws` (pulled in by `puppeteer-core`) from 8.21.3 to 8.23.2 to address GHSA-37g9-w4hg-h9qr (memory exhaustion through unbounded automatic pong responses). The published dependency range (`ws: ^8.21.3` via `puppeteer-core`) allows patched `ws` versions, so no manifest change is needed. Consumers with an affected `ws` version in their own lockfile need to update that resolution.

## 0.12.0 (2026-10-18)

### Fixed

- Fixed `audit-site` consolidation of parameter URLs through a verified canonical target that returns HTTP 200 directly, is indexable, has no redirects, and declares a single self-canonical; chains, cycles, noindex targets, and redirecting targets retain warnings. Different-language pages with reciprocal hreflang links no longer trigger duplicate-title warnings in `audit-site` and `audit-build`, including directory `index.html` and `index.htm` layouts in `audit-build`. Bumped `metricEvidenceVersion` to `1.1`; `1.0` reports remain readable, with no cross-version comparison deltas.
- Recognize bounded Traditional and Simplified Chinese term definitions; add public regression corpus coverage for Chinese definitions, descriptions, sentence boundaries, and JSON-LD graph completeness and attribution. Included in readiness scoring `readiness-v0.6.1-details-v1`.
- Fixed JSON-LD graph and array handling with inherited context, SVG titles being counted as document titles, CJK description quality checks, and sentence boundaries around CJK punctuation and numeric versions. Readiness scoring is now `readiness-v0.6.1-details-v1`; previous scoring baselines are reported as non-comparable.
- Fixed false HTTP and broken-internal-target failures from Cloudflare email-protection links in `audit-site`; skipped link occurrences are recorded in `limitations`.

### Documentation

- Docs: Position geoptimize as content quality lint for CI and pre-commit across READMEs and package, Action, plugin, and skill-directory descriptions; retain GEO and AI search as secondary uses.

## 0.11.0 (2026-09-13)

### Added

- Added a terminal menu for bare CLI invocations that scans a selected URL, file, or directory and saves a new offline HTML report.
- Preserved explicit commands, JSON output, and non-interactive invocation behavior.

### Changed

- Updated Puppeteer Core, Chalk, Commander and Vitest within the existing Node 22.12/24 support range; retained Node 24 type definitions.
- Updated verified GitHub Action pins and aligned the compatibility Action and sample workflow.

### Fixed

- Added bounded npm visibility polling and verification against the archived release commit and lockfile, without repeating publication.

### Security

- Clarified how bundled skills handle untrusted page content, repositories, and scan reports within the approved task scope.

### Documentation

- Updated installation and migration instructions for v0.11.0 while retaining historical release evidence.
- Aligned CLI, plugin, and Action versions with v0.11.0.
- Completed both Claude Code installation steps in the English and translated guides and recorded directory submission results.
- Replaced the unsupported hosted-platform price estimate with vendor-specific pricing wording.

## 0.10.0

### Added

- Added `geo seo` commands for versioned query, observation, and experiment ledgers.
- Added fixed query-segment evidence, one-experiment-at-a-time selection, and a seven-day post-publication review cooldown.
- Added a reusable SEO experiment-ledger skill and workflow documentation.
- Added concise README guides in Traditional Chinese, Simplified Chinese, Japanese, Korean, Spanish, French, German, and Brazilian Portuguese.

### Compatibility

- Kept the deterministic content-readiness score and existing audit JSON contracts unchanged.
- Kept Search Console authentication and search-result collection outside the CLI; observations remain explicit user-supplied evidence.

### Security

- Added a SHA-pinned, least-privilege CI and OIDC release pipeline.
- Added verified tarball export with checksums, an SPDX SBOM, and attestation support.
- Documented maintainer settings, release recovery, and current OpenSSF gaps.

## 0.9.0

### Added

- Added 19 site metrics with complete finding counts and bounded scan comparisons.
- Added offline HTML reports with the original five readiness dimensions, page and severity charts, rule drilldowns, searchable pages, and clickable site evidence.
- Added optional `scan --details` output containing all 17 original rule results, versioned scoring evidence, and bounded source excerpts with capture provenance.
- Added readiness baseline comparisons and matched before/after source excerpts, with score, scope, timestamp and evidence validation.
- Included interactive example reports and refreshed the terminal demonstration.

### Compatibility

- Preserved the scoring algorithm and default `scan --json` output. Detailed evidence is opt-in.
- Older site reports remain readable; unavailable counts and incompatible comparisons are labeled explicitly.
- Retained the security dependency updates from 0.8.0.

## 0.8.0

### Changed

- Renamed the npm package and repository to `geoptimize`, with `geoptimize`, `geo`, and `geo-cli` executables.
- Renamed framework APIs to `geoPlugin` and `withGeo`, bundled skills to `geo-*`, and generated schema output to `_geo`.
- Updated the GitHub Action to install `geoptimize@0.8.0`. Existing users should update package imports, CLI commands, and Action references.
- Preserved deterministic scoring and audit evidence contracts.
- Refreshed js-yaml and Vitest dependencies to address published security advisories.

## 0.7.0

### Added

- Added `audit-build` for local HTML directories with cross-page title/canonical review, syntax checks and optional `--expect-indexable --fail-on-error` CI gates.
- Added an evidence-backed `audit` command for one URL or HTML/Markdown file, with versioned `PASS`, `WARNING`, `FAIL`, and `N/A` checks.
- Added structured observations, remediation, validation guidance, and explicit limitations for HTTP, metadata, headings, canonical, robots directives, links, images, and JSON-LD.
- Added a bounded, same-origin `audit-site` command for robots-aware page discovery, sitemap comparison, HTTP failures, redirect chains, internal-link targets, canonical conflicts, orphan candidates, and duplicate titles.

### Compatibility

- Kept the v0.6 readiness score and existing `scan --json` contract unchanged.

## 0.6.2

### Fixed

- Added a fail-closed publish source gate that requires `HEAD` to match the fetched `origin/main` commit before npm publication.
- Prepared a corrective release after npm 0.6.1 exposed the pre-squash PR commit as `gitHead`; the verified package contents were correct, but the release provenance did not match the merged commit.
- Kept scoring rules, output contracts, and runtime behavior unchanged.

## 0.6.1

### Fixed

- Bound public CLI verification to the downloaded tarball that passed SHA-256 verification.
- Added an executable clean-worktree release candidate gate and cross-Node package reproducibility check.
- Exercised the public rule corpus across the HTML parser boundary and strengthened release verifier failure tests.

## 0.6.0

### Changed

- Reframed the score as deterministic content readiness rather than a prediction of ranking or AI citation.
- Classified FAQ and `llms.txt` as optional, zero-point signals.
- Removed the exact-one-H1 and fixed meta-description-length assumptions.
- Changed quantitative-content guidance to flag unsourced claims instead of rewarding more numbers.
- Stopped inferring `FAQPage` structured data from question headings.
- Limited CI support to maintained Node.js LTS lines and refreshed dependencies.
- Added methodology, contribution, security, roadmap, and root GitHub Action files.
- Made the GitHub Action advisory by default, with explicit blocking mode, version-matched package installation, stable outputs, and contract fixtures.
- Added a public positive, negative, and false-positive boundary corpus for every scored rule.
- Added a copyable end-to-end GitHub Action sample plus release and rollback instructions.

### Security

- Updated runtime and development dependencies to remove known npm audit findings present in the previous lockfile.

## 0.5.3 — 2026-04-15

- Added the `geoptimize` executable alias.
- Synchronized CLI, Action, and plugin version metadata.
