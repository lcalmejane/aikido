---
description: Create and register an immutable declarative AI-KIDO workflow version. Do NOT use for workflow/2 drafts edited by hand; use /workflow-new.
hosts: all
---

# /aikido-create-workflow

## Fiche

Apply the [aikido-workflow skill](.aikido/hard_points/system/aikido-workflow/SKILL.md).

1. Define a `workflow/2` definition (a `.workflow.md` file or its JSON block) with a
   stable `id`, semantic `version`, an `entry` state and reachable states ending on a
   `terminal` state. A draft for the Core Agent lists ordered steps typed `plan`,
   `dispatch` (exactly one), `verify`, `approve` or `wait`; it becomes a Full Auto
   workflow, or one with approval when it has an `approve` step.
2. Use only state types `task`, `choice`, `parallel`, `wait`, `approval` and
   `terminal`. Every loop is bounded (`limits.maxAttempts` or a choice leaving it);
   include no inline JavaScript, shell, credentials or permissions.
3. Save through the deterministic command, which uses Tatami Core Agent when it
   is present and the knowledge base otherwise:
   `aikido task workflow save --file <draft-json>`. Check the route with
   `aikido task host status`.
4. Before saving, show a preview (diagram and `test` report) and ask the user to confirm.
   A workflow made during local work is saved once `validate` and `test` pass, without confirmation. Show the resulting `id`, version and SHA-256 snapshot. A published version
   is immutable; changes require a new version.
5. Do not execute workflow hooks unless a host has registered and authorized
   the referenced module. Hook commands are bounded typed requests, not direct
   file writes.
6. If the `aikido` CLI and the Core Agent workflow tools are both unavailable, stop and report it.

## Execution contract

1. Outside local work, preview every write and apply it only after the user's confirmation.
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).
