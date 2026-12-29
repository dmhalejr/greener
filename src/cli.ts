#!/usr/bin/env node

import { readFileSync } from 'fs';
import { join } from 'path';
import { Command } from 'commander';
import { handleExtract } from './commands/extract';
import { handleReplay } from './commands/replay';
import { error } from './ui/format';

// package.json sits one level above both src/ (dev) and dist/ (published).
const { version } = JSON.parse(readFileSync(join(__dirname, '..', 'package.json'), 'utf8')) as {
  version: string;
};

const program = new Command();

program
  .name('git-greener')
  .description('The grass is always greener on the other side — bring your commits with you.')
  .version(version);

program
  .command('extract')
  .description('Extract commit history from one or more repositories')
  .argument('<repos...>', 'paths to source git repositories')
  .option('-a, --author <pattern>', 'filter commits by author name or email')
  .option('-s, --since <date>', 'include commits after this date (YYYY-MM-DD)')
  .option('-u, --until <date>', 'include commits before this date (YYYY-MM-DD)')
  .option('-o, --out <file>', 'write to file instead of stdout')
  .option('-b, --branches <pattern>', 'branch to extract from', 'HEAD')
  .action(handleExtract);

program
  .command('replay')
  .description('Replay commit history into the current repository')
  .argument('<file>', 'path to commits file')
  .option('--execute', 'actually execute (default is dry-run)', false)
  .option('--redact', 'replace commit messages with generic text', false)
  .option('--batch', 'use git fast-import for large repos', false)
  .option('-y, --yes', 'skip interactive confirmation', false)
  .option('-a, --author <text>', 'only replay commits whose author name or email contains this')
  .option('-s, --since <date>', 'only replay commits after this date (YYYY-MM-DD)')
  .option('-u, --until <date>', 'only replay commits before this date (YYYY-MM-DD)')
  .action(handleReplay);

program.parseAsync().catch((e: unknown) => {
  error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
