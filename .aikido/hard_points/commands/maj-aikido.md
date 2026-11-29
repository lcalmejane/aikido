---
name: maj-aikido
description: "Update or synchronize AI-KIDO with reviewed sources and approved plans. Do NOT use to initialize a new project."
hosts: all
---

# /maj-aikido

> **Version**: 1.6.0 | **Architecture**: Modular Plans V2.0 | **Role**: Orchestrator

## Fiche

Synchronize the current AI-KIDO project or update it from a user-selected
source. Preserve local content, execute only the authorized applicable route
and report verified results. Never execute a blocked or historical plan, infer
success from a prepared request, or confuse adopting an installation with
updating it.

**Preview and confirmation**: every write follows the preview and explicit approval steps below; nothing is written before approval. If a required tool, CLI, rule file or source is unavailable, stop and report it.

## Usage and preparation

- `/maj-aikido` synchronizes the current project after a rebase.
- `/maj-aikido --update` (or `-u`) selects an external source.

Apply the [Kimono capability gate](../system/search/SKILL.md#kimono-capability-gate).
Supply verified tool names to the packaged update/check runtime; preview
detection without writes and refresh flags only during an approved update.
Forward verified status and permitted bindings to workers; report explicit
native search fallback. Do not infer worker capabilities from the coordinator.

Select and validate SOURCE and TARGET using
[source selection](references/maj-source-selection.md). Show the mode, paths,
source type and detected version; preserve them in host context. For a package
use [the package path](references/maj-package-update.md) and stop after that
flow; never enter the legacy repository plan chain.

## Repository plan chain

For Git, local, archive or SYNC routes, verify each required plan exists. Read
and execute the selected branch of every plan in order, without skipping
required gates, invoking unrelated examples or claiming unperformed work.
Create a dedicated subtask for each plan using an actually available authorized
executor; if the host cannot provide one, report the limitation and stop.
Carry validated inputs, results and logs between plans, and verify success
conditions before advancing. Never run these dependent plans in parallel.

1. Run [plan-beginning](../system/maj/plans/plan-beginning.md). A failed
   blocking phase stops the update. Preserve the exact verified backup path and
   detected versions; never treat a failed artifact as a backup.
2. Resolve the target release using the
   [release index](../system/maj/plans/release-index.md), not a hard-point
   format version. Follow its review, authorization and backup gates. A
   missing route, unknown release, unavailable package or blocked/historical
   plan stops the update; never skip directly to ending plans.
3. Execute `plan-ending-0.md` through `plan-ending-8.md` in order, respecting
   each plan's required or optional status. Ending-0 is mandatory. Execute
   only scripts for the chosen branch and check their exit codes. A nonblocking
   warning is reported; a blocking failure stops subsequent plans.

For ending-0, `ending-0-fusion.mjs start` prepares the request; supply the exact
host-exposed dispatch tool as `MAJ_DISPATCH_TOOL`. The host dispatches an
authorized fusion executor, reviews results, writes the specified acceptance
manifest and runs `accept`, then `resume`/`status` with the same work directory.
Node does not invoke the agent. **ending-0 exit 2/pending → Suspend** and return
the host's dispatch, review and acceptance actions. Continue to ending-1 only
after a fresh verified resume/status or revalidated zero differences; a
generic sub-task `ok` message is insufficient. SKIP/MANUAL_LATER remain pending and
REPLACE is refused; resume the existing request rather than restarting it.

## Errors and report

For a blocking error, report the phase, exact error, affected paths and
completed actions. Run [diagnostics](../system/maj/plans/plan-ending-10.md)
only if its prerequisites and host tools permit it. Identify a recovery backup
only by the exact path recorded after successful creation and verification.
Preview affected paths and overwrites, then obtain explicit approval before a
verified host restore action. If no safe action or backup exists, stop and
report manual recovery requirements. Never use wildcard extraction, read a
failed artifact or execute shell-generated recovery commands.

Report actual plans, version before/after, paths, generated files, backup,
warnings, validation and pending actions. Do not show a success banner until
the selected route and all blocking checks have completed.

## References

- [Update plans](../system/maj/plans/) · [Plan guide](../system/maj/plans/README.md)
- [Update skill](../system/maj/SKILL.md) · [Update controller](../agents/agent-aikido-update-controller.md)

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../system/orchestrator/contract.schema.json)).
