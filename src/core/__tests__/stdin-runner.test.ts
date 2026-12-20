import { afterEach, describe, expect, it } from 'vitest';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runWithStdin } from '../stdin-runner.js';

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('runWithStdin', () => {
  it('rejects instead of crashing when the CLI closes stdin before reading the prompt', async () => {
    const root = mkdtempSync(join(tmpdir(), 'geoptimize-epipe-'));
    roots.push(root);
    const cli = join(root, 'closes-stdin');
    // Close stdin at once and stay alive, so a write larger than the pipe buffer hits EPIPE.
    writeFileSync(cli, '#!/bin/sh\nexec 0<&-\nsleep 1\nexit 1\n');
    chmodSync(cli, 0o755);

    await expect(runWithStdin(cli, 'x'.repeat(1024 * 1024), 10_000)).rejects.toThrow(/EPIPE|exited with code/);
  });
});
