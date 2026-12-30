import { describe, it, expect, afterEach } from 'vitest';
import { mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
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

  describe('inline files', () => {
    const SHA = (c: string) => c.repeat(40);
    let dir: string;

    async function parse(content: string) {
      dir = await mkdtemp(join(tmpdir(), 'git-greener-parser-'));
      const file = join(dir, 'commits.txt');
      await writeFile(file, content);
      return parseCommitsFile(file);
    }

    afterEach(async () => {
      if (dir) await rm(dir, { recursive: true, force: true });
    });

    it('rejects dates with trailing garbage or no timezone', async () => {
      const result = await parse(
        [
          `${SHA('a')} | 2024-01-01T10:00:00Z; rm -rf / | a@example.com | garbage`,
          `${SHA('b')} | 2024-01-01T10:00:00 | a@example.com | no timezone`,
          `${SHA('c')} | 2024-01-01T10:00:00+00:00 | a@example.com | good`,
          `${SHA('d')} | 2024-01-01T10:00:00Z | a@example.com | also good`,
        ].join('\n')
      );

      expect(result.commits.map((c) => c.message)).toEqual(['good', 'also good']);
      expect(result.errors).toHaveLength(2);
    });

    it('rejects dates that have the right shape but are not real dates', async () => {
      const result = await parse(
        [
          `${SHA('a')} | 2024-13-45T10:00:00+00:00 | a@example.com | bad month`,
          `${SHA('b')} | 2024-01-01T99:00:00Z | a@example.com | bad hour`,
          `${SHA('c')} | 2024-01-01T10:00:00+00:00 | a@example.com | good`,
        ].join('\n')
      );

      expect(result.commits.map((c) => c.message)).toEqual(['good']);
      expect(result.errors).toHaveLength(2);
    });

    it('keeps author out of the message when the first author is not a dotted email', async () => {
      const result = await parse(
        [
          `${SHA('a')} | 2024-01-01T10:00:00+00:00 | root@localhost | secret a | b`,
          `${SHA('b')} | 2024-01-02T10:00:00+00:00 | a@example.com | second`,
        ].join('\n')
      );

      expect(result.hasAuthorField).toBe(true);
      expect(result.commits[0].author).toBe('root@localhost');
      expect(result.commits[0].message).toBe('secret a|b');
      expect(result.commits[1].message).toBe('second');
    });

    it('reads "Name <email>" as the author field', async () => {
      const result = await parse(
        [
          `${SHA('a')} | 2024-01-01T10:00:00+00:00 | Jane Doe <jane@work.com> | first | part`,
          `${SHA('b')} | 2024-01-02T10:00:00+00:00 | Bob <> | no email`,
        ].join('\n')
      );

      expect(result.hasAuthorField).toBe(true);
      expect(result.commits[0].author).toBe('Jane Doe <jane@work.com>');
      expect(result.commits[0].message).toBe('first|part');
      expect(result.commits[1].author).toBe('Bob <>');
      expect(filterByAuthor(result.commits, 'jane doe')).toHaveLength(1);
      expect(filterByAuthor(result.commits, 'JANE@work.com')).toHaveLength(1);
    });

    it('does not flip a 4-field file to 3-field because of one truncated line', async () => {
      const result = await parse(
        [
          `${SHA('a')} | 2024-01-01T10:00:00+00:00 | a@example.com`,
          `${SHA('b')} | 2024-01-02T10:00:00+00:00 | a@example.com | second`,
          `${SHA('c')} | 2024-01-03T10:00:00+00:00 | a@example.com | third`,
        ].join('\n')
      );

      expect(result.hasAuthorField).toBe(true);
      expect(result.commits.map((c) => c.message)).toEqual(['second', 'third']);
      expect(result.errors).toHaveLength(1);
    });

    it('keeps a 3-field file 3-field when one message looks like "email | text"', async () => {
      const result = await parse(
        [
          `${SHA('a')} | 2024-01-01T10:00:00+00:00 | plain message`,
          `${SHA('b')} | 2024-01-02T10:00:00+00:00 | me@example.com | odd message`,
          `${SHA('c')} | 2024-01-03T10:00:00+00:00 | another message`,
        ].join('\n')
      );

      expect(result.hasAuthorField).toBe(false);
      expect(result.commits).toHaveLength(3);
      expect(result.commits[1].message).toBe('me@example.com|odd message');
    });

    it('accepts an empty message in a 4-field file', async () => {
      const result = await parse(`${SHA('a')} | 2024-01-01T10:00:00+00:00 | a@example.com |`);

      expect(result.hasAuthorField).toBe(true);
      expect(result.commits[0].message).toBe('');
    });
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
    const commits = [{ sha: 'aaa', date: '2024-01-01T10:00:00-06:00', message: 'secret' }];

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
    const noAuthor = [{ sha: 'aaa', date: '2024-01-01T10:00:00-06:00', message: 'a' }];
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
