---
name: integration
description: "Use when integrating task branches (task/<task>/<attempt>, one worktree each) into a project branch: list them, predict conflicts and the best order, rebase, integrate, write without commit, discard, restack the others after an integration, and resolve conflicts through explicit choices. Do NOT use for pushing, for branches that are not task branches, or to resolve a conflict without showing the choice."
---

## Cowork execution boundary

Before following the canonical instructions, verify that the plugin root `${CLAUDE_PLUGIN_ROOT}` resolves to a readable installed package. Resolve relative references from the canonical source file, not this generated wrapper. Use only tools actually exposed in this Cowork session; Claude Code tool names do not prove that those tools are available here.

Before any project write, confirm the user-selected persistent project folder and its access permissions. Do not assume `${CLAUDE_PROJECT_DIR}`, a host filesystem path, or a temporary session directory is the intended project. Bootstrap, migration, update and removal additionally require an available command tool and Node.js. Use the packaged runtime with explicit `--root` and `--package` paths where applicable; review its plan and obtain confirmation of the exact plan ID before applying it. Do not replace the runtime with manual copies.

For `/aikido:init-aikido` without an installed lock, first choose STANDARD, LIGHT or UNSET with the user and run `node "<plugin-root>/scripts/bootstrap-plan.mjs" --root "<project-root>" --package "<plugin-root>" --mode <mode>`. Apply only after confirmation using `--apply --confirm <plan-id>`, then follow the canonical initialization command.

If a required path, tool, runtime or permission is unavailable, stop before writing and report `AIKIDO_COWORK_UNAVAILABLE` with the missing prerequisite. Do not install dependencies, change permissions or claim success to bypass the restriction. Never write into the plugin cache. These are prompt instructions, not a host-enforced sandbox.

When the project has `.aikido/lock.json`, prefer its installed `.aikido/hard_points/` source. Otherwise read the bundled source at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/system/integration/SKILL.md`. Never write into the plugin cache.


# Integration - System Skill

Runtime: Node.js 24+ (`.mjs`, no dependency) and git 2.38+, per the
[Default Tooling Standard](../Skills.md#default-tooling-standard-nodejs).
Used by [`/aikido-integrate`](../../commands/aikido-integrate.md) and by Tatami Core Agent (same module, copied).

## Goal

Bring the work of tasks that ran in separate worktrees back into the project **cleanly**: linear history, the
person's uncommitted work never committed nor overwritten, a conflict always shown before anything is written. Every
step is a script; a model is used **only** to propose how to resolve a conflict, and that proposal is applied by the
script.

## Engine

`node .aikido/hard_points/system/integration/scripts/integrate.mjs <command> --repo <project> [options]`

One JSON object on stdout (`integration-result/1`). Exit `0` done, `2` conflict or refused, `1` error.

| Command | Writes | Use |
|---|---|---|
| `status [--onto B]` | no | Waiting tasks: files, prediction (`clean`, `conflict`, `merged`, `unchanged`), overlaps between tasks and with the person's changes |
| `check --branch T [--onto B]` | no | Would `T` merge cleanly onto `B`? |
| `order [--branches T]… [--onto B]` | no | Integration order: tasks without overlap first, each simulated on top of the previous ones |
| `integrate --branch T [--into B] [--squash --message M]` | yes | Rebase `T` onto `B` in its worktree, then fast-forward `B`. Stops on conflict |
| `apply --branch T [--three-way]` | yes | Write the task's changes into the working tree, without a commit |
| `rebase --branch T [--onto B]` | yes | Rebase only (keeps the task ready); stops on conflict |
| `conflicts --branch T` | no | Open conflicts per file and per hunk: `current` (target side), `base`, `task` |
| `resolve --branch T --input F\|-` | yes | Apply the choices (JSON below), continue the rebase; may stop on the next conflict |
| `abort --branch T` | yes | Cancel an open rebase; the task is back as it was |
| `discard --branch T [--force]` | yes | Remove worktree and branch; refused while not integrated unless `--force` |
| `restack [--onto B] [--except T]…` | yes | After an integration: rebase the other waiting tasks aimed at `B`; a conflicting one is left as it was and listed |
| `setTarget --branch T --target B` | config | Record the branch a task is aimed at (read by `restack`) |

`B` defaults to the branch checked out in `--repo`. Writing commands take a per-repository lock (one integration at a
time, across processes and people).

## Choose the route

1. Run `status`. Nothing waiting → stop.
2. Several tasks → run `order`, integrate in that order.
3. For each task:
   - prediction `clean` → `integrate` (add `--squash --message` for one commit per task);
   - prediction `conflict` → `integrate`; on `conflict`, go to **Resolve**;
   - the person wants to review before committing → `apply` (no commit), they commit themselves;
   - `touchesYourChanges` not empty → ask the person to commit or stash first (both `integrate` and `apply` refuse).
4. After each integration → `restack --except <integrated>` so the other tasks stay ready. Report each `conflict`.
5. Integrated tasks → `discard`.

## Resolve

1. `conflicts --branch T` gives, per file, `kind`, `choices` and `hunks` (`index`, `current`, `base`, `task`).
2. Propose one choice per hunk, or per file when it has no hunk (deleted on one side, binary), and **show it**:
   `current`, `task`, `both` (current then task), `base`, or `custom` with the merged text. Keep both intents when they
   do not contradict; otherwise ask the person.
3. After confirmation, write the choices and run `resolve`:

```json
[{ "path": "auth.js", "hunks": [{ "index": 0, "take": "custom", "text": "ligne2 version A et B\n" }] },
 { "path": "notes.md", "take": "task" }]
```

4. `resolve` refuses when a file or a hunk has no choice, or when conflict markers remain. When it stops again on the
   task's next commit, repeat. `abort` at any time.
5. Then `integrate` again: the task is now based on the target.

## Rules

- Never push, never force-update a branch other than the task branch, never rewrite the target's history.
- The working-tree snapshot (`AI-KIDO: working tree snapshot` or `Tatami: working tree snapshot`, first commit of a
  task started on uncommitted work) is excluded from every integration: the person's work stays theirs.
- A task still running (uncommitted changes in its worktree) is never rebased by `restack`.
- A conflict is never resolved without showing the choices; the script, not the model, writes the files.

## Related

- [`/aikido-integrate`](../../commands/aikido-integrate.md) — guided integration with confirmation.
- [Task Store](../task-store/SKILL.md) — cards record the integration outcome (`recordIntegration`).

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](references/contract.schema.json)).
