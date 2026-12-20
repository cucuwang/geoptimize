import { describe, expect, it } from 'vitest';
import { allRules } from '../rules.js';
import { parseHtml, parseMarkdown, scanDocument, SCORING_VERSION } from '../scanner.js';
import { generateJsonLd } from '../generator.js';
import { auditDocument } from '../audit.js';
import { auditHtml } from '../static-audit.js';
import { compareReadiness } from '../readiness-comparison.js';
import { parseScanReport, renderVisualReport } from '../visual-report.js';
import type { ParsedDocument, ScanReport } from '../types.js';

const evaluate = (id: string, doc: ParsedDocument) => allRules.find(rule => rule.id === id)!.evaluate(doc);
const jsonLdPage = (value: unknown) => parseHtml(`<head><script type="application/ld+json">${JSON.stringify(value)}</script></head><body></body>`, 'fixture.html');

const article = { '@type': 'Article', author: { '@type': 'Person', name: 'Jane' }, datePublished: '2026-10-18' };

describe('JSON-LD graph normalization', () => {
  it.each([
    { '@context': 'https://schema.org', '@graph': [article, { '@type': 'WebPage' }] },
    [{ '@context': 'https://schema.org', ...article }, { '@context': 'https://schema.org', '@type': 'WebPage' }],
    [{ '@context': 'https://schema.org', '@graph': [article, { '@type': 'WebPage' }] }],
  ])('makes graph and array nodes available to all consumers', value => {
    const doc = jsonLdPage(value);
    expect(doc.jsonLd).toHaveLength(2);
    expect(doc.jsonLdBlockCount).toBe(1);
    expect(doc.jsonLdErrors).toEqual([]);
    expect(evaluate('json-ld-presence', doc).score).toBe(8);
    expect(evaluate('json-ld-completeness', doc)).toMatchObject({ score: 12, issues: [], suggestions: [] });
    expect(evaluate('attribution', doc).score).toBe(4);
    const report = auditDocument(doc, { target: { type: 'file', input: doc.url }, rendering: 'local-html' });
    const check = report.checks.find(check => check.id === 'json-ld-structure');
    expect(check?.status).toBe('PASS');
    expect(JSON.stringify(check?.evidence)).toContain('Article');
    expect(JSON.stringify(check?.evidence)).toContain('WebPage');
    expect(JSON.stringify(check?.evidence)).toContain('"blockCount":1');
  });

  it('reports a graph node missing its type but inherits the envelope context', () => {
    const doc = jsonLdPage({ '@context': 'https://schema.org', '@graph': [{ name: 'Untyped entity' }] });
    expect(evaluate('json-ld-completeness', doc)).toMatchObject({
      score: 6, issues: [{ message: 'JSON-LD (unknown) missing fields: @type' }],
    });
  });

  it('resets inherited context for descendants of a graph with explicit null context', () => {
    const doc = jsonLdPage({ '@context': 'https://schema.org', '@graph': [
      { '@context': null, '@graph': [{ '@type': 'WebPage' }] },
    ] });
    const direct = jsonLdPage({ '@context': null, '@type': 'WebPage' });

    expect(doc.jsonLd).toEqual(direct.jsonLd);
    expect(evaluate('json-ld-completeness', doc)).toEqual(evaluate('json-ld-completeness', direct));
    expect(evaluate('json-ld-completeness', doc)).toMatchObject({
      score: 6,
      maxScore: 12,
      issues: [{ message: 'JSON-LD (WebPage) missing fields: @context' }],
    });
  });

  it('checks author and publication date on Article nodes inside a graph', () => {
    const doc = jsonLdPage({ '@context': 'https://schema.org', '@graph': [{ '@type': 'Article' }] });
    expect(evaluate('json-ld-completeness', doc).suggestions.map(suggestion => suggestion.action)).toEqual([
      'Add author field to Article schema', 'Add datePublished to Article schema',
    ]);
  });

  it('retains typed graph wrappers, nested graphs, and explicit child contexts', () => {
    const doc = jsonLdPage({ '@context': 'https://schema.org', '@type': 'Organization', '@graph': [
      { '@graph': [{ '@type': 'WebPage' }] },
      { '@context': 'https://example.com/vocab', '@type': 'Thing' },
    ] });
    expect(doc.jsonLd.map(node => node['@type'])).toEqual(['Organization', 'WebPage', 'Thing']);
    expect(doc.jsonLd.map(node => node['@context'])).toEqual(['https://schema.org', 'https://schema.org', 'https://example.com/vocab']);
  });

  it('keeps malformed graph nodes visible to structural auditing', () => {
    const doc = jsonLdPage({ '@context': 'https://schema.org', '@graph': [article, null, 42] });
    expect(doc.jsonLdErrors).toHaveLength(2);
    expect(auditDocument(doc, { target: { type: 'file', input: doc.url }, rendering: 'local-html' })
      .checks.find(check => check.id === 'json-ld-structure')?.status).toBe('FAIL');
  });

  it('does not generate schemas that already exist inside a graph', () => {
    const doc = jsonLdPage({ '@context': 'https://schema.org', '@graph': [article, { '@type': 'BreadcrumbList' }] });
    doc.html = '<article></article>';
    doc.headings = [{ level: 1, text: 'Guide' }, { level: 2, text: 'Details' }];
    doc.paragraphs = ['First paragraph', 'Second paragraph', 'Third paragraph'];
    doc.metaTags = { author: 'Jane', date: '2026-10-18' };
    doc.links = [{ href: '/one', text: 'One' }, { href: '/two', text: 'Two' }];
    expect(generateJsonLd(doc)).toEqual([]);
  });
});

describe('document titles with inline SVG', () => {
  it.each([true, false])('excludes SVG titles with a document title present=%s', hasTitle => {
    const html = `<html><head>${hasTitle ? '<title>Document title</title>' : ''}</head><body><svg><title>Icon title</title></svg><h1>Visible heading</h1></body></html>`;
    const doc = parseHtml(html, 'fixture.html');
    expect(doc.documentTitle).toBe(hasTitle ? 'Document title' : '');
    expect(doc.title).toBe(hasTitle ? 'Document title' : 'Visible heading');
    const check = auditHtml(html, 'fixture.html').checks.find(check => check.id === 'document-title');
    expect(check?.status).toBe(hasTitle ? 'PASS' : 'WARNING');
    expect(check?.evidence).toEqual(hasTitle ? ['Document title'] : []);
  });
});

describe('CJK meta description quality', () => {
  it.each([
    'lvsota 串接多廠牌設備與既有系統，建置監測、告警與報表，支援能源、儲能管理及現場作業。',
    '複数メーカーの設備と既存システムを接続し、監視、通知、レポートを提供します。',
    '여러 제조사의 장비와 기존 시스템을 연결하고 모니터링 및 알림과 보고서를 제공합니다.',
    '設備串接，監測告警，資料報表，能源管理，現場作業。',
    '設備串接、監測告警、資料報表、能源管理、現場作業。',
    'Read this practical guide to connecting equipment and monitoring energy usage.',
    'Read our 中文 guide to connecting equipment and monitoring energy usage.',
  ])('accepts a descriptive sentence: %s', description => {
    const doc = parseHtml('<p>Content</p>', 'fixture.html');
    doc.metaTags.description = description;
    expect(evaluate('meta-description-quality', doc)).toMatchObject({ score: 7, suggestions: [] });
  });

  it.each(['首頁', '歡迎光臨', '官方網站', 'ホーム', '홈페이지', 'Home', 'Welcome', 'Our products'])('keeps short or generic descriptions flagged: %s', description => {
    const doc = parseHtml('', 'fixture.html');
    doc.metaTags.description = description;
    expect(evaluate('meta-description-quality', doc).score).toBe(3);
  });

  it.each([',', '，', '、'])('detects keyword lists separated with %s', separator => {
    const doc = parseHtml('', 'fixture.html');
    doc.metaTags.description = ['設備串接', '監測告警', '資料報表', '能源管理', '現場作業'].join(separator);
    expect(evaluate('meta-description-quality', doc).suggestions[0].action).toBe('Replace the keyword list with a readable page summary');
  });
});

describe('CJK sentence boundaries and numeric versions', () => {
  const paragraph = [
    '設備使用 Modbus 讀取線圈暫存器，整合 MQTT gateway client broker publish subscribe topic payload sensor meter register coil。',
    '傳輸採用 MQTT 5.0，Modbus 與 MQTT 端則確認 endian offset address function timeout retry polling serial ethernet。',
    '監測畫面依照現場需求顯示告警，工程師先整理 voltage current power frequency temperature humidity pressure flow level status！',
    '軟體服務以 API 提供既有系統讀取資料，核對 authentication authorization pagination limits headers response request query filter cache？',
    '驗收時留下測試紀錄，逐項確認 mapping units precision timestamps history export retention backups validation documentation。',
  ].join('');

  it.each([paragraph, paragraph.replaceAll('設備', '设备').replaceAll('讀取', '读取')])('does not flag natural Modbus prose with MQTT 5.0', text => {
    const doc = parseHtml(`<main><p>${text}</p></main>`, 'fixture.html');
    expect(evaluate('keyword-stuffing-detection', doc)).toMatchObject({ score: 5, issues: [] });
  });

  it('does not turn repeated decimal/version fragments into adjacent sentences', () => {
    const doc = parseHtml('', 'fixture.html');
    // Only one sentence: numeric dots must not create repetition evidence.
    doc.rawText = Array.from({ length: 20 }, (_, i) => `MQTT Modbus ${i}.0 value${i} field${i}`).join(' ');
    expect(evaluate('keyword-stuffing-detection', doc)).toMatchObject({ score: 5, issues: [] });
  });

  it.each(['。', '！', '？', '. ', '! ', '? '])('still detects real adjacent repetition with %s', punctuation => {
    const doc = parseHtml('', 'fixture.html');
    doc.rawText = Array.from({ length: 20 }, () => 'MQTT Modbus MQTT Modbus repeated keyword content').join(punctuation);
    expect(evaluate('keyword-stuffing-detection', doc).score).toBeLessThan(5);
  });
});

describe('scoring v0.6.2 parsing corrections', () => {
  const longProse = Array.from({ length: 320 }, (_, i) => `word${i}`).join(' ');

  it('normalizes meta names to lower case and keeps the first non-empty value', () => {
    const doc = parseHtml(
      '<meta name="Description" content=""><meta name="DESCRIPTION" content="First summary."><meta name="description" content="Second summary.">',
      'fixture.html',
    );
    expect(doc.metaTags.description).toBe('First summary.');
    expect(doc.metaTags.Description).toBeUndefined();
  });

  it.each([
    ['author and date', '---\nauthor: Fixture Author\ndate: 2026-08-15\n---\n\nBody text.', 4],
    ['authors list and publishDate', '---\nauthors: [Ada, Grace]\npublishDate: "2026-08-15"\n---\n\nBody text.', 4],
    ['empty author only', '---\nauthor: ""\n---\n\nBody text.', 0],
  ])('reads Markdown frontmatter attribution: %s', (_label, markdown, score) => {
    expect(evaluate('attribution', parseMarkdown(markdown, 'page.md')).score).toBe(score);
  });

  it('gives the bundled good-page.md fixture credit for its frontmatter author and date', async () => {
    const { readFile } = await import('node:fs/promises');
    const markdown = await readFile(new URL('./fixtures/good-page.md', import.meta.url), 'utf8');
    const result = evaluate('attribution', parseMarkdown(markdown, 'good-page.md'));
    expect(result.score).toBeGreaterThanOrEqual(4);
    expect(result.suggestions).toEqual([]);
  });

  it.each([
    ['a dash list', `${longProse}\n\n- first\n- second\n`, 7],
    ['a plus list', `${longProse}\n\n+ first\n+ second\n`, 7],
    ['a numbered list with parentheses', `${longProse}\n\n1) first\n2) second\n`, 7],
    ['list markers only inside fenced code', `${longProse}\n\n\`\`\`yaml\n- not a list\n- still code\n\`\`\`\n`, 4],
    ['list markers only in frontmatter', `---\ntags:\n  - one\n  - two\n---\n\n${longProse}\n`, 4],
  ])('detects Markdown lists outside code and frontmatter: %s', (_label, markdown, score) => {
    expect(evaluate('list-usage', parseMarkdown(markdown, 'page.md')).score).toBe(score);
  });
});

describe('readiness scoring version compatibility', () => {
  it('keeps old baselines readable but withholds scores and page pairings across versions', () => {
    const page = scanDocument(parseHtml('<p>Test content</p>', 'fixture.html'), { details: true });
    const current: ScanReport = { pages: [page], overall: page.scores, summary: 'Test', timestamp: '2026-10-18T00:00:00Z', scoringVersion: SCORING_VERSION };
    const baseline = { ...current, scoringVersion: 'readiness-v0.6.1-details-v1' };
    expect(SCORING_VERSION).toBe('readiness-v0.6.2-details-v1');
    expect(() => parseScanReport(baseline)).not.toThrow();
    const comparison = compareReadiness(current, baseline);
    expect(comparison.comparable).toBe(false);
    expect(comparison.reasons).toContain('Comparable scans need the same scoring version. Re-scan with --details.');
    expect(comparison.changes.every(change => change.delta === null)).toBe(true);
    expect(comparison.pages).toEqual([]);
    expect(() => renderVisualReport(current, { baseline })).not.toThrow();
    expect(compareReadiness(current, current).comparable).toBe(true);
    const older = { ...current, scoringVersion: 'readiness-v0.6.0-details-v1' };
    expect(() => parseScanReport(older)).not.toThrow();
    expect(compareReadiness(current, older).comparable).toBe(false);
    expect(() => parseScanReport({ ...current, scoringVersion: 'readiness-v0.5.0-details-v1' })).toThrow('Unsupported readiness scoring version.');
  });
});


describe('Chinese clear definitions', () => {
  it.each([
    'API 是系統提供給其他程式使用的介面。',
    'API 是系统提供给其他程序使用的接口。',
    '所謂 RAG，結合檢索資料與生成回答的技術。',
    '所谓 RAG，结合检索资料与生成回答的技术。',
    'Modbus 指設備之間交換資料的通訊協定。',
    'Modbus 指设备之间交换数据的通信协议。',
    '遙測意指遠端量測設備狀態的技術。',
    '遥测意指远程测量设备状态的技术。',
    '訊息佇列稱為非同步傳遞訊息的機制。',
    '消息队列称为异步传递消息的机制。',
    '延遲定義為請求送出至回應抵達的時間。',
    '延迟定义为请求发出至响应到达的时间。',
  ])('recognizes one bounded term definition: %s', text => {
    const doc = parseHtml(`<h1>Technical guide</h1><p>${text}</p>`, 'fixture.html');
    expect(evaluate('clear-definitions', doc)).toMatchObject({ score: 3, suggestions: [] });
  });

  it.each([
    '這是我們的做法。', '这是我们的做法。', '目前是第一階段。',
    '它是系統提供給其他程式使用的介面。', '我們是系統維護人員。',
    '此介面是系統提供的功能。', '那個是系統提供的介面。',
    'Modbus 以功能碼與位址指定讀寫內容。', '建立工單或送出指令時，重試方式尤其重要。',
    'API 是否需要驗證。', '但是需要確認。', '於是開始工作。',
    '于是开始工作。', '還是先回報。', '还是先汇报。', 'API 就是這個方式。',
    `API 是${'設備資料傳輸流程'.repeat(24)}。`,
    '一個具有非常多修飾詞而且超過主詞長度限制的設備資料傳輸系統是現場使用的介面。',
  ])('rejects ordinary statements and ambiguous boundaries: %s', text => {
    const doc = parseHtml(`<p>${text}</p>`, 'fixture.html');
    expect(evaluate('clear-definitions', doc)).toMatchObject({ score: 1, suggestions: [expect.anything()] });
  });

  it('counts paragraphs once and combines Chinese with existing English definitions', () => {
    const doc = parseHtml('<p>API 是系統提供給其他程式使用的介面。</p><p>A fixture means a controlled input.</p><p>Modbus 指設備之間交換資料的通訊協定。</p>', 'fixture.html');
    expect(evaluate('clear-definitions', doc).score).toBe(5);
    expect(evaluate('clear-definitions', parseHtml('<p>API 是系統提供給其他程式使用的介面。</p>', 'fixture.html')).score).toBe(3);
  });
});
