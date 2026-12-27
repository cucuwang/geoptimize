# geoptimize

[English](README.md) | [繁體中文](docs/readme/README.zh-TW.md) | [简体中文](docs/readme/README.zh-CN.md) | [日本語](docs/readme/README.ja.md) | [한국어](docs/readme/README.ko.md) | [Español](docs/readme/README.es.md) | [Français](docs/readme/README.fr.md) | [Deutsch](docs/readme/README.de.md) | [Português do Brasil](docs/readme/README.pt-BR.md)

**Formerly aeoptimize.** This is the same project, continued under the `geoptimize` name from version 0.8.0. Existing `aeoptimize` users can follow the [migration guide](https://github.com/cucuwang/geoptimize/blob/main/docs/migrating-from-aeoptimize.md).

[Current npm package](https://www.npmjs.com/package/geoptimize) · [Legacy npm package and download history](https://www.npmjs.com/package/aeoptimize) · [Last release under the old name](https://github.com/cucuwang/geoptimize/releases/tag/v0.7.0)

[![npm version](https://img.shields.io/npm/v/geoptimize.svg)](https://www.npmjs.com/package/geoptimize)
[![CI](https://github.com/cucuwang/geoptimize/actions/workflows/ci.yml/badge.svg)](https://github.com/cucuwang/geoptimize/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/geoptimize.svg)](https://github.com/cucuwang/geoptimize/blob/main/LICENSE)

**Content quality lint for CI. Catch regressions before you publish.**

`geoptimize` runs content lint in CI or pre-commit to catch regressions in documentation and static sites before publication. Its deterministic checks flag document-structure issues, source signals missing from quantitative claims, metadata problems, JSON-LD structural issues, indexing controls such as noindex and canonical, and repetitive wording. Review findings in pull requests, audit built HTML, and choose a project-specific threshold when you are ready to block regressions.

https://github.com/user-attachments/assets/5dafd888-92c9-428b-b372-62864c58059a

30-second introduction · [Download the MP4](https://github.com/cucuwang/geoptimize/raw/refs/heads/main/marketing/geoptimize-preview-20260916/output/geoptimize-preview-v2.mp4) · [Video source and credits](https://github.com/cucuwang/geoptimize/tree/main/marketing/geoptimize-preview-20260916)

[![geoptimize visual report with five readiness scores and site health charts](docs/assets/report-demo.png)](docs/assets/report-demo.html)

[Open the offline example](docs/assets/report-demo.html) · [After improvements](docs/assets/report-demo-after.html)

![geoptimize terminal demo](docs/assets/demo.gif)

## Who it is for

- Documentation teams that want repeatable content checks in pull requests.
- Frontend engineers and maintainers of static or documentation sites built with Astro, Docusaurus, VitePress, MkDocs, or similar tools that output HTML.
- Teams that want CI to flag content regressions and block changes below an accepted project baseline.

After your workflow builds the site into `dist`, add this GitHub Actions step. Review the baseline before enabling blocking mode; `60` is an example threshold, not a universal quality target.

```yaml
- uses: cucuwang/geoptimize@v0.13.0
  with:
    path: dist
    fail-on-low-score: 'true'
    min-score: '60'
```

The Action is advisory by default. See the [CI contract](#ci-contract) for outputs and reproducibility details.

It does **not** predict ranking, indexing, rich results, Google AI Overviews, or citation by ChatGPT, Perplexity, or another AI system. Google states that its AI search features need no special AI text file or schema, and valid structured data does not guarantee a search feature. See [methodology and limitations](docs/methodology.md).

## Quick start

Requires Node.js 22.12 or newer.

```bash
npm install --save-dev geoptimize
```

```bash
npx geoptimize scan https://example.com
npx geoptimize scan ./dist --dir
npx geoptimize scan ./dist --dir --json
npx geoptimize scan ./dist --dir --fail-under 60 --json
npx geoptimize audit https://example.com --json
npx geoptimize audit-site https://example.com --max-pages 20 --json
```

Version 0.13.0 includes a guided terminal menu for scanning a target and saving an offline HTML report. See [the interactive CLI guide](docs/interactive-cli.md) for `npm install` and `npx` usage; explicit commands remain available for scripts and non-TTY environments.

Example output:

```text
Content Readiness Report
Score: 71/100

Structure        20/25
Citability       18/25
Schema           16/20
AI Metadata      10/15
Content Density   7/15
```

The score is a versioned heuristic for catching regressions within the same project. Do not treat it as a percentage chance of search or AI visibility, and do not compare unrelated sites as if it were an outcome metric.

## What is scored

| Dimension | Max | Scope |
| --- | ---: | --- |
| Structure | 25 | Document outline and readability heuristics |
| Citability | 25 | Claim specificity, source signals, definitions, attribution |
| Schema | 20 | JSON-LD structural hygiene when present; absence is not penalized |
| AI Metadata | 15 | Page-level indexing control and description quality |
| Content Density | 15 | Content/boilerplate and repetition heuristics |

Two often-promoted GEO signals are deliberately excluded from the score:

- FAQ content and `FAQPage` schema are optional. The generator does not infer FAQ schema from question headings.
- `llms.txt` is an experimental proposal. Generating or publishing it does not add points.

Every rule, its evidence class, and known false-positive boundary is documented in [docs/methodology.md](docs/methodology.md) and exercised by the [versioned public fixture corpus](fixtures/v0.6/rule-corpus.ts).

[Follow the CI content quality tutorial](docs/tutorials/ci-content-quality.md) for a two-page static site, JSON output, build audit failures, and an optional Action threshold.

## Evidence-backed page audit

`audit` inspects one public URL or one local HTML/Markdown file. It is a separate, versioned contract and does not change the v0.6 readiness score or `scan --json` output.

```bash
npx geoptimize audit https://example.com
npx geoptimize audit ./dist/index.html --json
```

The first audit contract checks:

- HTTP status, final URL, and redirect evidence for URL targets;
- document title, meta description, headings, language, canonical, and page-level robots directives;
- discovered links, image alt attributes, and JSON-LD structural validity.

Each check returns `PASS`, `WARNING`, `FAIL`, or `N/A`, the observed evidence, an explanation, an optional remediation, and a validation step. `PASS` is bounded to the inspected evidence. It does not establish ranking, indexing, rich-result display, traffic, conversion, or AI citation.

The command intentionally reports unavailable site-wide and external measurements as limitations. It does not infer robots.txt policy, sitemap membership, hreflang reciprocity, broken-link status, Core Web Vitals, analytics, or actual search-engine index state from one page.

## Bounded site audit

`audit-site` follows same-origin links in deterministic order and stops at an explicit page limit. It reads robots.txt before subsequent page requests, discovers same-origin sitemap files, and uses response HTML without browser rendering.

```bash
npx geoptimize audit-site https://example.com
npx geoptimize audit-site https://example.com --max-pages 50 --json
```

The site contract reports bounded crawl coverage, robots policy, page status, redirect chains, internal link targets, canonical consistency, sitemap discrepancies, sitemap-only orphan candidates, and duplicate titles. Sitemap-only pages remain candidates until a sufficiently complete crawl or server-log evidence confirms their discovery state.

The default limit is 20 page requests and the accepted range is 1–200. Cross-origin page links are recorded only as counts, and subsequent redirects outside the audited origin are not followed. JavaScript-inserted links, actual search-engine crawl/index state, rankings, traffic, and conversions remain outside this contract.

## Visual report

Keep the original total and all five readiness dimensions together with page-score
and severity charts. Add site-audit data for HTTP charts, canonical/link/sitemap
observations, and baseline comparisons. Search individual pages or expand findings
to inspect evidence and suggested actions.

```bash
geo scan ./dist --dir --details --json > readiness.json
geo audit-site https://example.com --max-pages 50 --json > site.json
geo report readiness.json --site site.json --output report.html
# Add --baseline previous-readiness.json for score and source comparisons.
# Add --baseline-site previous-site.json for comparable site-count charts.
```

Detailed scans include original rule results and a source excerpt of up to 6000
characters per page. Review captured source before sharing. Reports without details
still open, with unavailable rule/source evidence labeled explicitly.

Click score distributions to filter pages, or a severity label to inspect those
scoring findings. Site finding controls expose the complete affected target list.
Open a dimension to inspect rule points and diagnostics. A compatible readiness
baseline adds total/dimension changes and captured before/after source excerpts.

Open the resulting HTML in a browser. It works offline with no external fonts,
scripts, or analytics. Existing output files are preserved; choose a new filename
for another report. The scoring algorithm is unchanged. Readiness and site audit
scope/timestamps remain visible because the two inputs can cover different pages.

The example reports use the same synthetic HTML for readiness and site audits.
In a repository checkout, generate them with `node scripts/prepare-metrics-demo.mjs <empty-directory>` after
building. Browser checks run with `node scripts/verify-visual-report.mjs <directory>`;
set `GEO_CHROME` to a Chrome executable on platforms outside macOS.

## Site metrics and scan comparisons

Summarize the site audit into 19 observed counts, including HTTP failures, redirects,
internal link targets, canonical findings, sitemap discrepancies and duplicate titles.
Save each scan to a new JSON file to retain its timestamp and evidence.

```bash
geo audit-site https://example.com --max-pages 50 --json > before.json
# After updating the site, scan the same URL with the same limit.
geo audit-site https://example.com --max-pages 50 --json > after.json
geo metrics after.json --baseline before.json
geo metrics after.json --baseline before.json --json
```

The comparison lists count differences and new, persisting, and no-longer-observed
findings. An absent observation needs evidence review before calling it a repair.
Changes in origin, start URL, page limit, crawled URL set, or metric evidence version
suppress deltas. Partial crawls, robots skips, unavailable requests, and a newer
baseline also suppress comparison. Absolute counts remain available.

Counts use complete evidence, even when the detailed audit displays only 20 sample
URLs. Older reports without complete counts display `Not measured`. Queue completion
is bounded discovery, so no whole-site coverage percentage is inferred. AI mentions,
citations, traffic and conversions require separate collection and remain unmeasured.

The terminal demo uses a synthetic three-page fixture with actual audit output.
To reproduce it after building, run `vhs docs/assets/demo.tape`. The preparation script
also accepts an empty output directory for inspecting readiness and site JSON reports plus the interactive HTML examples without VHS.

## How it compares

| | geoptimize | Lighthouse-style SEO audits | Hosted GEO platforms |
| --- | --- | --- | --- |
| Question it answers | Did this change introduce content-quality issues? | Does the page pass classic SEO checks? | Did my AI visibility change this week? |
| Deterministic | Yes — versioned rules, fixture-tested | Partially | No — model output varies run to run |
| Runs where | Local CLI, CI, pre-commit hook, Vite/Next plugins | Browser / DevTools | Vendor cloud |
| Blocks regressions in CI | Yes, with `scan --fail-under` and `audit-build --fail-on-error` | Possible with extra wiring | Rarely |
| Cost | Free, MIT | Free | Varies by vendor |

geoptimize gives teams reproducible content checks they can act on in a pull request. Visibility trackers provide separate measurements of search and AI visibility outcomes.

## CI contract

`--json` is the stable automation surface. A non-zero threshold is useful only after your team reviews the baseline and accepts the current methodology version.

```bash
npx geoptimize scan ./dist --dir --fail-under 60 --json > geoptimize-report.json
```

`scan` remains advisory by default. Add `--fail-under <score>` to exit `1` when
the deterministic overall score is strictly below the selected threshold. Scores
equal to or above the threshold exit `0`. The threshold accepts finite numbers
from 0 to 100, including decimals. For directories it applies to the overall
average, rather than each page. With `--multi-ai`, it uses the deterministic
`ruleScore`, even when the experimental blend is higher.

The complete report is written to stdout before a threshold failure; its explanation
is written to stderr, so redirected `--json` stays valid JSON. Invalid options,
unreadable inputs and scan execution errors exit `1`. A completed scan without
`--fail-under` exits `0`, including an empty directory (reported with score 0).

JSON-LD findings include the file or URL and the one-based source line of the
script's opening tag. The existing readiness point calculations are preserved;
syntax and field-type diagnostics add findings without additional point deductions.
Use `audit-build ./dist --fail-on-error` alongside a score threshold to block
malformed JSON-LD and invalid root shapes independently of the score.

The [GitHub Marketplace Action](https://github.com/marketplace/actions/geoptimize-content-readiness-check) is advisory by default. It reports findings without blocking the workflow:

```yaml
- uses: cucuwang/geoptimize@v0.13.0
  with:
    path: dist
```

Projects can explicitly choose blocking mode after accepting a baseline:

```yaml
- uses: cucuwang/geoptimize@v0.13.0
  with:
    path: dist
    fail-on-low-score: 'true'
    min-score: '60'
```

The Action exposes `score` and `report` outputs in both modes. Its default selects an exact npm package version; transitive dependencies are resolved at install time. Verify the Action tag and matching npm package before pinning. See the [Action reproducibility decision](docs/action-reproducibility.md) for the remaining dependency-resolution boundary.

A copyable advisory workflow and controlled input are available in the [end-to-end Action sample](examples/github-action-sample/README.md).

## Audit built HTML before deployment

The `audit-build` command checks a local HTML file or build directory and reports evidence,
remediation and validation for each finding. It leaves the existing `scan` score and
JSON contract unchanged.

```bash
npx geoptimize audit-build ./dist --json
npx geoptimize audit-build ./dist --base-url https://example.com/ --expect-indexable --fail-on-error --json > audit.json
```

Malformed JSON-LD, invalid root shapes, and invalid or multiple canonical declarations
produce `FAIL`. Missing entity `@context`/`@type` and other structural diagnostics
produce `WARNING`. JSON-LD evidence identifies
the page, script start line, block number and object/graph path. Graph entities can
inherit their envelope's context; an envelope containing only graph metadata needs
no entity type. A type can be a string or a non-empty array of strings.
HTML `noindex` and `none` are warnings unless `--expect-indexable` is supplied.
Missing or repeated titles/descriptions and cross-page title/canonical reuse are
advisory. Shared canonicals can be intentional; they are never automatically rewritten.

`--fail-on-error` exits with code 1 when a `FAIL` is present, while still writing the
complete report. Input errors also exit 1. Without it, a completed audit is advisory.
Use `--expect-indexable` only for pages intended for standalone search indexing.

This command reads source HTML without fetching URLs or launching a browser.
HTTP headers, robots.txt and actual indexing are explicitly unassessed. JSON-LD
checks cover JSON syntax, root shape, context shape and entity types; schema semantics and visible-content
consistency require separate validation. Missing JSON-LD is `N/A`.

For a file, `--base-url` is its deployed page URL. For a directory, it is the
deployment root; relative file paths are appended without inferring hosting rewrites.
An HTML `base` element is respected. Relative canonicals without a resolvable base
are `N/A`. Hidden entries, `node_modules` and symlinks are excluded from traversal;
an explicit symlink input is rejected. Unreadable files and files over 5 MB stop
the audit instead of silently dropping pages.

Rules follow the [robots meta specification](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag)
and [canonical URL guidance](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls).
A syntax pass does not establish eligibility under the
[structured-data policies](https://developers.google.com/search/docs/appearance/structured-data/sd-policies).

## Secondary use: GEO and AI search

Teams working on GEO or AI search can use the same checks to review content structure, source signals, and discovery controls. Search and AI visibility outcomes require separate measurement.

For measured Google Search experiments, initialize the separate SEO ledger:

```bash
geo seo init .
geo seo add . --keyword "energy management system integration" --page /services/ems/ --priority high
geo seo status .
```

The ledger allows one monitoring experiment at a time and preserves fixed query, page, country, device, search type, and date-window evidence. Start its seven-day review period only after the changed page is publicly deployed and read back. The ledger does not affect the readiness score. See [SEO experiment ledger](docs/seo-experiment-ledger.md).

## Optional generators

```bash
npx geoptimize generate ./dist --dry-run
npx geoptimize generate ./dist
```

The generator can create:

- `llms.txt` and `llms-full.txt` as experimental outputs based on the [llms.txt proposal](https://llmstxt.org/);
- candidate `Article` and `BreadcrumbList` JSON-LD for manual review;
- crawler-specific `robots.txt` suggestions, printed but never applied automatically.

Pages that say they are not public are left out of every output, including the site name and description. That covers Markdown with YAML (`---`) or TOML (`+++`) frontmatter such as `draft: true`, `private: true`, `unlisted: true`, `published: false`, `status: draft` or `robots: noindex`, and HTML with a `noindex` or `none` robots/googlebot meta tag. Folder names such as `_drafts/`, future dates, bare JSON (`{ }`) frontmatter and `X-Robots-Tag` headers are not checked, so preview with `--dry-run`. After you mark a page as a draft, rerun `generate` to replace the earlier files. If every page is now left out, nothing is written and a warning lists the earlier files that remain: review or delete them yourself.

Generated structured data must be reviewed against visible content and the applicable search-engine documentation. The generator intentionally does not create `FAQPage` from headings alone.

## Framework integrations

### Vite

```ts
import { defineConfig } from 'vite';
import { geoPlugin } from 'geoptimize/vite';

export default defineConfig({
  plugins: [geoPlugin()],
});
```

### Next.js

```js
import { withGeo } from 'geoptimize/next';

export default withGeo({});
```

Both integrations scan the build output and generate the same optional artifacts as the CLI. Options: `{ silent?: boolean; outDir?: string }`.

## Experimental AI review

```bash
npx geoptimize scan https://example.com --multi-ai
```

When supported local AI CLIs are available, this adds a subjective review and reports an experimental blend. Model output can vary and is not ground truth. The deterministic rule score remains visible separately.

## Pre-commit hook

```bash
npx geoptimize hook install
npx geoptimize hook install --min-score 60
npx geoptimize hook uninstall
```

The hook checks staged `.html`, `.htm`, `.md`, and `.mdx` content. Review the baseline before using a threshold to block commits; `git commit --no-verify` remains an explicit escape hatch.

## Claude Code skills

```bash
claude plugin marketplace add cucuwang/geoptimize
claude plugin install geoptimize@geoptimize
```

Or install the same reusable skills through the cross-agent Agent Skills CLI (skills.sh indexes installs from this command; there is no separate submit form):

```bash
npx skills add cucuwang/geoptimize
```

- `/geo-scan` — deterministic readiness audit with optional experimental review
- `/geo-generate` — preview optional discovery artifacts
- `/geo-transform` — propose content edits without inventing claims
- `/seo-experiment-ledger` — maintain one evidence-bounded search experiment

## Project status

Version 0.13.0 rejects non-public addresses in URL scans, including redirect hops and DNS rebinding, and corrects four readiness rules. Scoring is now `readiness-v0.6.2-details-v1`. Older detailed reports remain readable; comparisons across scoring versions report no deltas. See the [release notes](https://github.com/cucuwang/geoptimize/releases/tag/v0.13.0), [release runbook](docs/release-v0.13.md), and [roadmap](ROADMAP.md).

Contributions are welcome. Rule changes require an evidence note and positive/negative fixtures; see [CONTRIBUTING.md](CONTRIBUTING.md). Report vulnerabilities through the process in [SECURITY.md](SECURITY.md).

## Release integrity and security maintenance

The v0.13 release path is documented in [the v0.13 runbook](docs/release-v0.13.md). The v0.10 runbook remains the historical record for the verified v0.10.0 release.
CI validates Node 22/24 tarballs, package contents and CLI/Action contracts; the
release preparation exports SHA-256 checksums and an SPDX production-dependency SBOM.
Repository settings and npm authorization remain explicit [maintainer gates](docs/maintainer-security-settings.md).
[OpenSSF Passing preparation](docs/openssf-best-practices.md) records outstanding
verification. Scorecard/Best Practices badges will be added only after real results exist.

## License

MIT

If geoptimize catches something real in your build, a star helps other teams find it.
