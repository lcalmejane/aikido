---
description: Resume a waiting task with a revision-checked state change. Do NOT use for starting a new task, retrying unknown effects blindly or bypassing a rejection acknowledgement.
hosts: all
---

# /aikido-resume-task

Apply the [aikido-tasks skill](.aikido/hard_points/system/aikido-tasks/SKILL.md).

1. Preview the task (`aikido task show <id>`) and verify its current revision, waiting reason, dependencies,
   actor scope, route and any outstanding approval; ask the user to confirm the resume.
2. For ordinary waits, run `aikido task resume <id> --revision <n>` (or the
   installed Task Store Skill's `task.mjs` with Node 24). For a rejection,
   require explicit reviewer acknowledgement:
   `aikido task resume <id> --revision <n> --acknowledge-rejection`.
3. Resuming changes the card to `ready`; it does not dispatch or guarantee a
   wakeup. The authenticated selected host must separately authorize and
   dispatch it; AI-KIDO has no resident scheduler.
4. If a prior attempt has unknown effects, reconcile those effects before
   creating a new attempt. Retries are new attempts on the same task.
5. If the `aikido` CLI and the installed `task.mjs` (Node 24+) are both unavailable, stop and report it; do not edit card files by hand.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).
