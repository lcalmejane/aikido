---
name: aikido-atx
description: "Use when running an AWS Transform custom (atx) transformation under AI-KIDO control, or exporting an AI-KIDO command or Skill as an atx transformation definition. Do NOT use for refactoring the local tools can do, or running atx without an approved plan."
---

## Cowork execution boundary

Before following the canonical instructions, verify that the plugin root `${CLAUDE_PLUGIN_ROOT}` resolves to a readable installed package. Resolve relative references from the canonical source file, not this generated wrapper. Use only tools actually exposed in this Cowork session; Claude Code tool names do not prove that those tools are available here.

Before any project write, confirm the user-selected persistent project folder and its access permissions. Do not assume `${CLAUDE_PROJECT_DIR}`, a host filesystem path, or a temporary session directory is the intended project. Bootstrap, migration, update and removal additionally require an available command tool and Node.js. Use the packaged runtime with explicit `--root` and `--package` paths where applicable; review its plan and obtain confirmation of the exact plan ID before applying it. Do not replace the runtime with manual copies.

For `/aikido:init-aikido` without an installed lock, first choose STANDARD, LIGHT or UNSET with the user and run `node "<plugin-root>/scripts/bootstrap-plan.mjs" --root "<project-root>" --package "<plugin-root>" --mode <mode>`. Apply only after confirmation using `--apply --confirm <plan-id>`, then follow the canonical initialization command.

If a required path, tool, runtime or permission is unavailable, stop before writing and report `AIKIDO_COWORK_UNAVAILABLE` with the missing prerequisite. Do not install dependencies, change permissions or claim success to bypass the restriction. Never write into the plugin cache. These are prompt instructions, not a host-enforced sandbox.

When the project has `.aikido/lock.json`, prefer its installed `.aikido/hard_points/` source. Otherwise read the bundled source at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/system/aikido-atx/SKILL.md`. Never write into the plugin cache.


# AI-KIDO for AWS Transform custom (atx)

`atx` sends code to AWS and bills agent minutes. Every action below first prints a
plan and runs only with `--confirm <planId>`, after the user approved that plan.
Run `node <skill-dir>/aikido-atx.mjs <action>` with Node 24+ from the project root.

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

The [atx-transformation workflow](../../workflows/atx-transformation/1.0.0.workflow.md)
chains plan, approval, transformation and scored review.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](references/contract.schema.json)).
