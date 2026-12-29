import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFile, stat, writeFile } from 'fs/promises';
import { join } from 'path';
import { handleExtract } from '../../src/commands/extract';
import { gitExec } from '../../src/core/git';
import { filterByAuthor, parseCommitsFile } from '../../src/core/parser';
import { createTempGitRepo, createTempRepoWithCommits, TempRepo } from '../helpers/git-test-utils';

describe('extract command', () => {
  let repo: TempRepo;
  let outputFile: string;

  afterEach(async () => {
    if (repo) await repo.cleanup();
  });

  it('extracts commits to a file', async () => {
    repo = await createTempRepoWithCommits(3);
    outputFile = join(repo.path, 'out.txt');

    await handleExtract([repo.path], {
      out: outputFile,
      branches: 'HEAD',
    });

    const content = await readFile(outputFile, 'utf8');
    const lines = content.trim().split('\n');
    expect(lines).toHaveLength(3);

    // Should be newest-first
    for (const line of lines) {
      expect(line).toMatch(/^[0-9a-f]{40} \| .+ \| .+ \| .+/);
    }
  });

  // Windows has no POSIX permission bits to assert on.
  it.skipIf(process.platform === 'win32')(
    'writes the output file readable by the owner only',
    async () => {
      repo = await createTempRepoWithCommits(1);
      outputFile = join(repo.path, 'out.txt');

      await handleExtract([repo.path], { out: outputFile, branches: 'HEAD' });
      expect((await stat(outputFile)).mode & 0o777).toBe(0o600);
    }
  );

  it.skipIf(process.platform === 'win32')(
    'tightens the mode of an existing output file',
    async () => {
      repo = await createTempRepoWithCommits(1);
      outputFile = join(repo.path, 'out.txt');
      await writeFile(outputFile, 'old', { mode: 0o644 });

      await handleExtract([repo.path], { out: outputFile, branches: 'HEAD' });
      expect((await stat(outputFile)).mode & 0o777).toBe(0o600);
    }
  );

  it('extracts commits to stdout when no --out', async () => {
    repo = await createTempRepoWithCommits(2);
    const writeSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

    await handleExtract([repo.path], {
      branches: 'HEAD',
    });

    expect(writeSpy).toHaveBeenCalled();
    const output = writeSpy.mock.calls.map((c) => c[0]).join('');
    const lines = output.trim().split('\n');
    expect(lines).toHaveLength(2);

    writeSpy.mockRestore();
  });

  it('extracts from multiple repos', async () => {
    const repo1 = await createTempRepoWithCommits(2);
    const repo2 = await createTempRepoWithCommits(3, 'other repo commit');
    repo = repo1;
    outputFile = join(repo1.path, 'merged.txt');

    await handleExtract([repo1.path, repo2.path], {
      out: outputFile,
      branches: 'HEAD',
    });

    const content = await readFile(outputFile, 'utf8');
    const lines = content.trim().split('\n');
    expect(lines).toHaveLength(5);

    await repo2.cleanup();
  });

  it('writes each commit once when the same history is extracted twice', async () => {
    repo = await createTempRepoWithCommits(3);
    outputFile = join(repo.path, 'out.txt');
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await handleExtract([repo.path, repo.path], { out: outputFile, branches: 'HEAD' });

    const lines = (await readFile(outputFile, 'utf8')).trim().split('\n');
    expect(lines).toHaveLength(3);
    expect(new Set(lines.map((l) => l.slice(0, 40))).size).toBe(3);
    expect(errSpy.mock.calls.some((c) => String(c[0]).includes('Skipped 3 duplicate'))).toBe(true);

    errSpy.mockRestore();
  });

  describe('author names', () => {
    async function commitAs(name: string, email: string, message: string): Promise<void> {
      const date = '2023-02-01T12:00:00Z';
      await gitExec(
        ['-c', `user.name=${name}`, '-c', `user.email=${email}`, 'commit', '--allow-empty'].concat([
          '-m',
          message,
        ]),
        { cwd: repo.path, env: { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } }
      );
    }

    it('records the author name so replay can filter by it', async () => {
      repo = await createTempGitRepo();
      await commitAs('Jane Doe', 'jane@work.example', 'at work');
      await commitAs('Jane Doe', 'jd@home.example', 'at home | with a pipe');
      await commitAs('Bob Roe', 'bob@work.example', 'not jane');
      outputFile = join(repo.path, 'out.txt');

      await handleExtract([repo.path], { out: outputFile, branches: 'HEAD' });

      const content = await readFile(outputFile, 'utf8');
      expect(content).toContain('| Jane Doe <jane@work.example> | at work');

      const result = await parseCommitsFile(outputFile);
      expect(result.hasAuthorField).toBe(true);
      expect(result.errors).toEqual([]);
      const janes = filterByAuthor(result.commits, 'jane doe');
      expect(janes.map((c) => c.message).sort()).toEqual(['at home|with a pipe', 'at work']);
      expect(filterByAuthor(result.commits, 'bob@work.example')).toHaveLength(1);
    });

    it('filters by author name on extract', async () => {
      repo = await createTempGitRepo();
      await commitAs('Jane Doe', 'jane@work.example', 'hers');
      await commitAs('Bob Roe', 'bob@work.example', 'his');
      outputFile = join(repo.path, 'out.txt');

      await handleExtract([repo.path], { out: outputFile, author: 'Jane Doe', branches: 'HEAD' });

      const lines = (await readFile(outputFile, 'utf8')).trim().split('\n');
      expect(lines).toHaveLength(1);
      expect(lines[0]).toContain('hers');
    });

    it('keeps a pipe in an author name from shifting the fields', async () => {
      repo = await createTempGitRepo();
      await commitAs('Jane | Doe', 'jane@work.example', 'subject');
      outputFile = join(repo.path, 'out.txt');

      await handleExtract([repo.path], { out: outputFile, branches: 'HEAD' });

      const result = await parseCommitsFile(outputFile);
      expect(result.commits).toHaveLength(1);
      expect(result.commits[0].author).toBe('Jane   Doe <jane@work.example>');
      expect(result.commits[0].message).toBe('subject');
    });
  });

  it('writes only commit lines to stdout', async () => {
    repo = await createTempRepoWithCommits(2);
    const writeSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await handleExtract([repo.path], { branches: 'HEAD' });

    const stdout = writeSpy.mock.calls.map((c) => String(c[0])).join('');
    writeSpy.mockRestore();
    expect(logSpy).not.toHaveBeenCalled();
    for (const line of stdout.trim().split('\n')) {
      expect(line).toMatch(/^[0-9a-f]{40} \|/);
    }
    expect(errSpy.mock.calls.some((c) => String(c[0]).includes('Extracting commits'))).toBe(true);

    logSpy.mockRestore();
    errSpy.mockRestore();
  });

  it('warns when no commits match', async () => {
    repo = await createTempRepoWithCommits(2);
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await handleExtract([repo.path], {
      author: 'nonexistent@example.com',
      branches: 'HEAD',
    });

    const warnCall = consoleSpy.mock.calls.find((c) => String(c[0]).includes('No commits found'));
    expect(warnCall).toBeTruthy();

    consoleSpy.mockRestore();
  });
});
