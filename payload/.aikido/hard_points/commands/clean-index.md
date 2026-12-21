---
name: clean-index
description: "Remove orphaned entries from the V3.1 structure index or rebuild it. Do NOT use to delete project files or assert full index consistency."
hosts: all
---

# /clean-index

Apply the [structure skill](../system/structure/SKILL.md).

## Fiche

- **Role**: clean by-id entries whose project-relative paths no longer exist.
- **Input**: `/clean-index [--dry-run] [--confirm] [--verbose] [--rebuild]`.
- **Output**: engine report; project files are never deleted.
- **Boundary**: secondary indexes are not refreshed without a rebuild; no
  claim of full consistency even when no orphans are found.

## Workflow

1. Run from the project root using an exposed direct-process action: launch
   Node with absolute path
   `.aikido/hard_points/system/structure/scripts/clean-orphans.mjs` and each
   selected flag as a separate argv entry. Set working directory to project
   root; no shell or pipeline. `host-actions.mjs` is a library, not an
   automatically registered Tool. If direct argv is unavailable, report the
   limitation and stop. First run with `--dry-run` and show the scope, orphan
   summary and whether rebuilding is requested. Obtain explicit user approval
   before any mutation; if the request was only a dry run, stop after preview.
2. After approval, run the engine with `--confirm` and the approved flags.
   The engine asks before changes (`y`, `yes`, `o`, `oui` approve); if the
   host cannot provide the approved response to this prompt, stop instead of
   omitting `--confirm`. `--dry-run` takes precedence over `--confirm`.
   `--verbose` displays all valid and orphan paths rather than only orphan
   examples. `--rebuild` regenerates all indexes even when no orphan is found;
   flags can be combined.
3. The engine reads the master and all routed by-id batches before writing.
   Malformed JSON, invalid entries, unsafe paths, symlink components, incomplete
   indexes and numbers other than safe integers without decimal/exponent
   notation block rewriting. Missing master means nothing to clean: suggest
   `/reindex-projet`. Errors return nonzero; >10% orphans triggers a warning.
4. Without `--rebuild`, changed batches and their counts plus master by-id
   counts, total and last-check are updated; valid entries and other metadata
   remain. By-path, alphabetical, directory and type indexes, their routing
   and other statistics are neither refreshed nor checked. Run
   `/reindex-projet` after any cleanup before relying on secondary indexes,
   even below 10%.
5. With `--rebuild`, the same Node engine as `/reindex-projet` scans the tree,
   adds newly visible files and refreshes metadata, not just orphans. Git and
   Node.js 24+ are required. Dry-run only reports intent: it does not scan or
   test success. Confirm asks before rebuilding. An invalid or incomplete
   existing by-id index still blocks this command; `/reindex-projet` can
   rebuild without inspecting it first.
6. Use exclusive access to index and project tree: replacements are staged and
   ordinary write errors trigger rollback, but multi-file publication is not
   crash-atomic. Crash, concurrent modification or rollback failure may need
   `/reindex-projet`; symlink checks do not protect against hostile concurrent
   filesystem races. Related: `/analyse-aikido`, `/maj-aikido`; see
   [structure skill](../system/structure/SKILL.md).

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../system/orchestrator/contract.schema.json)).
