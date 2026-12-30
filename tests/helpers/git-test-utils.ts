import { mkdtemp, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { gitExec } from '../../src/core/git';

export interface TempRepo {
  path: string;
  cleanup: () => Promise<void>;
}

export async function createTempGitRepo(): Promise<TempRepo> {
  const dir = await mkdtemp(join(tmpdir(), 'git-greener-test-'));
  await gitExec(['init'], { cwd: dir });
  await gitExec(['config', 'user.name', 'Test User'], { cwd: dir });
  await gitExec(['config', 'user.email', 'test@example.com'], { cwd: dir });
  return {
    path: dir,
    cleanup: () => rm(dir, { recursive: true, force: true }),
  };
}

// Empty commits with the same author, date, message and parent hash to the same SHA, so two
// repos built with the same `label` share history. Pass distinct labels for unrelated repos.
export async function createTempRepoWithCommits(
  count: number,
  label: string = 'commit'
): Promise<TempRepo> {
  const repo = await createTempGitRepo();
  for (let i = 0; i < count; i++) {
    const date = new Date(2023, 0, i + 1, 12, 0, 0).toISOString();
    await gitExec(['commit', '--allow-empty', '-m', `${label} ${i + 1}`, '--date', date], {
      cwd: repo.path,
      env: {
        GIT_AUTHOR_DATE: date,
        GIT_COMMITTER_DATE: date,
      },
    });
  }
  return repo;
}
