export interface Commit {
  sha: string;
  date: string;
  author?: string;
  message: string;
}

export interface ExtractOptions {
  author?: string;
  since?: string;
  until?: string;
  out?: string;
  branches: string;
}

export interface ReplayOptions {
  execute: boolean;
  redact: boolean;
  batch: boolean;
  yes: boolean;
  author?: string;
  since?: string;
  until?: string;
}

export interface ReplaySummary {
  totalCommits: number;
  filteredCommits: number;
  dateRange: { earliest: string; latest: string };
  sampleCommits: Commit[];
  targetBranch: string;
  backupBranch?: string;
}

export interface ParseResult {
  commits: Commit[];
  skippedLines: number;
  totalLines: number;
  errors: string[];
  hasAuthorField: boolean;
}
