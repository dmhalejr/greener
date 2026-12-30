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
          return `${sha} | ${c.date} | ${c.author} | ${c.message}`.trim();
        }
        return `${sha} | ${c.date} | ${c.message}`;
      })
      .join('\n');
  }

  async function setupRepoAndCommitsFile(
    commitData: { date: string; author?: string; message: string }[],
    options: { emptyRepo?: boolean } = {}
  ): Promise<string> {
    repo = await createTempGitRepo();
    if (!options.emptyRepo) {
      await gitExec(['commit', '--allow-empty', '-m', 'initial'], { cwd: repo.path });
    }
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

  describe('repo states and edge cases', () => {
    const THREE = [
      { date: '2024-01-01T10:00:00-06:00', message: 'first' },
      { date: '2024-01-02T10:00:00-06:00', message: 'second' },
      { date: '2024-01-03T10:00:00-06:00', message: 'third' },
    ];
    const run = { execute: true, redact: false, yes: true };

    function silence() {
      const spies = [
        vi.spyOn(console, 'log').mockImplementation(() => {}),
        vi.spyOn(console, 'error').mockImplementation(() => {}),
      ];
      return () => spies.forEach((s) => s.mockRestore());
    }

    async function subjects(): Promise<string[]> {
      const log = await gitExec(['log', '--pretty=format:%s'], { cwd: repo.path });
      return log.split('\n');
    }

    for (const batch of [false, true]) {
      const mode = batch ? 'batch' : 'sequential';

      it(`replays into a repo with no commits (${mode})`, async () => {
        const commitsFile = await setupRepoAndCommitsFile(THREE, { emptyRepo: true });
        const restore = silence();

        await handleReplay(commitsFile, { ...run, batch });

        restore();
        expect(await subjects()).toEqual(['third', 'second', 'first']);
        expect((await gitExec(['status', '--porcelain'], { cwd: repo.path })).trim()).toBe('');
      });

      it(`replays on top of existing commits (${mode})`, async () => {
        const commitsFile = await setupRepoAndCommitsFile(THREE);
        const restore = silence();

        await handleReplay(commitsFile, { ...run, batch });

        restore();
        expect(await subjects()).toEqual(['third', 'second', 'first', 'initial']);
      });

      it(`replays a commit with an empty message (${mode})`, async () => {
        const commitsFile = await setupRepoAndCommitsFile([
          { date: '2024-01-01T10:00:00-06:00', author: 'a@example.com', message: 'first' },
          { date: '2024-01-02T10:00:00-06:00', author: 'a@example.com', message: '' },
          { date: '2024-01-03T10:00:00-06:00', author: 'a@example.com', message: 'third' },
        ]);
        const restore = silence();

        await handleReplay(commitsFile, { ...run, batch });

        restore();
        expect(await subjects()).toEqual(['third', '', 'first', 'initial']);
      });
    }

    async function backupBranches(): Promise<string[]> {
      const out = await gitExec(['branch', '--list', 'backup-before-greener-*'], {
        cwd: repo.path,
      });
      return out.split('\n').filter((l) => l.trim());
    }

    it('creates one backup branch pointing at the pre-replay tip', async () => {
      const commitsFile = await setupRepoAndCommitsFile(THREE);
      const tip = (await gitExec(['rev-parse', 'HEAD'], { cwd: repo.path })).trim();
      const restore = silence();

      await handleReplay(commitsFile, { ...run, batch: false });

      restore();
      const backups = await backupBranches();
      expect(backups).toHaveLength(1);
      const backupTip = await gitExec(['rev-parse', backups[0].trim()], { cwd: repo.path });
      expect(backupTip.trim()).toBe(tip);
    });

    it('creates no backup branch in a repo with no commits', async () => {
      const commitsFile = await setupRepoAndCommitsFile(THREE, { emptyRepo: true });
      const restore = silence();

      await handleReplay(commitsFile, { ...run, batch: false });

      restore();
      expect(await backupBranches()).toHaveLength(0);
    });

    it('keeps existing files intact after a batch replay', async () => {
      const commitsFile = await setupRepoAndCommitsFile(THREE);
      await writeFile(join(repo.path, 'README.md'), 'hello');
      await gitExec(['add', 'README.md'], { cwd: repo.path });
      await gitExec(['commit', '-m', 'add readme'], { cwd: repo.path });
      const restore = silence();

      await handleReplay(commitsFile, { ...run, batch: true });

      restore();
      expect((await gitExec(['status', '--porcelain'], { cwd: repo.path })).trim()).toBe('');
      expect(await gitExec(['show', 'HEAD:README.md'], { cwd: repo.path })).toBe('hello');
    });

    async function expectExit(options: Parameters<typeof handleReplay>[1], commitsFile: string) {
      const restore = silence();
      const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => {
        throw new Error('process.exit');
      });
      const before = await getCommitCount(repo.path);

      await expect(handleReplay(commitsFile, options)).rejects.toThrow('process.exit');

      expect(await getCommitCount(repo.path)).toBe(before);
      exitSpy.mockRestore();
      restore();
    }

    it('rejects an unparseable --since instead of ignoring it', async () => {
      const commitsFile = await setupRepoAndCommitsFile(THREE);
      await expectExit({ ...run, batch: false, since: 'garbage' }, commitsFile);
    });

    it('rejects an unparseable --until instead of ignoring it', async () => {
      const commitsFile = await setupRepoAndCommitsFile(THREE);
      await expectExit({ ...run, batch: false, until: 'garbage' }, commitsFile);
    });

    it('refuses to replay on a detached HEAD', async () => {
      const commitsFile = await setupRepoAndCommitsFile(THREE);
      await gitExec(['checkout', '--detach'], { cwd: repo.path });
      await expectExit({ ...run, batch: true }, commitsFile);
    });
  });
});
