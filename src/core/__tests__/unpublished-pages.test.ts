import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generate, isUnpublished } from '../generator.js';
import { parseHtml, parseMarkdown, scanDocument } from '../scanner.js';
import { geoPlugin } from '../../plugins/vite.js';
import { withGeo } from '../../plugins/next.js';

const markdown = (frontmatter: string) => parseMarkdown(`---\n${frontmatter}\n---\n# Page\n\nBody.\n`, 'page.md');
const html = (meta: string) => parseHtml(`<head><title>Page</title>${meta}</head><body><p>Body</p></body>`, 'page.html');

describe('isUnpublished', () => {
  it.each([
    'draft: true', 'Draft: TRUE', 'draft: yes', 'draft: "true"', 'private: true', 'unlisted: true', 'noindex: true',
    'published: false', 'published: no', 'publish: false', 'public: false', 'index: false',
    'status: draft', 'status: Private', 'visibility: private',
    'robots: noindex', 'robots: "none, noarchive"', 'robots: [noindex, nofollow]', 'robots:\n  index: false',
  ])('leaves out Markdown with %j', (frontmatter) => {
    expect(isUnpublished(markdown(frontmatter))).toBe(true);
  });

  it.each([
    'title: Page', 'draft: false', 'draft:', 'private: no', 'published: true', 'published: 2026-01-01', 'published:',
    'status: published', 'index: 3', 'robots: index, follow', 'robots: "max-image-preview: none"', 'robots:\n  index: true',
  ])('keeps Markdown with %j', (frontmatter) => {
    expect(isUnpublished(markdown(frontmatter))).toBe(false);
  });

  const toml = (frontmatter: string) => parseMarkdown(`+++\n${frontmatter}\n+++\n# Page\n\ndraft = true\n`, 'page.md');

  it.each([
    'draft = true', 'draft=true # later', 'Draft = true', '"draft" = true', 'title = "Page"\r\ndraft = true\r', 'published = false',
    'status = "draft"', "visibility = 'private'", 'robots = "noindex, nofollow"', 'robots = ["noindex", "nofollow"]',
    'robots = {index = false}', 'robots.index = false', 'draft = true\n[params]\ndraft = false', '[params]\nprivate = true',
    'tags = [\n  "a",\n]\ndraft = true', 'summary = """\n[x]\n"""\ndraft = true',
  ])('leaves out TOML Markdown with %j', (frontmatter) => {
    expect(isUnpublished(toml(frontmatter))).toBe(true);
  });

  it.each([
    '', 'title = "Page"', 'draft = false', '# draft = true', 'title = "Why draft = true matters"', "title = 'draft = true'",
    'summary = """\ndraft = true\n"""', 'my-draft = true', 'date = 2026-01-01T00:00:00Z', 'published = 2026-01-01', 'status = "published"',
  ])('keeps TOML Markdown with %j', (frontmatter) => {
    expect(isUnpublished(toml(frontmatter))).toBe(false);
  });

  it('reads TOML frontmatter only at the start of the file', () => {
    expect(isUnpublished(parseMarkdown('\uFEFF+++\ndraft = true\n+++\nBody', 'page.md'))).toBe(true);
    expect(isUnpublished(parseMarkdown('# Hugo\n\n+++\ndraft = true\n+++\n', 'page.md'))).toBe(false);
  });

  it('follows HTML robots and googlebot meta tags', () => {
    expect(isUnpublished(html('<meta name="robots" content="noindex">'))).toBe(true);
    expect(isUnpublished(html('<meta name="Googlebot" content="NONE">'))).toBe(true);
    expect(isUnpublished(html('<meta name="robots" content="max-image-preview: none">'))).toBe(false);
    expect(isUnpublished(html(''))).toBe(false);
  });
});

it('generate() leaves unpublished pages out for library callers', () => {
  const pages = [
    parseMarkdown('---\ntitle: SECRET\ndraft: true\n---\nSECRET body.', 'a.md'),
    parseHtml('<head><title>SECRET</title><meta name="robots" content="noindex"></head><h1>SECRET</h1><p>SECRET paragraph that is long enough.</p>', 'b.html'),
    parseMarkdown('# Public\n\nBody.', 'c.md'),
  ];
  const analyses = pages.map((page) => scanDocument(page));
  const report = { pages: analyses, overall: analyses[0].scores, summary: '', timestamp: '' };
  const output = JSON.stringify(generate(report, pages, { name: 'Site', description: '', baseUrl: '' }));
  expect(output).toContain('Public');
  expect(output).not.toContain('SECRET');
});

describe('artifacts written to disk', () => {
  let dir: string;
  const draft = '---\ntitle: SECRET Launch\ndraft: true\n---\n# SECRET Launch\n\nSECRET body text.\n';

  // The draft sorts first so it would also become the site name and description.
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'geo-unpublished-'));
    await writeFile(join(dir, 'a-draft.md'), draft);
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  const runners: [string, () => Promise<void>][] = [
    ['vite', async () => { await geoPlugin({ silent: true, outDir: dir }).closeBundle(); }],
    ['next', async () => {
      let emit = async () => {};
      const config = { plugins: [] as any[] };
      withGeo({}, { silent: true, outDir: dir }).webpack(config, { isServer: true, dev: false });
      config.plugins[0].apply({ hooks: { afterEmit: { tapPromise: (_: string, run: () => Promise<void>) => { emit = run; } } } });
      await emit();
    }],
  ];

  it.each(runners)('%s plugin leaves the draft out', async (_name, run) => {
    await writeFile(join(dir, 'z-public.md'), '# Public\n\nPublic body.\n');
    await run();
    for (const name of ['llms.txt', 'llms-full.txt']) {
      const text = await readFile(join(dir, name), 'utf8');
      expect(text).toContain('Public');
      expect(text).not.toContain('SECRET');
    }
  });

  it.each(runners)('%s plugin empties an earlier schema file when no schemas remain', async (_name, run) => {
    await writeFile(join(dir, 'z-public.md'), '# Public\n\nPublic body.\n');
    await mkdir(join(dir, '_geo'));
    await writeFile(join(dir, '_geo', 'generated-schemas.json'), '[{"name":"SECRET"}]');
    await run();
    expect(JSON.parse(await readFile(join(dir, '_geo', 'generated-schemas.json'), 'utf8'))).toEqual([]);
  });

  it.each(runners)('%s plugin warns about earlier files when every page is a draft', async (_name, run) => {
    await writeFile(join(dir, 'llms.txt'), 'SECRET');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      await run();
      expect(warn).toHaveBeenCalledWith(expect.stringContaining(join(dir, 'llms.txt')));
    } finally {
      warn.mockRestore();
    }
  });

  it.each(runners)('%s plugin writes nothing when every page is a draft', async (_name, run) => {
    await run();
    expect(existsSync(join(dir, 'llms.txt'))).toBe(false);
  });
});
