# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- **Breaking:** require Node.js 26 (current LTS). Node 20 and 22 are no longer supported or tested; CI, `engines`, `.nvmrc` and `@types/node` all target 26
- Status lines (`info`, `done`, `warn`) now go to stderr, so `extract <repo> > commits.txt` writes only commit lines
- Commit file format (3-field vs 4-field) is now detected from the whole file instead of the first line
- `extract` writes the author as `Name <email>` instead of the email alone, so `replay --author` matches names as well as emails. Files with a bare email still parse

### Security

- `extract` no longer runs the program named by `gpg.program` in the source repository's config when `log.showSignature` is set there; it now passes `--no-show-signature` and `--end-of-options` to `git log`
- `replay` ignores untracked files when checking for uncommitted changes, so it no longer tells you to commit the commits file (private subjects and author emails) into the target repo
- Control characters (terminal escape sequences) are stripped from commit messages and parse warnings before they are printed
- `extract --out` writes the commits file with owner-only permissions (`0600`)
- CI runs with a read-only token and GitHub Actions are pinned to commit SHAs

### Fixed

- `extract` writes a commit once when it appears in more than one source repo (the same repo listed twice, or clones and forks that share history) instead of once per repo
- `replay` no longer crashes in a repository with no commits yet
- `replay --batch` now works on a branch that already has commits
- `replay` refuses to run on a detached HEAD instead of creating a branch named `HEAD`
- Author values such as `root@localhost` no longer cause author emails to be written into replayed commit messages
- Commits with an empty message no longer abort a sequential replay midway
- An unparseable `--since` / `--until` on `replay` is now an error instead of being silently ignored
- `--version` now reports the version from `package.json` (it was stuck at 0.1.0)
- Failures print a single `error` line and exit 1 instead of an unhandled-rejection stack trace
- The backup branch named in the replay confirmation is now the one actually created, and is omitted when no backup is made
- Dates that match the ISO shape but are not real dates (e.g. month 13) are rejected by the parser
- `~user/path` is no longer expanded as if it were `~/path`

## [0.1.2] - 2026-12-04

### Changed

- Upgrade vitest 3→5 and @types/node 20→22; pin vite override to clear all dependency advisories
- Add `npm audit --omit=dev --audit-level=high` step to CI to catch future production dep issues
- Add `.env` / `.env.*` to `.gitignore`

### Fixed

- Branch/ref values starting with `-` are now rejected in `extract` to prevent git flag injection
- ISO date regex anchored at both ends to prevent malformed dates passing validation
- `showDryRunSummary` made synchronous (had no awaits; orphaned `await` at call site removed)

### Added

- `AGENTS.md` at repo root and `.agents/context.md` for AI agent context (architecture, security rationale, known limitations)

## [0.1.1] - 2026-02-28

### Changed

- README: expanded option examples and usage for both `extract` and `replay`
- README: added optional one-liners for manual export (author, since, branch)
- README: documented commits file format fields; added Best practices section

## [0.1.0] - 2026-02-28

### Added

- `extract` command: Extract commit history from one or more repositories
- `replay` command: Replay commits with preserved author/committer dates
- Dry-run mode (default behavior) with `--execute` flag to run for real
- Interactive confirmation before executing replay
- `--redact` mode to replace commit messages with generic text
- `--batch` mode using `git fast-import` for large repositories
- `--author`, `--since`, `--until` filtering on both extract and replay
- Multiple source repository support for extract
- Automatic backup branch creation before replay
- 4-field commits file format with author email
- Backward-compatible 3-field format support
