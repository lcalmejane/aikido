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

