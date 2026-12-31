---
name: aikido-structure
description: "Use when generating, checking or cleaning the project tree index (index V3.1, incremental update, orphan cleanup, broken links). Do NOT use for editing document content or for Memory Bank balancing (agent-aikido-balancer)."
license: MIT (c) 2025-2026 DEDALE-SOFTWARE SAS, see LICENSE.txt
metadata:
  category: productivity
  icon: Folder
  plugin: aikido
  source: "AI-KIDO 1.6.5 system skill structure; commands reindex-projet, clean-index"
---

> **Packed Skill.** This host limits the files of a Skill, so the files referenced below are packed in `runtime.mjs`. First run `node <this-skill-folder>/runtime.mjs extract <work-dir>` (a writable folder outside this Skill), then resolve every relative path from `<work-dir>`.

# Structure – AI-KIDO Internal Skill

## Description
The AI-KIDO **"structure" Skill** is responsible for **generating, analysing, and maintaining the project directory and file tree structure**.
It ensures compliance with naming conventions, the tree depth defined in the hard points, and creates or removes necessary configuration artifacts.

## Metadata
```yaml
name: "Structure"
version: "1.6.5"
author: "AI-KIDO Team"
category: "System – Structure Management"
metadata_tokens: 102
```

## Instructions
### 0. Freshness of the prepared facts
- [`freshness.mjs`](scripts/freshness.mjs) `[root] [--write]`, no model: rewrites the *Project topology* of `tools.md` when the shape changed, and lists the lines of the settings page whose cited file changed since its checked commit. Run it at the start of a session or after a merge.
### 1. Scan the project tree structure
- Run the tree generation engine: [`generate-project-tree.mjs`](scripts/generate-project-tree.mjs)
- Analyse the JSON result to detect missing or extraneous directories.

### 2. Identify missing or extraneous directories
- Compare the current tree against conventions described in [`ARCHITECTURE-V3.md`](ARCHITECTURE-V3.md#L1) and [`ARCHITECTURE-V3.1-HASH-ID.md`](ARCHITECTURE-V3.1-HASH-ID.md#L1).
- Use [`clean-orphans.mjs`](scripts/clean-orphans.mjs) to find and remove orphaned by-id entries, not directories. Its former shell adapter has been removed.

### 3. Apply naming conventions and depth rules
- Inspect the tree against the documented maximum depth (5 levels) and folder-prefix rules. The master generator validates index references but does not check these structural conventions.
- Rename or move non-compliant folders following the rules in the architecture file.

### 4. Generate or remove necessary configuration files
- Create or update the main architecture file: [`ARCHITECTURE-V3.md`](ARCHITECTURE-V3.md#L1).
- Generate indexes with [`generate-all-indexes-v3.1.mjs`](scripts/generate-all-indexes-v3.1.mjs), invoked directly with Node.
- Format individual metadata lines with [`format-file-metadata.mjs`](scripts/format-file-metadata.mjs).

## Resources
Runtime: Node.js ≥24 and Git; see [engine notes](references/engine-notes.md) for Git ignore handling, publication, metadata parity, watcher and type mapping.

Scripts (`clean-orphans`, `generate-*`, `update-incremental`, `format-file-metadata`, `watch-*`) are listed with their options in [engine notes](references/engine-notes.md#scripts).

## Kimono structure provider (optional)

To only **list or navigate** the tree of a path (which files exist, their nature,
whether Kimono indexes them), prefer the optional Kimono tool `aikido_structure`
over generating `index.json`: it answers in a few hundred tokens and reflects the
caller's own snapshot. Apply the
[Kimono capability gate](.aikido/hard_points/system/search/SKILL.md#kimono-capability-gate); this tool
needs `aikido_snapshot` and `aikido_structure` (possibly namespaced), discovered
from the executor's real tools, never assumed. When absent, report Kimono OFF or
unknown with the runtime reason, then use the local index.

1. `aikido_snapshot` `begin`, then `aikido_structure` with `snapshotId`, `path`
   (subtree, no glob), `depth`, `type`, `idx` or `format: "text"` as needed.
2. Keep the returned `v` and pass it as `since`: `{unchanged: true}` means nothing
   moved; another user's change shows up after the next snapshot `begin`.
3. Folders are keys ending in `/`; a file is `[type, idx, size]` with `idx` 1 when
   Kimono indexes it. Kimono ignore rules apply (`.gitignore`, `exclude`, secrets,
   build output, `vendor`), so a few files the local script keeps may be absent.

The local scripts remain the fallback (tool missing, no snapshot, error) and are
required for what Kimono does not provide: `lines`, `modified` and `check_status`
of the V2.1 JSON, and every by-id/master index. Report the backend used.
For V2.1 `type` mapping see [engine notes](references/engine-notes.md#kimono-type-mapping).


## Usage
The agent invokes this Skill when a query relates to **project structure** or when a **structure change** is detected (e.g. directory added/removed).
The typical process is:
1. Need detection (user query or watch event).
2. Skill execution following the **Instructions** above.
3. Before any write or cleanup, show a preview (`--dry-run` report, target paths) and get the user's confirmation.
4. If Node.js, Git or the scripts are unavailable, stop and report it.
5. Return of a JSON report containing the actions performed and any points of attention.

## Notes
- **Stateless**: the Skill retains no state between invocations; it operates solely on the current state of the file system.
- **Scale**: no validated file-count or performance ceiling is claimed.
- **Encoding**: all outputs are in **UTF-8**.
- **Safety**: no script deletes project files outside `.aikido/hard_points/system/structure/` without explicit confirmation. An operation may remove its own uniquely created OS temporary directory.
- **Orphan cleanup**: run from the project root via `/clean-index`. Invalid JSON, incomplete batches, unsafe paths or symlinks stop cleanup. Staged replacements and rollback mitigate ordinary write failures, but are not crash-atomic; avoid concurrent changes. Project files are never deleted.
- **Details**: publication, by-id scope, project tree, metadata, watcher and compatibility are in [engine notes](references/engine-notes.md).
- **Index limits**: default cleanup updates by-id and selected master fields only; run `/reindex-projet` before relying on secondary indexes. `--rebuild` instead regenerates all indexes from the current tree, including newly visible files, and refreshes metadata. See [`/clean-index`](.aikido/hard_points/commands/clean-index.md).
## Associated Aikido Agents
- `agent-aikido-balancer` – ensures tree structure balance by applying depth and branching rules.
- `agent-aikido-maj-md-index` – updates navigation indexes after any structure modification.
- `agent-aikido-projet-index` – maintains the JSON index of the project structure.
- `agent-aikido-explore-all` – uses the **structure** Skill when it needs to analyse the global project structure.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](references/contract.schema.json)).

## AI-KIDO commands served by this Skill

The user asks in plain words; no slash command is typed.

| Command | Purpose |
|---|---|
| [reindex-projet](commands/reindex-projet.md) | Rebuild the current project's complete structure index. Do NOT use for subtree-only indexing or to claim structural validation. |
| [clean-index](commands/clean-index.md) | Remove orphaned entries from the V3.1 structure index or rebuild it. Do NOT use to delete project files or assert full index consistency. |
