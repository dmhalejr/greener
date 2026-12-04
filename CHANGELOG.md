# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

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
