import { chmod, writeFile } from 'fs/promises';
import { Commit, ExtractOptions } from '../types';
import { extractLog, isGitRepo } from '../core/git';
import { sortChronologically } from '../core/parser';
import { resolvePath } from '../utils';
import { info, success, error, warn } from '../ui/format';

// One `git log` line: sha | date | Name <email> | subject. The author is matched up to its
// closing "<email>" rather than by splitting on "|", because an author name may contain a pipe.
const LOG_LINE = /^([0-9a-f]{40}) \| (\S+) \| (.*?<[^<>]*>) \| ?(.*)$/i;

function parseLogLine(line: string): Commit {
  const match = LOG_LINE.exec(line);
  if (match) {
    // A pipe left in the author would shift the fields when the file is parsed for replay.
    const author = match[3].replace(/\|/g, ' ').trim();
    return { sha: match[1], date: match[2], author, message: match[4].trim() };
  }
  const parts = line.split('|').map((v) => v.trim());
  return {
    sha: parts[0],
    date: parts[1],
    author: parts[2],
    message: parts.slice(3).join('|').trim(),
  };
}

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
  const parsed = allLines.map(parseLogLine);

  // The same commit can arrive more than once: a repo listed twice, or two clones or forks that
  // share history. Replaying it twice would double-count that day on the contribution graph.
  const bySha = new Map<string, Commit>();
  for (const commit of parsed) {
    if (!bySha.has(commit.sha)) bySha.set(commit.sha, commit);
  }
  const commits = [...bySha.values()];
  const duplicates = parsed.length - commits.length;
  if (duplicates > 0) {
    info(`Skipped ${duplicates} duplicate ${duplicates === 1 ? 'commit' : 'commits'} (same SHA).`);
  }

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
