import type { ScanReport, ParsedDocument, SiteInfo, GenerateOutput } from './types.js';
import { hasNoindexDirective, robotsMetaValues } from './rules.js';

const AI_CRAWLERS = [
  { name: 'GPTBot', description: 'OpenAI model-training crawler control' },
  { name: 'ChatGPT-User', description: 'OpenAI user-initiated browsing control' },
  { name: 'ClaudeBot', description: 'Anthropic crawler control' },
  { name: 'PerplexityBot', description: 'Perplexity search crawler control' },
  { name: 'Google-Extended', description: 'Google model-training usage control; not Google Search indexing' },
  { name: 'Applebot-Extended', description: 'Apple generative-model usage control' },
  { name: 'CCBot', description: 'Common Crawl control' },
];

// YAML 1.2 keeps `yes`, `on` and quoted booleans as strings, so compare the text form.
const isOn = (value: unknown): boolean => /^(?:true|yes|on|1)$/i.test(String(value).trim());
const isOff = (value: unknown): boolean => /^(?:false|no|off|0)$/i.test(String(value).trim());

// One `key = value` pair per match. Comments and multi-line strings are consumed whole so
// text inside them is not read as a field.
const TOML_PAIR = /#.*|(?<![\w-])([\w-]+)["']?[ \t]*=[ \t]*("""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'[^'\n]*'|\[[^\]]*\]|[^\s,{}#]+)/g;

/**
 * Fields in Hugo-style TOML (`+++`) frontmatter, which gray-matter leaves in the body.
 * Pairs from every table are returned separately, so a later table cannot hide a top-level `draft`.
 */
function tomlFields(markdown: string): Record<string, unknown>[] {
  const lines = markdown.trimStart().split(/\r?\n/);
  if (lines[0].trimEnd() !== '+++') return [];
  const end = lines.findIndex((line, i) => i > 0 && line.trimEnd() === '+++');
  const block = lines.slice(1, end === -1 ? undefined : end).join('\n');
  return [...block.matchAll(TOML_PAIR)]
    .filter(([, key]) => key !== undefined)
    .map(([, key, value]) => ({ [key]: value.replace(/["'[\]]/g, ' ') }));
}

/** True when the page itself says it is a draft, not public, or not for indexing. */
export function isUnpublished(doc: ParsedDocument): boolean {
  return hasNoindexDirective(robotsMetaValues(doc))
    || [doc.frontmatter ?? {}, ...tomlFields(doc.markdown ?? '')].some(marksUnpublished);
}

function marksUnpublished(frontmatter: Record<string, unknown>): boolean {
  const field: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(frontmatter)) field[key.trim().toLowerCase()] = value;

  if (['draft', 'private', 'unlisted', 'noindex'].some((key) => isOn(field[key]))) return true;
  if (['published', 'publish', 'public', 'index'].some((key) => isOff(field[key]))) return true;
  if (['status', 'visibility'].some((key) => /^(?:draft|private|unpublished|unlisted)$/i.test(String(field[key]).trim()))) return true;

  const { robots } = field;
  if (robots !== null && typeof robots === 'object' && !Array.isArray(robots)) {
    return isOff((robots as Record<string, unknown>).index) || isOn((robots as Record<string, unknown>).noindex);
  }
  return hasNoindexDirective([robots].flat().map(String));
}

/** Drop unpublished pages from both the report and the parsed documents. */
export function publishedOnly(report: ScanReport, pages: ParsedDocument[]): { report: ScanReport; pages: ParsedDocument[] } {
  const unpublished = new Set(pages.filter(isUnpublished).map((page) => page.url));
  return {
    report: { ...report, pages: report.pages.filter((page) => !unpublished.has(page.url)) },
    pages: pages.filter((page) => !unpublished.has(page.url)),
  };
}

export function generateLlmsTxt(report: ScanReport, siteInfo: SiteInfo): string {
  const lines: string[] = [];

  lines.push(`# ${siteInfo.name}`);
  lines.push('');
  lines.push(`> ${siteInfo.description}`);
  lines.push('');

  if (report.pages.length > 0) {
    lines.push('## Pages');
    lines.push('');
    for (const page of report.pages) {
      const url = page.url;
      lines.push(`- [${page.title}](${url}): content-readiness score ${page.scores.total}/100`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function generateLlmsFullTxt(report: ScanReport, pages: ParsedDocument[]): string {
  const lines: string[] = [];

  for (const page of pages) {
    lines.push(`## ${page.title}`);
    lines.push('');
    const maxChars = 5000;
    lines.push(page.rawText.slice(0, maxChars));
    if (page.rawText.length > maxChars) {
      lines.push(`\n[Content truncated: ${page.rawText.length} chars total, showing first ${maxChars}]`);
    }
    lines.push('');
    lines.push('---');
    lines.push('');
  }

  return lines.join('\n');
}

// @type may be a string or an array, and nodes may sit inside @graph.
function existingJsonLdTypes(blocks: ParsedDocument['jsonLd']): Set<string> {
  const types = new Set<string>();
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (!node || typeof node !== 'object') return;
    const record = node as Record<string, unknown>;
    for (const type of Array.isArray(record['@type']) ? record['@type'] : [record['@type']]) {
      if (typeof type === 'string') types.add(type);
    }
    if (record['@graph'] !== undefined) visit(record['@graph']);
  };
  visit(blocks);
  return types;
}

export function generateJsonLd(doc: ParsedDocument): object[] {
  const existing = existingJsonLdTypes(doc.jsonLd);
  const generated: object[] = [];

  // Add an Article candidate only when visible structure and explicit metadata agree.
  if (!existing.has('Article') && !existing.has('TechArticle') && !existing.has('BlogPosting')) {
    const hasArticleContainer = /<article\b/i.test(doc.html || '');
    const author = doc.metaTags['author'];
    const datePublished = doc.metaTags['article:published_time'] || doc.metaTags['date'];
    if (hasArticleContainer && author && datePublished && doc.headings.length >= 2 && doc.paragraphs.length >= 3) {
      generated.push({
        '@context': 'https://schema.org',
        '@type': 'Article',
        name: doc.title,
        description: doc.metaTags['description'] || doc.paragraphs[0]?.slice(0, 160) || '',
        author: { '@type': 'Person', name: author },
        datePublished,
      });
    }
  }

  // FAQPage is intentionally not inferred from headings. Generated structured data
  // must match visible content and the eligibility rules of the target search feature.

  // Add BreadcrumbList from nav links if not present
  if (!existing.has('BreadcrumbList')) {
    const navLinks = doc.links.filter((l) => l.href.startsWith('/') && l.text.length > 0).slice(0, 5);
    if (navLinks.length >= 2) {
      generated.push({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: navLinks.map((link, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: link.text,
          item: link.href,
        })),
      });
    }
  }

  return generated;
}

export function generateRobotsTxtSuggestions(existingRobots: string | null): string[] {
  const suggestions: string[] = [];
  const existing = existingRobots || '';

  suggestions.push('# AI Crawler Configuration');
  suggestions.push('# Generated by geo-cli');
  suggestions.push('');

  for (const crawler of AI_CRAWLERS) {
    const isConfigured = new RegExp(`User-agent:\\s*${crawler.name}`, 'i').test(existing);
    if (!isConfigured) {
      suggestions.push(`# ${crawler.description}`);
      suggestions.push(`User-agent: ${crawler.name}`);
      suggestions.push('Allow: /');
      suggestions.push('');
    }
  }

  return suggestions;
}

export function generate(report: ScanReport, pages: ParsedDocument[], siteInfo: SiteInfo, existingRobots?: string | null): GenerateOutput {
  const published = publishedOnly(report, pages);
  return {
    llmsTxt: generateLlmsTxt(published.report, siteInfo),
    llmsFullTxt: generateLlmsFullTxt(published.report, published.pages),
    jsonLd: published.pages.flatMap((p) => generateJsonLd(p)),
    robotsTxtSuggestions: generateRobotsTxtSuggestions(existingRobots ?? null),
  };
}
