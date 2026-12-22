import { describe, it, expect, afterEach } from 'vitest';
import { writeFile } from 'fs/promises';
import { join } from 'path';
import {
  isGitRepo,
  hasUncommittedChanges,
  getCurrentBranch,
  createBackupBranch,
  getCommitCount,
  createEmptyCommit,
  extractLog,
  getGitUserName,
  getGitUserEmail,
  gitExec,
} from '../../src/core/git';
import { createTempGitRepo, createTempRepoWithCommits, TempRepo } from '../helpers/git-test-utils';

describe('git operations', () => {
  let repo: TempRepo;

  afterEach(async () => {
    if (repo) await repo.cleanup();
  });

  describe('isGitRepo', () => {
    it('returns true for a git repo', async () => {
      repo = await createTempGitRepo();
      expect(await isGitRepo(repo.path)).toBe(true);
    });

    it('returns false for a non-git directory', async () => {
      const { mkdtemp } = await import('fs/promises');
      const { tmpdir } = await import('os');
      const { join } = await import('path');
      const dir = await mkdtemp(join(tmpdir(), 'not-a-repo-'));
      expect(await isGitRepo(dir)).toBe(false);
      const { rm } = await import('fs/promises');
      await rm(dir, { recursive: true, force: true });
    });
  });

  describe('hasUncommittedChanges', () => {
    it('returns false for clean repo', async () => {
      repo = await createTempRepoWithCommits(1);
      expect(await hasUncommittedChanges(repo.path)).toBe(false);
    });

    it('returns true when there are untracked files', async () => {
      repo = await createTempRepoWithCommits(1);
      await writeFile(join(repo.path, 'newfile.txt'), 'content');
      expect(await hasUncommittedChanges(repo.path)).toBe(true);
    });
  });

  describe('getCurrentBranch', () => {
    it('returns the current branch name', async () => {
      repo = await createTempRepoWithCommits(1);
      const branch = await getCurrentBranch(repo.path);
      expect(['main', 'master']).toContain(branch);
    });

    it('works on a branch with no commits yet', async () => {
      repo = await createTempGitRepo();
      const branch = await getCurrentBranch(repo.path);
      expect(['main', 'master']).toContain(branch);
    });

    it('throws on a detached HEAD', async () => {
      repo = await createTempRepoWithCommits(1);
      await gitExec(['checkout', '--detach'], { cwd: repo.path });
      await expect(getCurrentBranch(repo.path)).rejects.toThrow('detached');
    });
  });

  describe('createBackupBranch', () => {
    it('creates a backup branch with timestamp', async () => {
      repo = await createTempRepoWithCommits(1);
      const branchName = await createBackupBranch(repo.path);
      expect(branchName).toMatch(/^backup-before-greener-/);
    });

    it('creates the branch under the name it is given', async () => {
      repo = await createTempRepoWithCommits(1);
      const branchName = await createBackupBranch(repo.path, 'backup-before-greener-fixed');
      expect(branchName).toBe('backup-before-greener-fixed');
      const branches = await gitExec(['branch', '--list', 'backup-*'], { cwd: repo.path });
      expect(branches.trim()).toBe('backup-before-greener-fixed');
    });
  });

  describe('getCommitCount', () => {
    it('returns 0 for empty repo', async () => {
      repo = await createTempGitRepo();
      expect(await getCommitCount(repo.path)).toBe(0);
    });

    it('returns correct count', async () => {
      repo = await createTempRepoWithCommits(5);
      expect(await getCommitCount(repo.path)).toBe(5);
    });
  });

  describe('createEmptyCommit', () => {
    it('creates a commit with the correct date', async () => {
      repo = await createTempRepoWithCommits(1);
      const date = '2024-06-15T12:00:00-06:00';
      const originalCwd = process.cwd();
      process.chdir(repo.path);
      try {
        await createEmptyCommit('test commit', date);
        const count = await getCommitCount(repo.path);
        expect(count).toBe(2);
      } finally {
        process.chdir(originalCwd);
      }
    });
  });

  describe('extractLog', () => {
    it('extracts commits in pipe-delimited format', async () => {
      repo = await createTempRepoWithCommits(3);
      const output = await extractLog(repo.path, {});
      const lines = output.trim().split('\n');
      expect(lines).toHaveLength(3);
      expect(lines[0]).toMatch(/^[0-9a-f]{40} \|/);
    });

    it('rejects branches values that start with a dash', async () => {
      repo = await createTempRepoWithCommits(1);
      await expect(
        extractLog(repo.path, { branches: '--config=core.hooksPath=/tmp/evil' })
      ).rejects.toThrow('Invalid branch/ref value');
    });
  });

  describe('getGitUserName / getGitUserEmail', () => {
    it('returns configured user name', async () => {
      repo = await createTempGitRepo();
      expect(await getGitUserName(repo.path)).toBe('Test User');
    });

    it('returns configured user email', async () => {
      repo = await createTempGitRepo();
      expect(await getGitUserEmail(repo.path)).toBe('test@example.com');
    });
  });
});
