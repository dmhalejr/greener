import confirm from '@inquirer/confirm';
import pc from 'picocolors';
import { ReplaySummary } from '../types';
import { formatDateRange } from '../utils';
import { sanitizeForTerminal } from './format';

export async function showSummaryAndConfirm(summary: ReplaySummary): Promise<boolean> {
  console.log('');
  console.log(pc.bold('=== git-greener replay summary ==='));
  console.log('');
  console.log(`  Commits to replay:  ${pc.cyan(String(summary.filteredCommits))}`);
  if (summary.filteredCommits !== summary.totalCommits) {
    console.log(`  Total in file:      ${pc.dim(String(summary.totalCommits))}`);
  }
  console.log(
    `  Date range:         ${pc.cyan(summary.dateRange.earliest)} to ${pc.cyan(summary.dateRange.latest)}`
  );
  console.log(
    `  Spanning:           ${pc.cyan(formatDateRange(summary.dateRange.earliest, summary.dateRange.latest))}`
  );
  console.log(`  Target branch:      ${pc.cyan(summary.targetBranch)}`);
  if (summary.backupBranch) {
    console.log(`  Backup branch:      ${pc.cyan(summary.backupBranch)}`);
  }
  console.log('');

  const first = summary.sampleCommits.slice(0, 3);
  const last = summary.sampleCommits.slice(-3);

  if (first.length > 0) {
    console.log(pc.dim('  First commits (oldest):'));
    for (const c of first) {
      console.log(pc.dim(`    ${c.date}  ${sanitizeForTerminal(c.message).slice(0, 60)}`));
    }
  }

  if (summary.filteredCommits > 6) {
    console.log(pc.dim(`    ... ${summary.filteredCommits - 6} more ...`));
  }

  if (last.length > 0 && summary.filteredCommits > 3) {
    console.log(pc.dim('  Last commits (newest):'));
    for (const c of last) {
      console.log(pc.dim(`    ${c.date}  ${sanitizeForTerminal(c.message).slice(0, 60)}`));
    }
  }

  console.log('');

  return confirm({
    message: `Proceed with replaying ${summary.filteredCommits} commits?`,
    default: false,
  });
}
