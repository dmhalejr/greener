import { spawn } from 'child_process';
import { Commit } from '../types';

function formatTimezoneOffset(isoDate: string): string {
  const match = isoDate.match(/([+-]\d{2}):(\d{2})$/);
  return match ? `${match[1]}${match[2]}` : '+0000';
}

export function generateFastImportStream(
  commits: Commit[],
  committerName: string,
  committerEmail: string,
  branch: string = 'main',
  appendToBranch: boolean = false
): string {
  const lines: string[] = [];

  for (const [i, commit] of commits.entries()) {
    const markNum = i + 1;

    const epoch = Math.floor(new Date(commit.date).getTime() / 1000);
    const tzOffset = formatTimezoneOffset(commit.date);

    lines.push(`commit refs/heads/${branch}`);
    lines.push(`mark :${markNum}`);
    lines.push(`author ${committerName} <${committerEmail}> ${epoch} ${tzOffset}`);
    lines.push(`committer ${committerName} <${committerEmail}> ${epoch} ${tzOffset}`);

    const msg = commit.message + '\n';
    const msgBytes = Buffer.byteLength(msg, 'utf8');
    lines.push(`data ${msgBytes}`);
    lines.push(msg);

    if (i > 0) {
      lines.push(`from :${markNum - 1}`);
    } else if (appendToBranch) {
      // Without this the chain is rootless and fast-import refuses to move an existing branch.
      lines.push(`from refs/heads/${branch}^0`);
    }

    lines.push('');
  }

  lines.push('done');
  lines.push('');
  return lines.join('\n');
}

export async function runFastImport(stream: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn('git', ['fast-import', '--quiet', '--done'], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stderr = '';
    proc.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });

    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`git fast-import failed (exit ${code}): ${stderr}`));
    });

    proc.on('error', (err) => {
      reject(new Error(`Failed to spawn git fast-import: ${err.message}`));
    });

    proc.stdin.write(stream);
    proc.stdin.end();
  });
}
