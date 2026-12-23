import { describe, it, expect, afterEach, vi } from 'vitest';
import { progress, sanitizeForTerminal } from '../../src/ui/format';

describe('sanitizeForTerminal', () => {
  it('leaves ordinary text alone, including non-ASCII', () => {
    expect(sanitizeForTerminal('fix: naïve café | 日本語 ✓')).toBe('fix: naïve café | 日本語 ✓');
  });

  it('removes ANSI color and title escape introducers', () => {
    expect(sanitizeForTerminal('a \x1b[31mred\x1b[0m \x1b]0;title\x07 b')).toBe(
      'a [31mred[0m ]0;title b'
    );
  });

  it('removes carriage returns, backspaces and C1 controls', () => {
    expect(sanitizeForTerminal('real\rfake\b\b \x9b31m')).toBe('realfake 31m');
  });
});

describe('progress', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does not write escape sequences from the commit message', () => {
    const chunks: string[] = [];
    vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      chunks.push(String(chunk));
      return true;
    });

    progress(1, 2, 'evil \x1b]0;owned\x07 subject');
    expect(chunks.join('')).toContain('evil ]0;owned subject');
    expect(chunks.join('')).not.toContain('\x1b]');
  });
});
