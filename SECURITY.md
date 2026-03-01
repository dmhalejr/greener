# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in git-greener, please report it responsibly.

**Do not open a public issue for security vulnerabilities.**

Instead, use [GitHub Security Advisories](https://github.com/dmhalejr/greener/security/advisories/new) to report the issue privately.

I will acknowledge the report within 72 hours and work on a fix as quickly as possible.

## Scope

git-greener interacts with local git repositories and executes git commands. Security concerns include:

- Command injection via crafted commits files
- Unintended data exposure from commit metadata
- Unsafe file path handling

All git operations use `execFile` (not shell execution) to prevent command injection.
