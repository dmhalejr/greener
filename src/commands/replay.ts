import { ReplayOptions, Commit } from '../types';
import {
  parseCommitsFile,
  sortChronologically,
  redactMessages,
  filterByAuthor,
  filterByDateRange,
} from '../core/parser';
import {
  isGitRepo,
  hasUncommittedChanges,
  getCurrentBranch,
  createBackupBranch,
  backupBranchName,
  getCommitCount,
  createEmptyCommit,
  getGitUserName,
  getGitUserEmail,
} from '../core/git';
import { runFastImport, generateFastImportStream } from '../core/fast-import';
import { resolvePath } from '../utils';
import {
  info,
  success,
  error,
  warn,
  progress,
  dryRunBanner,
  sanitizeForTerminal,
} from '../ui/format';
import { showSummaryAndConfirm } from '../ui/confirm';

export async function handleReplay(file: string, options: ReplayOptions): Promise<void> {
  const filePath = resolvePath(file);

  // 1. Validate commits file
  let result;
  try {
    result = await parseCommitsFile(filePath);
  } catch {
    error(`Could not read commits file: ${filePath}`);
    process.exit(1);
  }

  if (result.errors.length > 0) {
    warn(`Parse warnings:`);
    for (const e of result.errors.slice(0, 5)) {
      console.log(`  ${sanitizeForTerminal(e)}`);
    }
    if (result.errors.length > 5) {
      console.log(`  ... and ${result.errors.length - 5} more`);
    }
  }

  if (result.commits.length === 0) {
    error('No valid commits found in the file.');
    process.exit(1);
  }

  // 2. Apply filters
  let commits = result.commits;
  const totalBeforeFilter = commits.length;

  if (options.author) {
    if (!result.hasAuthorField) {
      error(
        'Cannot filter by --author: commits file does not contain author data.\n' +
          '  Re-extract with: git-greener extract <repo> --out commits.txt\n' +
          '  Or use: git log --pretty=format:"%H | %aI | %an <%ae> | %s" > commits.txt'
      );
      process.exit(1);
    }
    commits = filterByAuthor(commits, options.author);
  }

  for (const [flag, value] of [
    ['--since', options.since],
    ['--until', options.until],
  ] as const) {
    if (value && Number.isNaN(new Date(value).getTime())) {
      error(`Invalid ${flag} date: "${value}". Use YYYY-MM-DD or an ISO 8601 timestamp.`);
      process.exit(1);
    }
  }

  if (options.since || options.until) {
    commits = filterByDateRange(commits, options.since, options.until);
  }

  if (commits.length === 0) {
    error('No commits match the specified filters.');
    process.exit(1);
  }

  // 3. Sort oldest-first for replay
  commits = sortChronologically(commits);

  // 4. Apply redaction
  if (options.redact) {
    commits = redactMessages(commits);
    info('Commit messages will be redacted.');
  }

  // 5. Check we're in a git repo
  if (!(await isGitRepo())) {
    error('Not inside a git repository. Run this command from within a git repo.');
    process.exit(1);
  }

  // 6. Check for uncommitted changes
  if (await hasUncommittedChanges()) {
    error('You have uncommitted changes. Please commit or stash them first.');
    process.exit(1);
  }

  // 7. Warn if repo has existing commits
  const existingCount = await getCommitCount();
  if (existingCount > 0) {
    warn(
      `This repo already has ${existingCount} commits. Replaying will add ${commits.length} empty commits on top.`
    );
  }

  // 8. Build summary
  let targetBranch: string;
  try {
    targetBranch = await getCurrentBranch();
  } catch (e) {
    error(`Cannot determine the target branch: ${(e as Error).message}`);
    process.exit(1);
  }
  // Only a repo with commits gets a backup; name it once so the summary shows the real name.
  const backupName = existingCount > 0 ? backupBranchName() : undefined;

  const summary = {
    totalCommits: totalBeforeFilter,
    filteredCommits: commits.length,
    dateRange: {
      earliest: commits[0].date,
      latest: commits[commits.length - 1].date,
    },
    sampleCommits: commits.length <= 6 ? commits : [...commits.slice(0, 3), ...commits.slice(-3)],
    targetBranch,
    backupBranch: backupName,
  };

  // 9. Dry-run mode (default)
  if (!options.execute) {
    dryRunBanner();
    showDryRunSummary(summary, commits);
    return;
  }

  // 10. Interactive confirmation
  if (!options.yes) {
    const confirmed = await showSummaryAndConfirm(summary);
    if (!confirmed) {
      info('Replay cancelled.');
      return;
    }
  }

  // 11. Create backup branch
  if (backupName) {
    await createBackupBranch(undefined, backupName);
    success(`Backup branch created: ${backupName}`);
  }

  // 12. Replay commits
  if (options.batch) {
    await replayBatch(commits, targetBranch, existingCount > 0);
  } else {
    await replaySequential(commits);
  }

  // 13. Final summary
  console.log('');
  success(`Replayed ${commits.length} commits.`);
  info(`Date range: ${commits[0].date} to ${commits[commits.length - 1].date}`);
  info('To push to GitHub:');
  console.log(`  git push --force-with-lease origin ${targetBranch}`);
}

function showDryRunSummary(
  summary: {
    filteredCommits: number;
    totalCommits: number;
    dateRange: { earliest: string; latest: string };
    targetBranch: string;
  },
  commits: Commit[]
): void {
  console.log(`  Commits to replay:  ${summary.filteredCommits}`);
  if (summary.filteredCommits !== summary.totalCommits) {
    console.log(`  Total in file:      ${summary.totalCommits}`);
  }
  console.log(`  Date range:         ${summary.dateRange.earliest} to ${summary.dateRange.latest}`);
  console.log(`  Target branch:      ${summary.targetBranch}`);
  console.log('');

  console.log('  Preview (first 5):');
  for (const c of commits.slice(0, 5)) {
    console.log(`    ${c.date}  ${sanitizeForTerminal(c.message).slice(0, 60)}`);
  }
  if (commits.length > 5) {
    console.log(`    ... and ${commits.length - 5} more`);
  }
  console.log('');
}

async function replaySequential(commits: Commit[]): Promise<void> {
  for (const [i, c] of commits.entries()) {
    progress(i + 1, commits.length, c.message.slice(0, 50));
    await createEmptyCommit(c.message, c.date);
  }
}

async function replayBatch(
  commits: Commit[],
  branch: string,
  appendToBranch: boolean
): Promise<void> {
  info(`Using batch mode (git fast-import) for ${commits.length} commits...`);

  const userName = await getGitUserName();
  const userEmail = await getGitUserEmail();

  const stream = generateFastImportStream(commits, userName, userEmail, branch, appendToBranch);
  await runFastImport(stream);
}
