# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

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
