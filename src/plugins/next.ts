import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { existsSync } from 'node:fs';
import { scanDirectory, parseHtml, parseMarkdown } from '../core/scanner.js';
import { generate, publishedOnly } from '../core/generator.js';
import { staleArtifactsWarning, writeArtifacts } from '../core/artifacts.js';
import type { ParsedDocument, SiteInfo } from '../core/types.js';

interface NextConfig {
  webpack?: (config: any, context: any) => any;
  [key: string]: unknown;
}

export function withGeo(nextConfig: NextConfig = {}, options?: { silent?: boolean; outDir?: string }) {
  const userWebpack = nextConfig.webpack;
  return {
    ...nextConfig,
    webpack(config: any, ctx: { isServer: boolean; dev: boolean }) {
      if (ctx.isServer && !ctx.dev) {
        config.plugins.push({
          apply(compiler: any) {
            compiler.hooks.afterEmit.tapPromise('GeoPlugin', async () => {
              const cwd = process.cwd();
              const outDir = options?.outDir ?? (existsSync(join(cwd, 'out')) ? join(cwd, 'out') : join(cwd, '.next'));
              const report = await scanDirectory(outDir);
              if (report.pages.length === 0) return;

              const pages: ParsedDocument[] = [];
              for (const page of report.pages) {
                try {
                  const content = await readFile(page.url, 'utf-8');
                  const ext = extname(page.url).toLowerCase();
                  pages.push(ext === '.md' || ext === '.mdx' ? parseMarkdown(content, page.url) : parseHtml(content, page.url));
                } catch { /* skip */ }
              }

              const published = publishedOnly(report, pages);
              const leftOut = report.pages.length - published.report.pages.length;
              if (leftOut > 0 && !options?.silent) console.log(`[geoptimize] Left ${leftOut} draft, private or noindex page(s) out of the artifacts.`);
              if (published.report.pages.length === 0) {
                // Shown even when silent: the build output may still expose unpublished text.
                const stale = staleArtifactsWarning(outDir);
                if (stale) console.warn(`[geoptimize] ${stale}`);
                return;
              }

              const siteInfo: SiteInfo = { name: 'Next.js Site', description: '', baseUrl: outDir };
              const output = generate(published.report, published.pages, siteInfo);
              await writeArtifacts(outDir, output);
              if (!options?.silent) {
                console.log(`[geoptimize] Readiness score: ${report.overall.total}/100 (${report.pages.length} pages)`);
                console.log(`[geoptimize] Generated optional artifacts: llms.txt, llms-full.txt${output.jsonLd.length ? ', _geo/generated-schemas.json' : ''}`);
              }
            });
          },
        });
      }
      return userWebpack ? userWebpack(config, ctx) : config;
    },
  };
}
