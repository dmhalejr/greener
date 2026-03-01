import { access, constants } from 'fs/promises';
import { resolve, isAbsolute } from 'path';

export function resolvePath(inputPath: string): string {
  if (inputPath.startsWith('~')) {
    const home = process.env.HOME || process.env.USERPROFILE || '';
    inputPath = inputPath.replace(/^~/, home);
  }
  return isAbsolute(inputPath) ? inputPath : resolve(process.cwd(), inputPath);
}

export async function isReadable(path: string): Promise<boolean> {
  try {
    await access(path, constants.R_OK);
    return true;
  } catch {
    return false;
  }
}

export function formatDateRange(earliest: string, latest: string): string {
  const e = new Date(earliest);
  const l = new Date(latest);
  const days = Math.ceil((l.getTime() - e.getTime()) / (1000 * 60 * 60 * 24));
  if (days === 0) return 'same day';
  if (days === 1) return '1 day';
  if (days < 30) return `${days} days`;
  const months = Math.round(days / 30);
  if (months < 12) return `~${months} month${months > 1 ? 's' : ''}`;
  const years = Math.round(days / 365);
  return `~${years} year${years > 1 ? 's' : ''}`;
}
