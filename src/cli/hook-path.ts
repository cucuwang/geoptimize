import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

/**
 * Path Git actually runs for the pre-commit hook. `--git-path` resolves the
 * common hooks directory from a linked worktree and honours core.hooksPath,
 * whereas `--git-dir` points at the per-worktree directory Git never reads.
 */
export function findPreCommitHookPath(cwd: string = process.cwd()): string | null {
  try {
    const path = execFileSync('git', ['rev-parse', '--git-path', 'hooks/pre-commit'], {
      cwd,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return path ? resolve(cwd, path) : null;
  } catch {
    return null;
  }
}

/** Strict 0-100 integer; rejects inputs parseInt would truncate such as 1e2, 60abc or 50.9. */
export function parseMinScore(raw: string): number | null {
  if (!/^\d{1,3}$/.test(raw.trim())) return null;
  const value = Number(raw.trim());
  return value <= 100 ? value : null;
}
