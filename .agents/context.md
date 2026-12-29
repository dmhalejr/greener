# git-greener — Extended Agent Context

This file supplements `AGENTS.md` at the repo root with deeper rationale for architectural
choices, security decisions, and known limitations.

---

## Architectural Decisions

### Why two replay modes?

Sequential mode (`createEmptyCommit()`) calls `git commit --allow-empty` once per commit via
`execFile`. Simple and correct, but slow for thousands of commits — each call forks a process.

Batch mode (`runFastImport()`) generates a git fast-import stream and pipes it to
`git fast-import` in one process. Orders of magnitude faster for large histories. It has
two subtleties worth knowing:

1. **Length-delimited commit messages**: fast-import requires `data <N>\n<message>\n` where N
   is the byte length, not the character length. See `generateFastImportStream()` in
   `src/core/fast-import.ts` — it uses `Buffer.byteLength(message, 'utf8')`.

2. **Timezone format**: fast-import wants `+HHMM` (no colon), not the ISO 8601 `+HH:MM` that
   git log emits. `formatTimezoneOffset()` strips the colon.

### Why does the parser auto-detect field count?

The commit file format has two variants:

- 3-field: `sha | date | message` (extracted without `--author`)
- 4-field: `sha | date | author | message` (required for `--author` filtering on replay)

Rather than requiring users to declare the format or re-extract with a flag, the parser infers
the format from the whole file (`hasAuthorColumn()`): it is 4-field when at least half of the
commit lines have four or more parts and a third field that is empty, a whitespace-free token
containing `@` (a bare email, as older versions wrote), or `Name <email>` (what `extract` writes
now). Do not go back to deciding from the first line alone — an author like
`root@localhost`, or one truncated line, then flips the file to 3-field and author emails end up
inside replayed commit messages.

### Why is the author field `Name <email>`?

`git log --author` matches against the name and the email, so `extract --author "Jane Doe"` has
always worked. The commits file used to keep only the email, so the same value on
`replay --author` matched nothing. `extract` now writes `%an <%ae>` and `filterByAuthor()` does a
case-insensitive substring match over the whole field. An author name may contain `|`; `extract`
replaces it with a space (`parseLogLine()`), because the parser splits on `|` and a pipe there
would shift the author's tail into the message.

### Why does extract drop repeated SHAs?

The same commit can reach `extract` more than once: a repo listed twice, or two clones or forks
that share history. Replaying both copies would double-count that day on the contribution graph,
so `handleExtract()` keeps the first line per SHA and reports how many it skipped.

### Why `git symbolic-ref` for the current branch?

`git rev-parse --abbrev-ref HEAD` exits 128 on a branch with no commits (the normal state of a
fresh target repo) and returns the literal `HEAD` when detached. `getCurrentBranch()` uses
`git symbolic-ref --short HEAD`, which works on an unborn branch and fails on a detached HEAD;
replay refuses to run when detached.

### Why does the batch stream start with `from refs/heads/<branch>^0`?

Only when the branch already has commits. Without it the imported chain has no parent and
fast-import refuses to move the existing branch ("new tip ... does not contain ...").

### Why do status lines go to stderr?

`info`/`success`/`warn` write to stderr so `extract <repo> > commits.txt` contains only commit
lines.

### Why does `--branches` default to `HEAD` rather than `--all`?

`--all` would include remote-tracking refs and tags, which is rarely what a user wants when
migrating a single branch's contribution graph. `HEAD` is the safe default; users can pass
any branch name, tag, or refspec explicitly. The value is validated before being appended to
the git args array (see security note below).

---

## Security Decisions

### Branch name validation — `startsWith('-')` check in `extractLog()`

git treats arguments that start with `-` as flags. If a user (or an upstream caller) passes a
branch value like `--config=core.hooksPath=/tmp/evil`, git would interpret it as a config
override and potentially execute attacker-controlled git hooks.

`execFile` already prevents shell injection (no shell is spawned), but git itself would still
interpret a leading-dash value as a flag. The `startsWith('-')` check in `extractLog()` closes
this vector. It is intentional. Do not remove or weaken it.

### `--no-show-signature` and `--end-of-options` in `extractLog()`

`git log` reads the source repo's own `.git/config`, and that repo may have been handed to the
user by someone else (a tarball, a shared volume). With `log.showSignature=true`, git runs
whatever `gpg.program` names for every signed commit, even under a custom `--pretty` format.
`--no-show-signature` turns that off. `--end-of-options` sits before the ref so nothing after it
can be read as a flag, as a second layer behind the leading-dash check. Keep both.

### Untracked files do not block replay

`hasUncommittedChanges()` runs `git status --porcelain --untracked-files=no`. Replay only creates
empty commits, so untracked files are never at risk. Counting them made replay tell users to
"commit or stash" the commits file sitting in the target repo, which would publish the private
subjects and author emails the tool exists to keep out. Staged changes still block, because
sequential mode's `git commit --allow-empty` would sweep them into the first replayed commit.

### Terminal output is sanitized

Commit subjects and commits-file fields are written by other people. `sanitizeForTerminal()` in
`src/ui/format.ts` strips Unicode control characters (`\p{Cc}`) before anything from those
sources is printed, so an escape sequence cannot recolor, retitle or rewrite the terminal. It is
display-only; the replayed commit message is not altered.

### Commits file is written `0600`

`extract --out` creates the file owner-only and `chmod`s it afterwards, because `writeFile`'s
`mode` applies only when the file is created. No effect on Windows.

### ISO date regex must stay anchored at both ends

`/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(Z|[+-]\d{2}:\d{2})$/`

Without the `^` and `$` anchors, a value like `2024-01-01T00:00:00Z; rm -rf /` would match the
embedded ISO substring and pass validation. The anchors ensure the entire string is a valid date
and nothing else. This date is later passed to `git commit --date` and `GIT_COMMITTER_DATE` —
both of which are subprocess arguments, not shell-expanded, but defence in depth requires the
validation to be strict.

### `npm audit --omit=dev --audit-level=high` in CI

This step audits only the production distribution (the packages in `dependencies`, not
`devDependencies`). It runs before tests so a future high/critical production dep vulnerability
fails CI immediately rather than silently shipping. Do not remove it; that would leave the
published package's transitive deps unmonitored.

### `overrides.vite` in package.json

vitest depends on vite. Older vite versions carried advisories. The `overrides` field forces npm
to resolve vite to a patched version. If you upgrade vitest, verify that the new vitest version's
own peer dep pulls in a clean vite before removing the override.

---

## Known Limitations

### CRLF line endings on Windows

On Windows, writing `git log` output with shell redirection (`>`) or `process.stdout` may produce
CRLF line endings. The parser calls `.trim()` on each line, so CRLF is handled correctly. This
has not been explicitly integration-tested end-to-end on Windows, though the CI matrix includes
`windows-latest`.

### Pipe characters in commit messages

Commit messages may contain `|`. The parser splits on `|` and re-joins the tail with `|` to
recover the full message:

```typescript
const [sha, date, author, ...messageParts] = parts;
const message = messageParts.join('|').trim();
```

Do not simplify this to a fixed-index split without testing against commits whose messages
contain `|`.

### Large binary repos and maxBuffer

`gitExec()` sets `maxBuffer: 50 * 1024 * 1024` (50 MB). Repos with extremely long histories
(100k+ commits with long messages) could exceed this. The error surfaces as `Error: stdout
maxBuffer length exceeded`. A workaround is to use `--since`/`--until` to split the extraction
into chunks. A streaming parser is a possible future improvement but has not been implemented.

### `--branches` does not support glob patterns

The `--branches` option passes its value as a single positional argument to `git log`. Git
supports glob patterns like `'feature/*'` for log, but those require shell globbing or passing
multiple `--branches=` flags. The current interface does not support multi-branch globs.
