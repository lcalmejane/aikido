---
name: aikido-atx
description: "Use when running an AWS Transform custom (atx) transformation under AI-KIDO control, or exporting an AI-KIDO command or Skill as an atx transformation definition. Do NOT use for refactoring the local tools can do, or running atx without an approved plan."
---
When the project has `.aikido/lock.json`, prefer its installed `.aikido/hard_points/` source. Otherwise read the bundled source at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/system/aikido-atx/SKILL.md`. Never write into the plugin cache. Without a project installation, relative paths and script names below are in `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/system/aikido-atx/`.


# AI-KIDO for AWS Transform custom (atx)

`atx` sends code to AWS and bills agent minutes. Every action below first prints a
plan and runs only with `--confirm <planId>`, after the user approved that plan.
Run `node ${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/system/aikido-atx/aikido-atx.mjs <action>` with Node 24+ from the project root.

| Action | Effect |
|---|---|
| `status` | Is `atx` installed, and which version; read-only |
| `exec --name TD --repo DIR --limit MINUTES [--tv V] [--build TEXT] [--verify JSON] [--learn] [--autonomous]` | Run one transformation |
| `export --source FILE_OR_DIR --name TD --out DIR` | Write a local definition (`SKILL.md`, `references/`, `scripts/`) |
| `draft --name TD --dir DIR --description TEXT` | Save it as a draft in the AWS registry (expires after 30 days) |
| `publish --name TD --tv VERSION` | Publish a reviewed draft version |

## Rules

- `--repo` must be a clean Git work tree on a branch other than `main` or `master`.
- `--limit` (agent minutes) is mandatory. Lessons are not extracted unless `--learn`.
- `--autonomous` adds `-x -t`: no tool prompt, and `alwaysPromptCommands` is not enforced.
  Use it only when the user asked for it in an isolated environment; recommend
  `deniedTools` in `~/.aws/atx/trust-settings.yaml`. Never edit that file.
- `--verify '["npm","test"]'` runs independently after `atx`, without a shell. The exit
  code of `atx -x` is not proof: it is 0 even when the agent reports a failure. Report
  `unverified` without `--verify`, and `failed` when it fails or nothing changed.
- Never commit, push or publish the result here; hand it to the scored review.
- `draft` and `publish` send content outside the machine: ask for each one separately.
- Export reads only `.aikido/hard_points/` and `.aikido/gen/`; review `unresolvedLinks`
  before saving a draft.

The [atx-transformation workflow](../../payload/.aikido/hard_points/workflows/atx-transformation/1.0.0.workflow.md)
chains plan, approval, transformation and scored review.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../../payload/.aikido/hard_points/system/orchestrator/contract.schema.json)).
