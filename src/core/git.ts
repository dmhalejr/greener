import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

export async function gitExec(
  args: string[],
  options?: { cwd?: string; env?: Record<string, string> }
): Promise<string> {
  try {
    const { stdout } = await execFileAsync('git', args, {
      cwd: options?.cwd,
      env: { ...process.env, ...options?.env },
      maxBuffer: 50 * 1024 * 1024,
    });
    return stdout;
  } catch (e) {
    // Surface git's own message rather than Node's "Command failed: <full argv>" dump.
    const stderr = (e as { stderr?: string }).stderr?.trim();
    throw new Error(`git ${args[0]} failed: ${stderr || (e as Error).message}`, { cause: e });
  }
}

export async function createEmptyCommit(message: string, date: string): Promise<void> {
  const args = ['commit', '--allow-empty', '--allow-empty-message', '-m', message, '--date', date];
  await gitExec(args, {
    env: {
      GIT_AUTHOR_DATE: date,
      GIT_COMMITTER_DATE: date,
    },
  });
}

export async function isGitRepo(cwd?: string): Promise<boolean> {
  try {
    await gitExec(['rev-parse', '--git-dir'], { cwd });
    return true;
  } catch {
    return false;
  }
}

export async function hasUncommittedChanges(cwd?: string): Promise<boolean> {
  const output = await gitExec(['status', '--porcelain'], { cwd });
  return output.trim().length > 0;
}

export async function getCurrentBranch(cwd?: string): Promise<string> {
  // symbolic-ref (unlike rev-parse --abbrev-ref) works on a branch with no commits yet,
  // and fails on a detached HEAD instead of returning the literal string "HEAD".
  try {
    const output = await gitExec(['symbolic-ref', '--short', 'HEAD'], { cwd });
    return output.trim();
  } catch {
    throw new Error('HEAD is detached; check out a branch first.');
  }
}

export function backupBranchName(): string {
  return `backup-before-greener-${new Date().toISOString().replace(/[:.]/g, '-')}`;
}

export async function createBackupBranch(
  cwd?: string,
  branchName: string = backupBranchName()
): Promise<string> {
  await gitExec(['branch', branchName], { cwd });
  return branchName;
}

export async function getCommitCount(cwd?: string): Promise<number> {
  try {
    const output = await gitExec(['rev-list', '--count', 'HEAD'], { cwd });
    return parseInt(output.trim(), 10);
  } catch {
    return 0;
  }
}

export async function extractLog(
  cwd: string,
  options: { author?: string; since?: string; until?: string; branches?: string }
): Promise<string> {
  const branches = options.branches || 'HEAD';
  if (branches.startsWith('-')) {
    throw new Error(`Invalid branch/ref value: "${branches}"`);
  }
  const args = ['log', '--pretty=format:%H | %aI | %ae | %s'];
  if (options.author) args.push('--author', options.author);
  if (options.since) args.push('--since', options.since);
  if (options.until) args.push('--until', options.until);
  args.push(branches);
  return gitExec(args, { cwd });
}

export async function getGitUserName(cwd?: string): Promise<string> {
  const output = await gitExec(['config', 'user.name'], { cwd });
  return output.trim();
}

export async function getGitUserEmail(cwd?: string): Promise<string> {
  const output = await gitExec(['config', 'user.email'], { cwd });
  return output.trim();
}
