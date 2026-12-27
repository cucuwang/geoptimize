import { describe, expect, it } from 'vitest';
import { parseHtml } from '../scanner.js';
import { parseSitemapDocument } from '../site-audit.js';
import { auditHtml, hreflangPage } from '../static-audit.js';

const nested = (depth: number) => '<div>'.repeat(depth) + 'text';

describe('deeply nested documents', () => {
  // 100,000 levels took about a minute before the limit existed.
  it.each([
    ['parseHtml', () => parseHtml(nested(100_000), 'page.html')],
    ['auditHtml', () => auditHtml(nested(100_000), 'page.html')],
    ['hreflangPage', () => hreflangPage(nested(100_000), 'https://example.com/')],
    ['parseSitemapDocument', () => parseSitemapDocument('<sitemapindex>'.repeat(100_000))],
  ])('%s refuses them quickly', (_name, run) => {
    expect(run).toThrow('nested more than 1024 levels');
  });

  it('still reads documents below the limit', () => {
    expect(parseHtml(nested(1_000), 'page.html').rawText).toBe('text');
  });
});
