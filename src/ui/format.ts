import pc from 'picocolors';

// Status lines go to stderr so stdout carries only data (e.g. `extract > commits.txt`).

export function info(msg: string): void {
  console.error(pc.blue('info') + ' ' + msg);
}

export function success(msg: string): void {
  console.error(pc.green('done') + ' ' + msg);
}

export function warn(msg: string): void {
  console.error(pc.yellow('warn') + ' ' + msg);
}

export function error(msg: string): void {
  console.error(pc.red('error') + ' ' + msg);
}

export function progress(current: number, total: number, message: string): void {
  const pct = Math.round((current / total) * 100);
  const counter = pc.dim(`[${current}/${total}]`);
  process.stdout.write(`\r${counter} ${message} ${pc.dim(`${pct}%`)}`);
  if (current === total) process.stdout.write('\n');
}

export function dryRunBanner(): void {
  console.log('');
  console.log(pc.bgYellow(pc.black(' DRY RUN ')) + ' No changes will be made.');
  console.log(pc.dim('Add --execute to replay for real.'));
  console.log('');
}
