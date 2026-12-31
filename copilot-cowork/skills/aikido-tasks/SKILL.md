---
name: aikido-tasks
description: "Use when creating, launching, scheduling, stopping, deleting or tracking AI-KIDO task cards and workflows, with or without Tatami Core Agent. Do NOT use for Memory Bank documents or editing the Task Store JSON directly."
license: MIT (c) 2025-2026 DEDALE-SOFTWARE SAS, see LICENSE.txt
metadata:
  category: productivity
  icon: TaskListLtr
  plugin: aikido
  source: "AI-KIDO 1.6.5 system skill aikido-tasks; commands aikido-show-tasks, aikido-launch-task, aikido-schedule-task, aikido-stop-task, aikido-resume-task, aikido-delete-task, aikido-sync-tasks, aikido-core-agent-config"
---

# AI-KIDO Tasks and Workflows

Drive cards and workflows only through `aikido task ...`, or the installed
`task-store/task.mjs` with Node 24+. Never edit card or workflow files by hand.
Start with `aikido task host status` to see which modules are present.

## Modules are optional

Each command detects Tatami Core Agent on every run. A card is handled where it
lives: Core Agent cards are piloted on the Core Agent, local cards stay local.
Without a Core Agent the agents of the current CLI do the work, driven by the local
store; only `launch`, `schedule` and the commands marked Core Agent need a host. `--local` forces local operation. A Core Agent that
is configured but stopped or refused is reported as `host_unavailable`: never work
locally without `--local`. Every answer names its `route`.

## Cards

| Goal | Command |
|---|---|
| List, inspect, history | `task list`, `task show <id>`, `task events <id>` |
| Create or edit | `task create --file <json>`, `task update <id> --file <json>` |
| Work locally from start to end | `task next`, `task start <id>`, `task deliver <id>`, `task finish <id>`: [local path](.aikido/hard_points/system/task-store/SKILL.md#local-path-the-store-organises-the-agents-of-this-cli-work) |
| Launch on the Core Agent | `task launch --prompt-file <file> [--title <t>] [--workflow <id>] [--agent <path>] [--target <id>]` |
| Move a local card to the Core Agent and launch it | `task launch <id>` |
| Schedule | `task schedule <id> --at <iso> [--timezone <tz>]`, `task unschedule <id>` |
| Stop, pause, resume, cancel | `task stop <id>`, `task pause <id>`, `task resume <id>`, `task cancel <id>` |
| Validate, close | `task accept <id> --accepted true`, `task done <id>` |
| Archive, restore, delete | `task archive <id>`, `task restore <id>`, `task delete <id> --confirm` |
| Move waiting local cards to the Core Agent | `task sync --confirm` |
| Send an AI-KIDO plan to the Core Agent backlog | `task plan send --file <plan.json>` (preview), then `--confirm`; sending it again creates nothing new |
| Link or unlink cards | `task link <id> --after <task id> [--until accepted] [--join all|any]`, `task unlink <id> --after <task id>` |
| Check capabilities before launching | `task preflight --file <needs.json>` (verdict and state per need; `--full` for details) |
| Repeat a task (Core Agent only) | `task series list`, `task series save --file <series.json>` (`task-series/1`: rhythm, end by count, date or token budget, `missed: ask|run|skip`, `stopAfterFailures`), `task series pause|resume|skip|run <id>`, `task series delete <id> --confirm` |
| Act on several Core Agent cards | `task bulk <launch\|accept\|pause\|interrupt\|cancel\|archive\|restore\|delete\|priority> --ids <id,id>` or a filter (`--state <s[,s]>`, `--workflow`, `--backlog`, `--archived true\|false`, `--text`), `--value <n>` for priority: preview first (command or refusal per card, digest), then the same command with `--confirm <digest>` (`task-bulk/1`, the board's bulk bar and the `cards_bulk` MCP tool follow the same rules) |
| Retry a launch safely | `task launch ... --command-id <key>` (same key, same card) |
| Get a remote task's result on this workstation | `task result show <id>`, then `task result pull <id>` (preview) and `task result pull <id> --digest <digest>` (writes, no commit); offline: `task result pull --file <bundle.json>` |

Work on cards with [one lead agent per card](.aikido/hard_points/system/task-store/SKILL.md#one-lead-agent-per-card), local cards included.

Keep prompts in private files outside the checkout. A card is created
when the user asks for cards; once asked, the local path runs without further
confirmation. On a host, before any change (`launch`, `schedule`, `stop`, `resume`, `delete`, `sync`, `series save|run|delete`, `result pull --digest`),
show a preview (`task show <id>`, `task list`) and get the user's confirmation.
If the `aikido` CLI and the installed `task.mjs` (Node 24+) are both unavailable, stop and report it; do not edit card files by hand.

## Workflows

`workflow list|show <id>`, `workflow save --file <draft.json>`,
`workflow delete <id> --confirm`, `workflow sync`. Method templates live in
`.aikido/hard_points/workflows/` (read-only), project templates in
`.aikido/gen/workflows/`. Details: [task store contract](.aikido/hard_points/system/task-store/task-store.md).

## Remote Core Agent

`task config core-agent show|set|clear`. Pass the token with `--token-env <VARIABLE>`
or `--token-file <file>`, never as a value. Environment alternative:
`AIKIDO_CORE_AGENT_URL`, `AIKIDO_CORE_AGENT_TOKEN`, `AIKIDO_CORE_AGENT_PROJECT`.

A task launched on a remote Core Agent starts from this workstation's state (branch,
uncommitted and untracked files): the files that differ are sent for that task only,
into its own space, never into the server's shared copy (`--no-seed` starts from the
server's copy). Nothing else leaves the workstation; results come back only through
`task result pull`, after a preview.

## Execution contract

1. Outside the local path, preview every write and apply it only after the user's confirmation.
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](references/contract.schema.json)).

## AI-KIDO commands served by this Skill

The user asks in plain words; no slash command is typed.

| Command | Purpose |
|---|---|
| [aikido-show-tasks](commands/aikido-show-tasks.md) | List or inspect private task cards without mutating their state. Do NOT use for changing a card state; use the task commands that mutate. |
| [aikido-launch-task](commands/aikido-launch-task.md) | Launch an explicitly requested private task with the agents of the current CLI, or on the Core Agent when present. Do NOT use for creating a plan, scheduling for later or resuming a waiting task. |
| [aikido-schedule-task](commands/aikido-schedule-task.md) | Schedule an explicitly requested private task through a verified authenticated Core host action. Do NOT use for immediate launches or recurring cloud schedules outside the Task Store. |
| [aikido-stop-task](commands/aikido-stop-task.md) | Stop a running private task, on the Core Agent when it runs there. Do NOT use for deleting a task or undoing work already done. |
| [aikido-resume-task](commands/aikido-resume-task.md) | Resume a waiting task with a revision-checked state change. Do NOT use for starting a new task, retrying unknown effects blindly or bypassing a rejection acknowledgement. |
| [aikido-delete-task](commands/aikido-delete-task.md) | Permanently delete a finished, cancelled or archived private task. Do NOT use for running or waiting tasks (stop them first) or editing card files. |
| [aikido-sync-tasks](commands/aikido-sync-tasks.md) | Move waiting local cards to the Core Agent. Do NOT use for launching work or syncing running cards. |
| [aikido-core-agent-config](commands/aikido-core-agent-config.md) | Show, save or clear the connection used to reach a remote Tatami Core Agent. Do NOT use for launching tasks or storing tokens in files; tokens stay in environment variables. |
