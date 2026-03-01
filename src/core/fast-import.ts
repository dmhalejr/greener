import { spawn } from 'child_process';
import { Commit } from '../types';

function formatTimezoneOffset(isoDate: string): string {
  const match = isoDate.match(/([+-]\d{2}):(\d{2})$/);
  if (match) {
    return `${match[1]}${match[2]}`;
  }
  return '+0000';
}

export function generateFastImportStream(
  commits: Commit[],
  committerName: string,
  committerEmail: string,
  branch: string = 'main'
): string {
  const lines: string[] = [];

  for (let i = 0; i < commits.length; i++) {
    const commit = commits[i];
    const markNum = i + 1;

    const epoch = Math.floor(new Date(commit.date).getTime() / 1000);
    const tzOffset = formatTimezoneOffset(commit.date);

    lines.push(`commit refs/heads/${branch}`);
    lines.push(`mark :${markNum}`);
    lines.push(
      `author ${committerName} <${committerEmail}> ${epoch} ${tzOffset}`
    );
    lines.push(
      `committer ${committerName} <${committerEmail}> ${epoch} ${tzOffset}`
    );

    const msg = commit.message + '\n';
    const msgBytes = Buffer.byteLength(msg, 'utf8');
    lines.push(`data ${msgBytes}`);
    lines.push(msg);

    if (i > 0) {
      lines.push(`from :${markNum - 1}`);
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
