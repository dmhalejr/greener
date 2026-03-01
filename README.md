# git-greener

> The grass is always greener on the other side -- bring your commits with you.

[![npm version](https://img.shields.io/npm/v/git-greener)](https://www.npmjs.com/package/git-greener)
[![CI](https://github.com/dmhalejr/greener/actions/workflows/ci.yml/badge.svg)](https://github.com/dmhalejr/greener/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-brightgreen)](https://nodejs.org)

Replay your git commit history into a new repository with preserved dates. Your GitHub contribution graph comes with you.

No source code is transferred -- only commit metadata (dates and subject lines). Safe for proprietary codebases.

---

## The 5-Minute Migration

### On your old machine (work laptop, etc.)

No install required. Just run this one-liner in your repo:

```bash
git log --pretty=format:"%H | %aI | %ae | %s" > commits.txt
```

Transfer `commits.txt` to your personal machine (email it to yourself, USB, AirDrop, paste into a Gist, `scp`, whatever works).

### On your personal machine

```bash
# Preview what will happen (dry-run is the default)
npx git-greener replay commits.txt

# Execute for real
npx git-greener replay commits.txt --execute
```

That's it. Push to GitHub and your contribution graph lights up.

---

## Use Cases

- **Leaving a job** -- Your work GitHub contributions disappear when you lose access. Bring them with you.
- **Consolidating GitHub profiles** -- Merge multiple accounts into one unified contribution history.
- **Freelancers and contractors** -- Unify contributions across client organizations.
- **Students** -- Transitioning from a university GitHub to your personal account.
- **Migrating between platforms** -- Moving from GitLab, Bitbucket, or self-hosted Git to GitHub.
- **Lost or deleted repos** -- Recreate your contribution history from a local clone.
- **Open-sourcing internal projects** -- Preserve contributor credit when making a private repo public.

---

## Installation

```bash
# Run directly with npx (no install needed)
npx git-greener <command>

# Or install globally
npm install -g git-greener
```

Requires Node.js 20 or later.

---

## CLI Reference

### `git-greener extract`

Extract commit history from one or more repositories.

```bash
git-greener extract <repos...> [options]
```

| Option                     | Description                            |
| -------------------------- | -------------------------------------- |
| `-a, --author <email>`     | Filter commits by author email         |
| `-s, --since <date>`       | Only include commits after this date   |
| `-u, --until <date>`       | Only include commits before this date  |
| `-o, --out <file>`         | Write to file (default: stdout)        |
| `-b, --branches <pattern>` | Branch to extract from (default: HEAD) |

**Examples:**

```bash
# Extract all commits to a file
git-greener extract ~/my-project --out commits.txt

# Extract only your commits from the last year
git-greener extract ~/my-project --author="you@company.com" --since="2024-01-01" --out commits.txt

# Extract from multiple repos
git-greener extract ~/project-a ~/project-b ~/project-c --out commits.txt
```

### `git-greener replay`

Replay commit history into the current repository.

```bash
git-greener replay <file> [options]
```

| Option                 | Description                                  |
| ---------------------- | -------------------------------------------- |
| `--execute`            | Actually run (default is dry-run)            |
| `--redact`             | Replace commit messages with "work commit N" |
| `--batch`              | Use `git fast-import` for large repos        |
| `-y, --yes`            | Skip interactive confirmation                |
| `-a, --author <email>` | Only replay commits by this author           |
| `-s, --since <date>`   | Only replay commits after this date          |
| `-u, --until <date>`   | Only replay commits before this date         |

**Examples:**

```bash
# Preview (dry-run, the default)
git-greener replay commits.txt

# Execute with interactive confirmation
git-greener replay commits.txt --execute

# Execute without confirmation
git-greener replay commits.txt --execute --yes

# Redact commit messages for privacy
git-greener replay commits.txt --execute --redact

# Batch mode for repos with thousands of commits
git-greener replay commits.txt --execute --batch

# Only replay your commits from Q1 2024
git-greener replay commits.txt --execute --author="you@company.com" --since="2024-01-01" --until="2024-04-01"
```

---

## How It Works

1. **Extract** reads `git log` and outputs a pipe-delimited text file with commit metadata (SHA, date, author email, subject line).

2. **Replay** reads that file and creates empty commits (`git commit --allow-empty`) with the original author and committer dates preserved.

3. GitHub's contribution graph uses the **author date** from commit metadata. By setting `GIT_AUTHOR_DATE` and `GIT_COMMITTER_DATE`, each replayed commit appears on the correct day in your contribution graph.

4. No files or source code are included -- commits are empty. Only the metadata (dates and optionally subject lines) transfer.

### Commits File Format

```
<sha> | <date> | <author_email> | <subject>
```

Example:

```
a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0 | 2024-03-15T10:30:00-06:00 | dev@company.com | Add authentication module
```

A 3-field format (`sha | date | subject`) is also supported for backward compatibility.

---

## Safety Features

- **Dry-run by default** -- You must explicitly pass `--execute` to make changes.
- **Interactive confirmation** -- Shows a summary and asks for confirmation before executing.
- **Automatic backup** -- Creates a `backup-before-greener-*` branch before any replay.
- **Dirty repo detection** -- Refuses to run if you have uncommitted changes.
- **No shell injection** -- All git operations use `execFile`, never shell execution.
- **Commit bodies stripped** -- Only subject lines are extracted, never full commit bodies.
- **Redact mode** -- `--redact` replaces all messages with generic text for extra privacy.

---

## Important Disclaimer

> **Check your employer's policies before using this tool.** Many employment agreements restrict use of company intellectual property. git-greener only preserves commit metadata (dates and optionally subject lines) -- no source code is transferred. Use `--redact` if you want to strip commit messages entirely. This tool is provided as-is and the authors assume no liability for its use.

---

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) before submitting a pull request.

## License

[MIT](LICENSE)
