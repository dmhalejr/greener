# git-greener — Agent Instructions

## Overview

git-greener is a TypeScript CLI that extracts commit history from one or more git repositories
and replays it as empty commits into another repo, preserving original author dates. Primary use
case: migrating a GitHub contribution graph to a new account without pushing private source code.

Two subcommands:

- `extract <repos...>` — runs `git log` on each repo, writes `sha | date | Name <email> | message` lines
- `replay <file>` — reads that file and creates empty commits; `--batch` uses `git fast-import`

## Build & Test

```bash
npm install                             # install deps
npm run build                          # compile TypeScript → dist/
npm run dev -- extract ~/repo -o c.txt # run without building
npm test                               # vitest suite
npm run typecheck                      # tsc --noEmit only
npm run lint                           # eslint src/ tests/
npm run format                         # prettier --write .
npm audit --omit=dev                   # production dep audit
```

CI runs on ubuntu/macos/windows × node 26 (current LTS), compiles and smoke-tests the built binary.
See [.github/workflows/ci.yml](.github/workflows/ci.yml).

## Project Structure

```
src/
  cli.ts           entry point — commander program setup
  types.ts         shared TypeScript interfaces (Commit, ParseResult, …)
  commands/
    extract.ts     extract subcommand handler
    replay.ts      replay subcommand handler
  core/
    git.ts         git subprocess wrappers (gitExec, extractLog, createEmptyCommit, …)
    parser.ts      commit file parser (auto-detects 3-field vs 4-field format)
    fast-import.ts git fast-import stream generator for batch replay
  ui/
    format.ts      terminal output helpers (picocolors)
    confirm.ts     interactive confirmation (@inquirer/confirm)
  utils.ts         path resolution with tilde expansion
tests/             mirrors src/ structure; vitest + temporary git repos
```

## Code Conventions

**Subprocess safety** — always use `execFile()`, never `exec()` or shell strings. All git
operations go through `gitExec()` in `src/core/git.ts`, which wraps `execFileAsync`. Never pass
user input into a template literal that feeds a shell.

**Input validation** — branch/ref values must not start with `-` (git flag injection vector).
Dates use an anchored ISO 8601 regex. See security notes below before loosening either check.

**TypeScript style** — `for...of entries()` for indexed iteration; guard clauses over nested
`if`; `async` only on functions that actually `await`; no unnecessary wrapper functions.

**Testing** — tests create disposable git repos in `beforeEach` via helpers in
`tests/core/git.test.ts`. Run `npm test` to verify; do not mock `child_process` in git tests.

## Security-Sensitive Areas

| Location                                     | What to protect                                                                      |
| -------------------------------------------- | ------------------------------------------------------------------------------------ |
| `src/core/git.ts` → `extractLog()`           | Branch validation — `startsWith('-')` check prevents git flag injection              |
| `src/core/git.ts` → `extractLog()`           | `--no-show-signature` and `--end-of-options` — the source repo's config is untrusted |
| `src/ui/format.ts` → `sanitizeForTerminal()` | Commit subjects and commits-file fields go through it before being printed           |
| `src/core/parser.ts` → `ISO_DATE_REGEX`      | Regex must stay anchored at both ends — guards against trailing garbage reaching git |
| `.github/workflows/ci.yml`                   | `npm audit --omit=dev --audit-level=high` step must not be removed                   |
| `.github/workflows/*.yml`                    | Actions stay pinned to commit SHAs; `ci.yml` keeps `permissions: contents: read`     |
| `package.json` → `overrides.vite`            | Pins patched vite; remove only after confirming vitest pulls in a clean version      |

Do not remove or relax these controls without reading `.agents/context.md` for the full rationale.

## Extended Context

`.agents/context.md` has architectural decisions, format-detection rationale, security choice
details, and known limitations (CRLF on Windows, pipe characters in commit messages, etc.).
