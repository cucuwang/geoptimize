import * as cheerio from 'cheerio';

const MAX_NESTING_DEPTH = 1024;

/**
 * Parse HTML or XML, refusing documents nested too deeply to query safely.
 * cheerio 1.2.0 needs domutils 3, whose searches take quadratic time or overflow
 * the call stack on such input and which has no patched 3.x release.
 */
export function loadDocument(source: string, options?: Parameters<typeof cheerio.load>[1]): cheerio.CheerioAPI {
  const $ = cheerio.load(source, options);
  let level: unknown[] = $.root().get();
  for (let depth = 0; level.length > 0; depth++) {
    if (depth > MAX_NESTING_DEPTH) {
      throw new Error(`Document is nested more than ${MAX_NESTING_DEPTH} levels deep.`);
    }
    level = level.flatMap((node) => (node as { children?: unknown[] }).children ?? []);
  }
  return $;
}
