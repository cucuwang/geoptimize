import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { GenerateOutput } from './types.js';

const LLMS_TXT = 'llms.txt';
const LLMS_FULL_TXT = 'llms-full.txt';
const SCHEMAS = join('_geo', 'generated-schemas.json');

/** Write the generated files, emptying a schema file left by an earlier run when there are no schemas now. */
export async function writeArtifacts(outDir: string, output: GenerateOutput): Promise<void> {
  await writeFile(join(outDir, LLMS_TXT), output.llmsTxt, 'utf-8');
  await writeFile(join(outDir, LLMS_FULL_TXT), output.llmsFullTxt, 'utf-8');
  const schemas = join(outDir, SCHEMAS);
  if (output.jsonLd.length > 0 || existsSync(schemas)) {
    await mkdir(dirname(schemas), { recursive: true });
    await writeFile(schemas, JSON.stringify(output.jsonLd, null, 2), 'utf-8');
  }
}

/** Warning for when nothing is written but files from an earlier run remain; null when there are none. */
export function staleArtifactsWarning(outDir: string): string | null {
  const stale = [LLMS_TXT, LLMS_FULL_TXT, SCHEMAS].map((name) => join(outDir, name)).filter((path) => existsSync(path));
  if (stale.length === 0) return null;
  return `Existing files were not updated and may still contain unpublished pages. Review or delete them: ${stale.join(', ')}`;
}
