import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFile, stat, writeFile } from 'fs/promises';
import { join } from 'path';
import { handleExtract } from '../../src/commands/extract';
import { createTempRepoWithCommits, TempRepo } from '../helpers/git-test-utils';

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
    const repo2 = await createTempRepoWithCommits(3);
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
