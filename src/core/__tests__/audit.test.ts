import { afterEach, describe, expect, it, vi } from 'vitest';
import { audit, auditDocument } from '../audit.js';
import { parseHtml, parseMarkdown } from '../scanner.js';

// Keep URL tests offline: every hostname resolves to one fixed public address.
vi.mock('node:dns/promises', () => ({
  lookup: async () => [{ address: '93.184.215.14', family: 4 }],
}));

// Route the guarded undici fetch through the global fetch these tests stub.
vi.mock('undici', async (importOriginal) => ({
  ...(await importOriginal<typeof import('undici')>()),
  fetch: (input: string | URL, init?: RequestInit) => globalThis.fetch(input, init),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('auditDocument', () => {
  it.each([1, 2])('reports %i empty JSON-LD graph scripts as present with their actual block count', (blockCount) => {
    const html = '<script type="application/ld+json">{"@context":"https://schema.org","@graph":[]}</script>'.repeat(blockCount);
    const doc = parseHtml(html, 'fixture.html');
    const report = auditDocument(doc, {
      target: { type: 'file', input: doc.url },
      rendering: 'local-html',
    });
    const check = report.checks.find((check) => check.id === 'json-ld-structure');

    expect(doc.jsonLd).toEqual([]);
    expect(doc.jsonLdBlockCount).toBe(blockCount);
    expect(check?.status).toBe('PASS');
    expect(check?.evidence).toEqual([{ source: 'html', observed: { blockCount, schemaTypes: [] } }]);
    expect(check?.explanation).not.toContain('No JSON-LD was found');
  });

  it('reports evidence-backed checks without a score', () => {
    const html = `<!doctype html>
      <html lang="en">
        <head>
          <title>Evidence guide</title>
          <meta name="description" content="A page-specific evidence guide.">
          <link rel="canonical" href="https://example.com/guide">
          <script type="application/ld+json">{"@context":"https://schema.org","@type":"Article"}</script>
        </head>
        <body>
          <main>
            <h1>Evidence guide</h1>
            <h2>Checks</h2>
            <p>This page describes deterministic checks with enough visible content for parsing.</p>
            <a href="/details">Details</a>
            <img src="diagram.png" alt="Audit data flow">
          </main>
        </body>
      </html>`;
    const doc = parseHtml(html, 'https://example.com/guide');
    const report = auditDocument(doc, {
      target: { type: 'file', input: 'guide.html' },
      rendering: 'local-html',
    });

    expect(report.contractVersion).toBe('1.0');
    expect(report.checks).toHaveLength(10);
    expect(report.summary.FAIL).toBe(0);
    expect(report.summary.WARNING).toBe(1);
    expect(report.summary.PASS).toBe(8);
    expect(report.summary['N/A']).toBe(1);
    expect(report).not.toHaveProperty('score');
    expect(report).not.toHaveProperty('overall');
    expect(report.checks.every((check) => check.evidence.length > 0)).toBe(true);
    expect(report.checks.every((check) => check.validation.length > 0)).toBe(true);
    expect(Object.keys(report).sort()).toEqual([
      'checks',
      'contractVersion',
      'limitations',
      'rendering',
      'summary',
      'target',
      'timestamp',
    ]);
    expect(Object.keys(report.summary).sort()).toEqual(['FAIL', 'N/A', 'PASS', 'WARNING']);
    for (const check of report.checks) {
      expect(Object.keys(check).sort()).toEqual([
        'evidence',
        'explanation',
        'id',
        'label',
        'remediation',
        'status',
        'validation',
      ]);
      expect(['PASS', 'WARNING', 'FAIL', 'N/A']).toContain(check.status);
    }
  });

  it('distinguishes confirmed failures, review warnings, and unavailable checks', () => {
    const html = `<html><head>
      <script type="application/ld+json">{"@context":"https://schema.org",}</script>
      <script type="application/ld+json">null</script>
      </head><body><img src="hero.jpg"><p>Visible copy for the audit fixture.</p></body></html>`;
    const document = parseHtml(html, 'fixture.html');
    const report = auditDocument(document, {
      target: { type: 'file', input: 'fixture.html' },
      rendering: 'local-html',
    });

    expect(document.jsonLdErrors).toHaveLength(2);
    expect(report.checks.find((check) => check.id === 'document-title')?.status).toBe('FAIL');
    expect(report.checks.find((check) => check.id === 'heading-structure')?.status).toBe('FAIL');
    expect(report.checks.find((check) => check.id === 'json-ld-structure')?.status).toBe('FAIL');
    expect(report.checks.find((check) => check.id === 'document-language')?.status).toBe('WARNING');
    expect(report.checks.find((check) => check.id === 'canonical-link')?.status).toBe('WARNING');
    expect(report.checks.find((check) => check.id === 'image-alternatives')?.status).toBe('WARNING');
    expect(report.checks.find((check) => check.id === 'http-status')?.status).toBe('N/A');
  });

  it('keeps unavailable canonical evidence separate and reads every robots directive', () => {
    const document = parseHtml(`<html><head>
      <title>Local page</title>
      <link rel="canonical" href="../page">
      <meta name="RoBoTs" content="index,follow">
      <meta name="GOOGLEBOT" content="NoIndex,nofollow">
      <meta name="robots" content="index">
      <script type="application/ld+json">{"@context":"https://schema.org","@type":"Thing","name":"A structurally valid object"}</script>
      </head><body><h1>Local page</h1></body></html>`, 'page.html');
    const report = auditDocument(document, {
      target: { type: 'file', input: 'page.html' },
      rendering: 'local-html',
    });

    expect(document.metaTagValues).toMatchObject({
      robots: ['index,follow', 'index'],
      googlebot: ['NoIndex,nofollow'],
    });
    expect(report.checks.find((check) => check.id === 'canonical-link')?.status).toBe('N/A');
    expect(report.checks.find((check) => check.id === 'robots-directives')?.status).toBe('WARNING');
    expect(report.checks.find((check) => check.id === 'json-ld-structure')?.status).toBe('PASS');
  });

  it('does not claim rendered metadata for Markdown source files', () => {
    const report = auditDocument(parseMarkdown('# Guide\n\nSee [details](/details).', 'guide.md'), {
      target: { type: 'file', input: 'guide.md' },
      rendering: 'markdown',
    });

    expect(report.checks.find((check) => check.id === 'meta-description')?.status).toBe('N/A');
    expect(report.checks.find((check) => check.id === 'document-language')?.status).toBe('N/A');
    expect(report.checks.find((check) => check.id === 'canonical-link')?.status).toBe('N/A');
    expect(report.checks.find((check) => check.id === 'link-discovery')?.status).toBe('PASS');
  });

  it.each([
    ['frontmatter title', '---\ntitle: From Frontmatter\n---\n\nBody text.', 'PASS', 'From Frontmatter'],
    ['first H1', '## Intro\n\n# From Heading\n\nBody text.', 'PASS', 'From Heading'],
    ['no title or H1', '## Only a subheading\n\nBody text.', 'FAIL', null],
    ['blank frontmatter title and no H1', '---\ntitle: "  "\n---\n\nBody text.', 'FAIL', null],
  ])('reads the Markdown document title from the %s', (_label, markdown, status, title) => {
    const report = auditDocument(parseMarkdown(markdown, 'plain.md'), {
      target: { type: 'file', input: 'plain.md' },
      rendering: 'markdown',
    });
    const check = report.checks.find((entry) => entry.id === 'document-title');

    expect(check?.status).toBe(status);
    expect(check?.evidence[0]?.observed).toMatchObject({ title });
  });
});

describe('audit', () => {
  it('records redirect, final URL, status, and X-Robots-Tag evidence', async () => {
    const fetchMock = vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = input.toString();
      expect(init?.redirect).toBe('manual');
      if (url === 'https://example.com/') {
        return new Response(null, { status: 301, headers: { location: '/guide' } });
      }
      if (url === 'https://example.com/guide') {
        return new Response(
          '<html lang="en"><head><title>Guide</title><link rel="canonical" href="https://example.com/guide"></head><body><h1>Guide</h1><a href="/">Home</a></body></html>',
          { status: 200, headers: { 'content-type': 'text/html', 'x-robots-tag': 'noindex' } },
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const report = await audit({ type: 'url', path: 'https://example.com/' });

    expect(report.target.finalUrl).toBe('https://example.com/guide');
    expect(report.rendering).toBe('response-html');
    expect(report.checks.find((check) => check.id === 'http-status')).toMatchObject({ status: 'PASS' });
    expect(report.checks.find((check) => check.id === 'robots-directives')).toMatchObject({ status: 'WARNING' });
    const httpEvidence = report.checks.find((check) => check.id === 'http-status')?.evidence[0].observed;
    expect(httpEvidence).toMatchObject({ status: 200, redirectCount: 1, contentType: 'text/html' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each(['', '   '])('fails an empty canonical href (%j) instead of resolving it to the final URL', async (href) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(
      `<html lang="en"><head><title>Guide</title><link rel="canonical" href="${href}"></head><body><h1>Guide</h1></body></html>`,
      { status: 200, headers: { 'content-type': 'text/html' } },
    )));

    const report = await audit({ type: 'url', path: 'https://example.com/guide' });

    expect(report.checks.find((check) => check.id === 'canonical-link')?.status).toBe('FAIL');
  });

  it('rejects directory targets until a bounded crawl contract exists', async () => {
    await expect(audit({ type: 'directory', path: './dist' })).rejects.toThrow(
      'currently supports one URL or one HTML/Markdown file',
    );
  });
});
