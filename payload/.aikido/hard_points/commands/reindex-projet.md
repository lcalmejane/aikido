---
name: reindex-projet
description: "Rebuild the current project's complete structure index. Do NOT use for subtree-only indexing or to claim structural validation."
hosts: all
---

# /reindex-projet

Apply the [structure skill](../system/structure/SKILL.md).

## Fiche

- **Role**: rebuild the V3.1 structure index through `agent-aikido-projet-index`
  or, if unavailable, the same generator directly.
- **Input**: current project root; Node.js 24+ and Git required.
- **Output**: completion/errors and, on success, count and statistics from
  `.aikido/hard_points/system/structure/index.json`.
- **Boundary**: no subtree-only rebuild; no implied structural validation.

## Workflow

1. Preview: state the project root and that `index.json` will be replaced; get confirmation.
2. `/reindex-projet` rebuilds the entire current project. If the historical
   optional subtree argument is supplied, explain this and obtain approval
   before proceeding; never silently index another root.
3. Use an exposed host direct-process action to launch Node with the absolute
   path of `.aikido/hard_points/system/structure/scripts/generate-all-indexes-v3.1.mjs`
   as sole argv argument; set working directory and `PROJECT_ROOT` to the
   current project root. Do not use shell, pipeline or command string.
   `host-actions.mjs` is a library, not an automatically registered Tool. If
   direct argv execution is unavailable, report the limitation and stop.
4. Prevent concurrent index readers and writers. Wait for completion, inspect
   exit code, report errors or index statistics. Generation is sequential;
   publication rolls back ordinary errors but is not crash-atomic across files.
   No background agent or tracking log is guaranteed. See the
   [structure skill](../system/structure/SKILL.md) for exclusions and limits.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../system/orchestrator/contract.schema.json)).
