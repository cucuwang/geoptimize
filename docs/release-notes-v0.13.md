# geoptimize 0.13.0

## Security

- URL scanning (`scan`, `audit`, `audit-site`, and the `--multi-ai` page fetch) rejects non-public addresses that earlier versions accepted, including `[::1]`, `localhost.`, `0.0.0.0`, IPv4-mapped IPv6 literals, IPv6 link-local and unique-local ranges, and reserved IPv4 ranges.
- Hostnames are resolved before each request and each redirect hop. The connection itself uses a lookup that refuses non-public addresses, so a DNS answer that changes after the first check cannot redirect a scan to a private network.
- The `--multi-ai` page fetch no longer follows redirects without an address check.
- Browser rendering keeps Chrome's sandbox unless the process runs as root or `GEO_CHROME_NO_SANDBOX=1` is set, and aborts requests from the rendered page to non-public literal addresses.
- `undici` (`^7.30.5`) is now a direct dependency. It was already installed through `cheerio`.

Upgrade if geoptimize scans URLs supplied by other people, or runs where private network addresses are reachable.

## Readiness scoring corrections

Scoring advances to `readiness-v0.6.2-details-v1`. Rule weights are unchanged, but four rules read pages more accurately, so scores can change for the same content.

- Meta names are matched case-insensitively, and the first non-empty value of a repeated name is kept. An upper-case, duplicated or googlebot-only `noindex` is no longer missed. `ParsedDocument.metaTags` keys are now lower case.
- `keyword-stuffing-detection` compares whole words and ignores common function words.
- `attribution` reads Markdown frontmatter author and date fields.
- `list-usage` recognizes `<ul>` and `<ol>` with attributes or in upper case, and ignores Markdown list markers in frontmatter and fenced code.

Detailed reports from `readiness-v0.6.0-details-v1` and `readiness-v0.6.1-details-v1` remain readable. Comparisons across scoring versions report no deltas.

## Other fixes

- `audit` on a Markdown file reads the frontmatter `title`, then the first H1, and fails `document-title` when neither exists.
- The pre-commit hook scores renamed files and installs into the hooks directory Git actually runs, including linked worktrees and `core.hooksPath`. Run `hook install` again to pick up the change.
- `audit-site` no longer reads `max-image-preview: none` as `noindex`, and reports an empty canonical `href` as malformed.
- `generate` recognizes existing JSON-LD types declared as an `@type` array or inside `@graph`.
- `scan --fail-under <score>` gates the overall score.
- The GitHub Action reports a failed scan as an `::error::` annotation.
- `seo record` rejects dates that do not exist and requires a time zone in `--observed-at`.

See the [changelog](https://github.com/cucuwang/geoptimize/blob/main/CHANGELOG.md) for the full list. Node.js 22.12 and newer remain supported.

## Install

```bash
npm install --save-dev geoptimize@0.13.0
npx geoptimize
```

To use the Action in a workflow:

```yaml
- uses: cucuwang/geoptimize@v0.13.0
  with:
    path: dist
```
