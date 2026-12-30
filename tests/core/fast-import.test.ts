import { describe, it, expect, afterEach } from 'vitest';
import { generateFastImportStream, runFastImport } from '../../src/core/fast-import';
import { getCommitCount, gitExec } from '../../src/core/git';
import { createTempGitRepo, TempRepo } from '../helpers/git-test-utils';
import { Commit } from '../../src/types';

describe('generateFastImportStream', () => {
  const commits: Commit[] = [
    { sha: 'aaa', date: '2024-01-01T10:00:00-06:00', message: 'first commit' },
    { sha: 'bbb', date: '2024-01-02T14:30:00-06:00', message: 'second commit' },
    { sha: 'ccc', date: '2024-01-03T09:15:00+05:30', message: 'third commit' },
  ];

  it('generates valid fast-import format', () => {
    const stream = generateFastImportStream(commits, 'Test User', 'test@example.com', 'main');

    expect(stream).toContain('commit refs/heads/main');
    expect(stream).toContain('mark :1');
    expect(stream).toContain('mark :2');
    expect(stream).toContain('mark :3');
    expect(stream).toContain('author Test User <test@example.com>');
    expect(stream).toContain('committer Test User <test@example.com>');
    expect(stream).toContain('data 13');
    expect(stream).toContain('first commit');
    expect(stream).toContain('from :1');
    expect(stream).toContain('from :2');
    expect(stream).toContain('done');
  });

  it('first commit has no from line', () => {
    const stream = generateFastImportStream(commits, 'Test User', 'test@example.com', 'main');
    const lines = stream.split('\n');

    // Between mark :1 and mark :2, there should be no 'from' line
    const mark1Idx = lines.indexOf('mark :1');
    const mark2Idx = lines.indexOf('mark :2');
    const sectionBetween = lines.slice(mark1Idx, mark2Idx);
    expect(sectionBetween.some((l) => l.startsWith('from'))).toBe(false);
  });

  it('handles timezone conversion', () => {
    const stream = generateFastImportStream(
      [{ sha: 'aaa', date: '2024-01-01T10:00:00-06:00', message: 'test' }],
      'Test',
      'test@test.com',
      'main'
    );
    expect(stream).toContain('-0600');
  });

  it('handles positive timezone offset', () => {
    const stream = generateFastImportStream(
      [{ sha: 'aaa', date: '2024-01-03T09:15:00+05:30', message: 'test' }],
      'Test',
      'test@test.com',
      'main'
    );
    expect(stream).toContain('+0530');
  });
});

describe('runFastImport', () => {
  let repo: TempRepo;
  const originalCwd = process.cwd();

  afterEach(async () => {
    process.chdir(originalCwd);
    if (repo) await repo.cleanup();
  });

  it('creates commits via fast-import', async () => {
    repo = await createTempGitRepo();
    process.chdir(repo.path);

    const commits: Commit[] = [
      { sha: 'aaa', date: '2024-01-01T10:00:00-06:00', message: 'first' },
      { sha: 'bbb', date: '2024-01-02T14:30:00-06:00', message: 'second' },
      { sha: 'ccc', date: '2024-01-03T09:15:00-06:00', message: 'third' },
    ];

    const branch = 'main';
    const stream = generateFastImportStream(commits, 'Test User', 'test@example.com', branch);
    await runFastImport(stream);

    // Checkout the branch created by fast-import
    await gitExec(['checkout', branch], { cwd: repo.path });

    const count = await getCommitCount(repo.path);
    expect(count).toBe(3);

    // Verify commit messages
    const log = await gitExec(['log', '--oneline'], { cwd: repo.path });
    expect(log).toContain('first');
    expect(log).toContain('second');
    expect(log).toContain('third');
  });

  it('appends to a branch that already has commits', async () => {
    repo = await createTempGitRepo();
    process.chdir(repo.path);
    await gitExec(['commit', '--allow-empty', '-m', 'existing'], { cwd: repo.path });
    const branch = (await gitExec(['symbolic-ref', '--short', 'HEAD'], { cwd: repo.path })).trim();

    const commits: Commit[] = [
      { sha: 'aaa', date: '2024-01-01T10:00:00-06:00', message: 'first' },
      { sha: 'bbb', date: '2024-01-02T14:30:00-06:00', message: 'second' },
    ];
    await runFastImport(
      generateFastImportStream(commits, 'Test User', 'test@example.com', branch, true)
    );

    const log = await gitExec(['log', '--pretty=format:%s'], { cwd: repo.path });
    expect(log.split('\n')).toEqual(['second', 'first', 'existing']);
  });

  it('preserves multi-byte and empty commit messages', async () => {
    repo = await createTempGitRepo();
    process.chdir(repo.path);
    const branch = (await gitExec(['symbolic-ref', '--short', 'HEAD'], { cwd: repo.path })).trim();

    const commits: Commit[] = [
      { sha: 'aaa', date: '2024-01-01T10:00:00-06:00', message: 'añadir café ☕ 日本語' },
      { sha: 'bbb', date: '2024-01-02T10:00:00-06:00', message: '' },
      { sha: 'ccc', date: '2024-01-03T10:00:00-06:00', message: 'after' },
    ];
    await runFastImport(generateFastImportStream(commits, 'Test User', 'test@example.com', branch));

    const log = await gitExec(['log', '--pretty=format:%s'], { cwd: repo.path });
    expect(log.split('\n')).toEqual(['after', '', 'añadir café ☕ 日本語']);
  });
});
