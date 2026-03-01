import { describe, it, expect } from 'vitest';
import { join } from 'path';
import {
  parseCommitsFile,
  sortChronologically,
  redactMessages,
  filterByAuthor,
  filterByDateRange,
} from '../../src/core/parser';

const FIXTURES = join(__dirname, '..', 'fixtures');

describe('parseCommitsFile', () => {
  it('parses 4-field format (with author)', async () => {
    const result = await parseCommitsFile(join(FIXTURES, 'valid-commits.txt'));

    expect(result.commits).toHaveLength(4);
    expect(result.errors).toHaveLength(0);
    expect(result.hasAuthorField).toBe(true);

    expect(result.commits[0]).toEqual({
      sha: 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0',
      date: '2024-03-15T10:30:00-06:00',
      author: 'user@work.com',
      message: 'Add authentication module',
    });
  });

  it('parses 3-field format (no author)', async () => {
    const result = await parseCommitsFile(join(FIXTURES, 'valid-commits-3field.txt'));

    expect(result.commits).toHaveLength(4);
    expect(result.errors).toHaveLength(0);
    expect(result.hasAuthorField).toBe(false);

    expect(result.commits[0]).toEqual({
      sha: 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0',
      date: '2024-03-15T10:30:00-06:00',
      message: 'Add authentication module',
    });
    expect(result.commits[0].author).toBeUndefined();
  });

  it('handles empty file', async () => {
    const result = await parseCommitsFile(join(FIXTURES, 'empty-commits.txt'));

    expect(result.commits).toHaveLength(0);
    expect(result.errors).toHaveLength(0);
  });

  it('handles malformed lines gracefully', async () => {
    const result = await parseCommitsFile(join(FIXTURES, 'malformed-commits.txt'));

    expect(result.commits).toHaveLength(2);
    expect(result.commits[0].message).toBe('Valid commit');
    expect(result.commits[1].message).toBe('Also valid');
    expect(result.skippedLines).toBeGreaterThan(0);
  });

  it('handles pipe characters in commit messages', async () => {
    const result = await parseCommitsFile(join(FIXTURES, 'pipe-in-message.txt'));

    expect(result.commits).toHaveLength(2);
    expect(result.commits[0].message).toBe('fix: handle edge case|add fallback');
  });

  it('throws on non-existent file', async () => {
    await expect(parseCommitsFile('/does/not/exist.txt')).rejects.toThrow();
  });
});

describe('sortChronologically', () => {
  it('sorts commits oldest-first', () => {
    const commits = [
      { sha: 'aaa', date: '2024-03-15T10:00:00-06:00', message: 'newest' },
      { sha: 'bbb', date: '2024-01-01T10:00:00-06:00', message: 'oldest' },
      { sha: 'ccc', date: '2024-02-15T10:00:00-06:00', message: 'middle' },
    ];

    const sorted = sortChronologically(commits);

    expect(sorted[0].message).toBe('oldest');
    expect(sorted[1].message).toBe('middle');
    expect(sorted[2].message).toBe('newest');
  });

  it('does not mutate original array', () => {
    const commits = [
      { sha: 'aaa', date: '2024-03-15T10:00:00-06:00', message: 'b' },
      { sha: 'bbb', date: '2024-01-01T10:00:00-06:00', message: 'a' },
    ];

    sortChronologically(commits);

    expect(commits[0].message).toBe('b');
  });
});

describe('redactMessages', () => {
  it('replaces messages with generic text', () => {
    const commits = [
      { sha: 'aaa', date: '2024-01-01T10:00:00-06:00', message: 'secret feature' },
      { sha: 'bbb', date: '2024-01-02T10:00:00-06:00', message: 'another secret' },
    ];

    const redacted = redactMessages(commits);

    expect(redacted[0].message).toBe('work commit 1');
    expect(redacted[1].message).toBe('work commit 2');
  });

  it('preserves dates and SHAs', () => {
    const commits = [
      { sha: 'aaa', date: '2024-01-01T10:00:00-06:00', message: 'secret' },
    ];

    const redacted = redactMessages(commits);

    expect(redacted[0].sha).toBe('aaa');
    expect(redacted[0].date).toBe('2024-01-01T10:00:00-06:00');
  });
});

describe('filterByAuthor', () => {
  const commits = [
    { sha: 'aaa', date: '2024-01-01T10:00:00-06:00', author: 'alice@work.com', message: 'a' },
    { sha: 'bbb', date: '2024-01-02T10:00:00-06:00', author: 'bob@work.com', message: 'b' },
    { sha: 'ccc', date: '2024-01-03T10:00:00-06:00', author: 'alice@work.com', message: 'c' },
  ];

  it('filters by exact email', () => {
    const filtered = filterByAuthor(commits, 'alice@work.com');
    expect(filtered).toHaveLength(2);
    expect(filtered[0].message).toBe('a');
    expect(filtered[1].message).toBe('c');
  });

  it('is case-insensitive', () => {
    const filtered = filterByAuthor(commits, 'Alice@Work.com');
    expect(filtered).toHaveLength(2);
  });

  it('matches partial email', () => {
    const filtered = filterByAuthor(commits, 'alice');
    expect(filtered).toHaveLength(2);
  });

  it('skips commits without author field', () => {
    const noAuthor = [
      { sha: 'aaa', date: '2024-01-01T10:00:00-06:00', message: 'a' },
    ];
    const filtered = filterByAuthor(noAuthor, 'alice');
    expect(filtered).toHaveLength(0);
  });
});

describe('filterByDateRange', () => {
  const commits = [
    { sha: 'aaa', date: '2024-01-15T10:00:00-06:00', message: 'jan' },
    { sha: 'bbb', date: '2024-03-15T10:00:00-06:00', message: 'mar' },
    { sha: 'ccc', date: '2024-06-15T10:00:00-06:00', message: 'jun' },
    { sha: 'ddd', date: '2024-09-15T10:00:00-06:00', message: 'sep' },
  ];

  it('filters by since', () => {
    const filtered = filterByDateRange(commits, '2024-03-01');
    expect(filtered).toHaveLength(3);
    expect(filtered[0].message).toBe('mar');
  });

  it('filters by until', () => {
    const filtered = filterByDateRange(commits, undefined, '2024-06-30');
    expect(filtered).toHaveLength(3);
    expect(filtered[2].message).toBe('jun');
  });

  it('filters by both since and until', () => {
    const filtered = filterByDateRange(commits, '2024-02-01', '2024-07-01');
    expect(filtered).toHaveLength(2);
    expect(filtered[0].message).toBe('mar');
    expect(filtered[1].message).toBe('jun');
  });

  it('returns all if no range specified', () => {
    const filtered = filterByDateRange(commits);
    expect(filtered).toHaveLength(4);
  });
});
