import { describe, it, expect, afterEach, vi } from 'vitest';
import { writeFile, mkdtemp, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { handleReplay } from '../../src/commands/replay';
import { createTempGitRepo, TempRepo } from '../helpers/git-test-utils';
import { getCommitCount, gitExec } from '../../src/core/git';

describe('replay command', () => {
  let repo: TempRepo;
  let tmpDir: string;
  const originalCwd = process.cwd();

  afterEach(async () => {
    process.chdir(originalCwd);
    if (repo) await repo.cleanup();
    if (tmpDir) await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  });

  function makeCommitsFile(commits: { date: string; author?: string; message: string }[]): string {
    return commits
      .map((c, i) => {
        const sha = `${'abcdef0123456789'.repeat(3).slice(0, 39)}${i}`;
        if (c.author) {
          return `${sha} | ${c.date} | ${c.author} | ${c.message}`;
        }
        return `${sha} | ${c.date} | ${c.message}`;
      })
      .join('\n');
  }

  async function setupRepoAndCommitsFile(
    commitData: { date: string; author?: string; message: string }[]
  ): Promise<string> {
    repo = await createTempGitRepo();
    await gitExec(['commit', '--allow-empty', '-m', 'initial'], { cwd: repo.path });
    process.chdir(repo.path);

    // Write commits file OUTSIDE the repo to avoid uncommitted changes detection
    tmpDir = await mkdtemp(join(tmpdir(), 'git-greener-commits-'));
    const commitsFile = join(tmpDir, 'commits.txt');
    await writeFile(commitsFile, makeCommitsFile(commitData));
    return commitsFile;
  }

  it('dry-run by default — does not create commits', async () => {
    const commitsFile = await setupRepoAndCommitsFile([
      { date: '2024-01-01T10:00:00-06:00', message: 'first' },
      { date: '2024-01-02T10:00:00-06:00', message: 'second' },
    ]);

    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    await handleReplay(commitsFile, {
      execute: false,
      redact: false,
      batch: false,
      yes: false,
    });

    expect(await getCommitCount(repo.path)).toBe(1);
    consoleSpy.mockRestore();
  });

  it('--execute replays commits with --yes', async () => {
    const commitsFile = await setupRepoAndCommitsFile([
      { date: '2024-01-01T10:00:00-06:00', message: 'first' },
      { date: '2024-01-02T10:00:00-06:00', message: 'second' },
      { date: '2024-01-03T10:00:00-06:00', message: 'third' },
    ]);

    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    await handleReplay(commitsFile, {
      execute: true,
      redact: false,
      batch: false,
      yes: true,
    });

    expect(await getCommitCount(repo.path)).toBe(4);
    consoleSpy.mockRestore();
  });

  it('--redact replaces commit messages', async () => {
    const commitsFile = await setupRepoAndCommitsFile([
      { date: '2024-01-01T10:00:00-06:00', message: 'secret feature' },
    ]);

    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    await handleReplay(commitsFile, {
      execute: true,
      redact: true,
      batch: false,
      yes: true,
    });

    const log = await gitExec(['log', '--oneline', '-1'], { cwd: repo.path });
    expect(log).toContain('work commit 1');
    expect(log).not.toContain('secret feature');
    consoleSpy.mockRestore();
  });

  it('filters by author', async () => {
    const commitsFile = await setupRepoAndCommitsFile([
      { date: '2024-01-01T10:00:00-06:00', author: 'alice@work.com', message: 'alice commit' },
      { date: '2024-01-02T10:00:00-06:00', author: 'bob@work.com', message: 'bob commit' },
      { date: '2024-01-03T10:00:00-06:00', author: 'alice@work.com', message: 'alice again' },
    ]);

    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    await handleReplay(commitsFile, {
      execute: true,
      redact: false,
      batch: false,
      yes: true,
      author: 'alice@work.com',
    });

    expect(await getCommitCount(repo.path)).toBe(3);
    consoleSpy.mockRestore();
  });

  it('filters by date range', async () => {
    const commitsFile = await setupRepoAndCommitsFile([
      { date: '2024-01-01T10:00:00-06:00', message: 'jan' },
      { date: '2024-06-01T10:00:00-06:00', message: 'jun' },
      { date: '2024-12-01T10:00:00-06:00', message: 'dec' },
    ]);

    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    await handleReplay(commitsFile, {
      execute: true,
      redact: false,
      batch: false,
      yes: true,
      since: '2024-03-01',
      until: '2024-09-01',
    });

    expect(await getCommitCount(repo.path)).toBe(2);
    consoleSpy.mockRestore();
  });
});
