import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let dir: string;

// The draft sorts first so it would also become the site name and description.
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'geo-generate-'));
  await writeFile(join(dir, 'a-draft.md'), '---\ntitle: SECRET Launch\ndraft: true\n---\n# SECRET Launch\n\nSECRET body.\n');
});

afterEach(async () => {
  vi.restoreAllMocks();
  await rm(dir, { recursive: true, force: true });
});

async function runGenerate(args: string[], done: string) {
  vi.resetModules();
  const previousArgv = process.argv;
  const stdout: string[] = [];
  const stderr: string[] = [];
  vi.spyOn(console, 'log').mockImplementation((...parts) => { stdout.push(parts.join(' ')); });
  vi.spyOn(console, 'error').mockImplementation((...parts) => { stderr.push(parts.join(' ')); });
  const exit = vi.spyOn(process, 'exit').mockImplementation((() => { throw new Error('Intercepted CLI exit'); }) as never);
  process.argv = [process.execPath, 'geoptimize', 'generate', dir, ...args];
  try {
    await import('../index.js').catch(() => {});
    await vi.waitFor(() => expect([...stdout, ...stderr].join('\n')).toContain(done));
  } finally {
    process.argv = previousArgv;
  }
  return { stdout: stdout.join('\n'), stderr: stderr.join('\n'), exit };
}

it('writes artifacts without the draft title or text', async () => {
  await writeFile(join(dir, 'z-public.md'), '# Public\n\nPublic body.\n');
  const { stderr } = await runGenerate([], 'robots.txt suggestions');
  expect(stderr).toContain('Left 1 draft');
  for (const name of ['llms.txt', 'llms-full.txt']) {
    const text = await readFile(join(dir, name), 'utf8');
    expect(text).toContain('Public');
    expect(text).not.toContain('SECRET');
  }
});

it.each(['--json', '--dry-run'])('%s output has no draft content', async (flag) => {
  await writeFile(join(dir, 'z-public.md'), '# Public\n\nPublic body.\n');
  const { stdout } = await runGenerate([flag], 'GPTBot');
  expect(stdout).toContain('Public');
  expect(stdout).not.toContain('SECRET');
  if (flag === '--json') expect(() => JSON.parse(stdout)).not.toThrow();
});

it('fails without writing files when every page is a draft', async () => {
  const { exit } = await runGenerate([], 'No artifacts generated');
  expect(exit).toHaveBeenCalledWith(1);
  expect(existsSync(join(dir, 'llms.txt'))).toBe(false);
});

it('names the earlier files that remain when every page becomes a draft', async () => {
  await writeFile(join(dir, 'llms.txt'), 'SECRET');
  const { stderr, exit } = await runGenerate([], 'Existing files were not updated');
  expect(exit).toHaveBeenCalledWith(1);
  expect(stderr).toContain(join(dir, 'llms.txt'));
  expect(stderr).not.toContain('llms-full.txt');
});

it('empties an earlier schema file when no schemas remain', async () => {
  const draft = join(dir, 'a-draft.md');
  await writeFile(join(dir, 'z-public.md'), '# Public\n\nPublic body.\n');
  await writeFile(draft, '# Page\n\n[SECRET one](/a) [SECRET two](/b)\n');
  await runGenerate([], 'robots.txt suggestions');
  const schemas = join(dir, '_geo', 'generated-schemas.json');
  expect(await readFile(schemas, 'utf8')).toContain('SECRET');

  await writeFile(draft, '---\ndraft: true\n---\n[SECRET one](/a) [SECRET two](/b)\n');
  await runGenerate([], 'robots.txt suggestions');
  expect(JSON.parse(await readFile(schemas, 'utf8'))).toEqual([]);
});
