---
description: Integrate task branches into the project, cleanly and in the right order, resolving conflicts through explicit choices. Do NOT use for pushing or for branches that are not task branches.
hosts: all
---

# /aikido-integrate

## Fiche

Follow the [integration skill](.aikido/hard_points/system/integration/SKILL.md). Arguments (optional): task branch names, `--into <branch>`,
`--squash`, `--apply` (write without commit).

1. Run `status`; with several tasks, run `order`. Show a short table: task, files, prediction, overlaps, and what
   touches the person's uncommitted changes.
2. Propose the route per task (integrate, apply, wait, discard) with its exact command, and ask for confirmation.
3. Run it. After each integration, run `restack --except <task>` and report tasks left in conflict.
4. On `conflict`: run `conflicts`, propose one choice per hunk (or per file), show it, and only after confirmation run
   `resolve` with those choices, then `integrate` again. Offer `abort` at every step.
5. Run `discard` on integrated tasks, and report the final `status`.

When the project is driven by Tatami Core Agent, prefer its card commands (`result-apply`, `result-discard`) so the
card records the outcome; they run the same engine.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).
