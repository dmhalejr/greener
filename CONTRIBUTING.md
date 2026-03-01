# Contributing to git-greener

First off, thanks for considering contributing to git-greener.

## A Note on Expectations

This is a solo-maintained project. I welcome contributions, but please set your expectations accordingly:

- **I review PRs when I can.** It might take a few days, or it might take a few weeks. Please be patient.
- **Open an issue before starting large changes.** I'd rather discuss the approach upfront than review a massive PR that doesn't fit the project direction.
- **Small, focused PRs are much easier to review** than large ones that touch many files.

## How to Contribute

### Reporting Bugs

1. Check the [existing issues](https://github.com/dmhalejr/greener/issues) to avoid duplicates.
2. Use the bug report template when filing a new issue.
3. Include your OS, Node.js version, git version, and git-greener version.
4. Include the error output (redact any sensitive commit messages).

### Suggesting Features

1. Open a feature request issue using the template.
2. Describe the problem you're trying to solve, not just the solution you want.

### Submitting Code

1. Fork the repo and create a branch from `main`.
2. Install dependencies: `npm install`
3. Make your changes.
4. Ensure tests pass: `npm test`
5. Ensure linting passes: `npm run lint`
6. Ensure types check: `npm run typecheck`
7. Format your code: `npm run format`
8. Submit a pull request.

## Development Setup

```bash
git clone https://github.com/dmhalejr/greener.git
cd greener
npm install

# Run tests
npm test

# Run in development mode
npm run dev -- extract ~/some-repo --out commits.txt

# Type check
npm run typecheck

# Lint
npm run lint

# Format
npm run format
```

## Code Style

- TypeScript with strict mode enabled.
- ESLint and Prettier handle formatting -- run `npm run format` before committing.
- Keep dependencies minimal. This tool runs via `npx` so cold start matters.
- Use `execFile` for git operations, never `exec` or shell strings.

## Testing

- Tests use Vitest.
- Git operations are tested against temporary repos created in `beforeEach`.
- Test files go in `tests/` mirroring the `src/` structure.
- Add tests for new functionality.
