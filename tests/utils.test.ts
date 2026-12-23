import { describe, it, expect } from 'vitest';
import { homedir } from 'os';
import { join, resolve } from 'path';
import { resolvePath } from '../src/utils';

describe('resolvePath', () => {
  it('expands a bare ~ and ~/path to the home directory', () => {
    expect(resolvePath('~')).toBe(homedir());
    expect(resolvePath('~/repo')).toBe(join(homedir(), 'repo'));
  });

  it('does not treat ~user as the home directory', () => {
    expect(resolvePath('~someone/repo')).toBe(resolve(process.cwd(), '~someone/repo'));
  });

  it('resolves relative paths against the working directory', () => {
    expect(resolvePath('repo')).toBe(resolve(process.cwd(), 'repo'));
  });

  it('leaves absolute paths alone', () => {
    const absolute = resolve('/tmp/repo');
    expect(resolvePath(absolute)).toBe(absolute);
  });
});
