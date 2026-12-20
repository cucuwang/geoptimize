import { spawn } from 'node:child_process';

/** Runs a CLI with the prompt on stdin. Internal: not re-exported from the package entry. */
export function runWithStdin(cmd: string, input: string, timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, [], {
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: timeoutMs,
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d: Buffer) => { stdout += d.toString(); });
    child.stderr.on('data', (d: Buffer) => { stderr += d.toString(); });
    child.on('close', (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(`${cmd} exited with code ${code}: ${stderr.slice(0, 200)}`));
    });
    child.on('error', reject);
    // A CLI that exits before reading stdin makes the write fail with EPIPE;
    // without a listener that error crashes the whole process.
    child.stdin.on('error', reject);
    child.stdin.write(input);
    child.stdin.end();
  });
}
