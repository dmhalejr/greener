import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

export async function gitExec(
  args: string[],
  options?: { cwd?: string; env?: Record<string, string> }
): Promise<string> {
  const { stdout } = await execFileAsync('git', args, {
    cwd: options?.cwd,
    env: { ...process.env, ...options?.env },
    maxBuffer: 50 * 1024 * 1024,
  });
  return stdout;
}

export async function createEmptyCommit(message: string, date: string): Promise<void> {
  await gitExec(['commit', '--allow-empty', '-m', message, '--date', date], {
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
  const output = await gitExec(['rev-parse', '--abbrev-ref', 'HEAD'], { cwd });
  return output.trim();
}

export async function createBackupBranch(cwd?: string): Promise<string> {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const branchName = `backup-before-greener-${timestamp}`;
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
