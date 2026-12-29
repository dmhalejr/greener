import { promises as fs } from 'fs';
import { Commit, ParseResult } from '../types';

const COMMIT_LINE = /^[0-9a-f]{40}\s*\|/i;
const SHA_REGEX = /^[0-9a-f]{40}$/i;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(Z|[+-]\d{2}:\d{2})$/;
// Shape first (anchored regex), then value: 2024-13-45T99:00:00Z has the right shape but is not
// a date, and would otherwise reach git as NaN.
function isValidDate(date: string): boolean {
  return ISO_DATE_REGEX.test(date) && !Number.isNaN(new Date(date).getTime());
}

// The author field: empty, a bare email as git emits it for %ae (a whitespace-free token
// containing "@"), or "Name <email>" as extract writes it. Deliberately looser than a "real"
// email check so addresses like root@localhost count.
const AUTHOR_FIELD_REGEX = /^(\S*@\S*|.*<[^<>]*>)?$/;

interface CandidateLine {
  lineNumber: number;
  parts: string[];
}

function looksLikeAuthorLine(parts: string[]): boolean {
  return parts.length >= 4 && AUTHOR_FIELD_REGEX.test(parts[2]);
}

// The file is 4-field (sha | date | author | message) when most of its commit lines look that
// way. Deciding from the whole file rather than the first line means one odd author value or
// one truncated line cannot flip the format and push author emails into commit messages.
function hasAuthorColumn(candidates: CandidateLine[]): boolean {
  const authorLines = candidates.filter((c) => looksLikeAuthorLine(c.parts)).length;
  return authorLines > 0 && authorLines * 2 >= candidates.length;
}

export async function parseCommitsFile(filePath: string): Promise<ParseResult> {
  const data = await fs.readFile(filePath, 'utf8');
  const lines = data.trim().split('\n');
  const candidates: CandidateLine[] = [];

  for (const [i, rawLine] of lines.entries()) {
    const line = rawLine.trim();
    if (!COMMIT_LINE.test(line)) continue;
    candidates.push({ lineNumber: i + 1, parts: line.split('|').map((v) => v.trim()) });
  }

  const hasAuthorField = hasAuthorColumn(candidates);
  const headerFields = hasAuthorField ? 3 : 2;
  const commits: Commit[] = [];
  const errors: string[] = [];

  for (const { lineNumber, parts } of candidates) {
    if (parts.length < headerFields + 1) {
      errors.push(
        `Line ${lineNumber}: expected at least ${headerFields + 1} pipe-separated fields`
      );
      continue;
    }

    const [sha, date] = parts;
    if (!SHA_REGEX.test(sha)) {
      errors.push(`Line ${lineNumber}: invalid SHA "${sha}"`);
      continue;
    }
    if (!isValidDate(date)) {
      errors.push(`Line ${lineNumber}: invalid date "${date}"`);
      continue;
    }

    const message = parts.slice(headerFields).join('|').trim();
    commits.push(
      hasAuthorField ? { sha, date, author: parts[2], message } : { sha, date, message }
    );
  }

  return {
    commits,
    skippedLines: lines.length - candidates.length,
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

export function filterByDateRange(commits: Commit[], since?: string, until?: string): Commit[] {
  return commits.filter((c) => {
    const commitDate = new Date(c.date).getTime();
    if (since && commitDate < new Date(since).getTime()) return false;
    if (until && commitDate > new Date(until).getTime()) return false;
    return true;
  });
}
