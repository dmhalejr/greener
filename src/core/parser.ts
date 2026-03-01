import { promises as fs } from 'fs';
import { Commit, ParseResult } from '../types';

const COMMIT_LINE_3FIELD = /^[0-9a-f]{40}\s*\|/i;
const SHA_REGEX = /^[0-9a-f]{40}$/i;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function detectFieldCount(parts: string[]): 3 | 4 | null {
  if (parts.length < 3) return null;

  const [sha, date, third, ...rest] = parts;

  if (!SHA_REGEX.test(sha.trim())) return null;
  if (!ISO_DATE_REGEX.test(date.trim())) return null;

  if (EMAIL_REGEX.test(third.trim()) && rest.length >= 1) {
    return 4;
  }

  return 3;
}

export async function parseCommitsFile(filePath: string): Promise<ParseResult> {
  const data = await fs.readFile(filePath, 'utf8');
  const lines = data.trim().split('\n');
  const commits: Commit[] = [];
  const errors: string[] = [];
  let skippedLines = 0;
  let hasAuthorField = false;
  let detectedFormat: 3 | 4 | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {
      skippedLines++;
      continue;
    }

    if (!COMMIT_LINE_3FIELD.test(line)) {
      skippedLines++;
      continue;
    }

    const parts = line.split('|').map((v) => v.trim());

    if (detectedFormat === null) {
      detectedFormat = detectFieldCount(parts);
      if (detectedFormat === 4) {
        hasAuthorField = true;
      }
    }

    if (detectedFormat === 4) {
      if (parts.length < 4) {
        errors.push(`Line ${i + 1}: expected at least 4 pipe-separated fields`);
        continue;
      }

      const [sha, date, author, ...messageParts] = parts;
      const message = messageParts.join('|').trim();

      if (!SHA_REGEX.test(sha)) {
        errors.push(`Line ${i + 1}: invalid SHA "${sha}"`);
        continue;
      }
      if (!ISO_DATE_REGEX.test(date)) {
        errors.push(`Line ${i + 1}: invalid date "${date}"`);
        continue;
      }

      commits.push({ sha, date, author, message });
    } else {
      if (parts.length < 3) {
        errors.push(`Line ${i + 1}: expected at least 3 pipe-separated fields`);
        continue;
      }

      const [sha, date, ...messageParts] = parts;
      const message = messageParts.join('|').trim();

      if (!SHA_REGEX.test(sha)) {
        errors.push(`Line ${i + 1}: invalid SHA "${sha}"`);
        continue;
      }
      if (!ISO_DATE_REGEX.test(date)) {
        errors.push(`Line ${i + 1}: invalid date "${date}"`);
        continue;
      }

      commits.push({ sha, date, message });
    }
  }

  return {
    commits,
    skippedLines,
    totalLines: lines.length,
    errors,
    hasAuthorField,
  };
}

export function sortChronologically(commits: Commit[]): Commit[] {
  return [...commits].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
}

export function redactMessages(commits: Commit[]): Commit[] {
  return commits.map((c, i) => ({
    ...c,
    message: `work commit ${i + 1}`,
  }));
}

export function filterByAuthor(commits: Commit[], author: string): Commit[] {
  const needle = author.toLowerCase();
  return commits.filter((c) => c.author?.toLowerCase().includes(needle));
}

export function filterByDateRange(
  commits: Commit[],
  since?: string,
  until?: string
): Commit[] {
  return commits.filter((c) => {
    const commitDate = new Date(c.date).getTime();
    if (since && commitDate < new Date(since).getTime()) return false;
    if (until && commitDate > new Date(until).getTime()) return false;
    return true;
  });
}
