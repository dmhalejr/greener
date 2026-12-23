import { chmod, writeFile } from 'fs/promises';
import { ExtractOptions } from '../types';
import { extractLog, isGitRepo } from '../core/git';
import { sortChronologically } from '../core/parser';
import { resolvePath } from '../utils';
import { info, success, error, warn } from '../ui/format';

export async function handleExtract(repos: string[], options: ExtractOptions): Promise<void> {
  if (repos.length === 0) {
    error('No repository paths provided.');
    process.exit(1);
  }

  const allLines: string[] = [];

  for (const repoPath of repos) {
    const resolved = resolvePath(repoPath);

    if (!(await isGitRepo(resolved))) {
      error(`Not a git repository: ${resolved}`);
      process.exit(1);
    }

    info(`Extracting commits from ${resolved}...`);

    const output = await extractLog(resolved, {
      author: options.author,
      since: options.since,
      until: options.until,
      branches: options.branches,
    });

    if (output.trim()) {
      allLines.push(...output.trim().split('\n'));
    }
  }

  if (allLines.length === 0) {
    warn('No commits found matching the specified criteria.');
    return;
  }

  // Parse lines into commits for sorting across multiple repos
  const commits = allLines.map((line) => {
    const parts = line.split('|').map((v) => v.trim());
    return {
      sha: parts[0],
      date: parts[1],
      author: parts[2],
      message: parts.slice(3).join('|').trim(),
    };
  });

  // Sort newest-first for output (matches git log default)
  const sorted = sortChronologically(commits).reverse();

  const formatted = sorted
    .map((c) => `${c.sha} | ${c.date} | ${c.author} | ${c.message}`)
    .join('\n');

  if (options.out) {
    const outPath = resolvePath(options.out);
    // Owner-only: the file holds private commit subjects and author emails. `mode` applies only
    // when the file is created, so chmod covers overwriting an existing one.
    await writeFile(outPath, formatted + '\n', { encoding: 'utf8', mode: 0o600 });
    await chmod(outPath, 0o600);
    success(`Extracted ${sorted.length} commits to ${outPath}`);
  } else {
    process.stdout.write(formatted + '\n');
  }
}
