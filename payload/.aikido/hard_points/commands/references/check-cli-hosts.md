# /check-cli — other hosts and legacy alias

Loaded by [the command](../check-cli.md).

## All installed CLIs

`/check-cli` audits the calling host. To wrap every assistant CLI installed on the
machine or in the workspace, use the host-sync entry point
`.aikido/hard_points/system/host-sync/host-sync.mjs` (or `aikido sync` / `aikido check`
from the npm package). It detects CLIs from `PATH` and editor extensions only, then
runs the retained runtime once per detected host. It never writes outside the
catalog-declared targets. Use `--check` or `--dry-run` first.

## Legacy command

`/check-claude` is a strict alias for this full pipeline with
`--host claude-code`. Its Claude-specific instruction checks include the
managed `CLAUDE.md` block and preserve content outside that block; do not run
a second, independent legacy wrapper-generation workflow.

## Resolving conflicts

Never end on a bare conflict. For each entry with `resolutions`, show the file,
the reason and the difference with the AI-KIDO version, recommend one choice and
ask the user: **accept** (`--accept file,...`: the AI-KIDO version replaces it, or an
obsolete wrapper is removed; the local file is saved first in
`.aikido/backups/check-cli/`) or **keep** (`--keep file,...`: the local file stays
and is listed in `kept`, not as a conflict, until it or the AI-KIDO version changes;
the choice is local to this machine). Preview with `--repair --dry-run` plus these
options, apply after approval, then run the check again. A conflict without
`resolutions` (mode file, symlink, malformed block, collision) needs a manual fix:
name the exact lines.
