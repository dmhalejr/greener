import { describe, it, expect, afterEach } from 'vitest';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { join } from 'path';
import { version } from '../package.json';
import { createTempRepoWithCommits, TempRepo } from './helpers/git-test-utils';

const execFileAsync = promisify(execFile);
const ROOT = join(__dirname, '..');

// Runs the real entry point in a child process, the way a user would.
async function runCli(args: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execFileAsync(
      process.execPath,
      ['--import', 'tsx', join(ROOT, 'src', 'cli.ts'), ...args],
      { cwd: ROOT, env: { ...process.env, NO_COLOR: '1' } }
    );
    return { code: 0, stdout, stderr };
  } catch (e) {
    const err = e as { code: number; stdout: string; stderr: string };
    return { code: err.code, stdout: err.stdout, stderr: err.stderr };
  }
}

describe('cli', () => {
  let repo: TempRepo;

  afterEach(async () => {
    if (repo) await repo.cleanup();
  });

  it('--version matches package.json', async () => {
    const result = await runCli(['--version']);
    expect(result.code).toBe(0);
    expect(result.stdout.trim()).toBe(version);
  });

  it('reports a git failure as one error line, not a stack trace', async () => {
    repo = await createTempRepoWithCommits(1);

    const result = await runCli(['extract', repo.path, '--branches', 'no-such-branch']);

    expect(result.code).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('error git log failed');
    expect(result.stderr).toContain('no-such-branch');
    expect(result.stderr).not.toMatch(/^\s+at /m);
  });

  it('reports a rejected --branches value as one error line', async () => {
    repo = await createTempRepoWithCommits(1);

    const result = await runCli(['extract', repo.path, '--branches=--all']);

    expect(result.code).toBe(1);
    expect(result.stderr).toContain('Invalid branch/ref value');
    expect(result.stderr).not.toMatch(/^\s+at /m);
  });
});
