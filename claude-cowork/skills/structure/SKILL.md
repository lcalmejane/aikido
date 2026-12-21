---
name: structure
description: "Use when generating, checking or cleaning the project tree index (index V3.1, incremental update, orphan cleanup, broken links). Do NOT use for editing document content or for Memory Bank balancing (agent-aikido-balancer)."
---

## Cowork execution boundary

Before following the canonical instructions, verify that the plugin root `${CLAUDE_PLUGIN_ROOT}` resolves to a readable installed package. Resolve relative references from the canonical source file, not this generated wrapper. Use only tools actually exposed in this Cowork session; Claude Code tool names do not prove that those tools are available here.

Before any project write, confirm the user-selected persistent project folder and its access permissions. Do not assume `${CLAUDE_PROJECT_DIR}`, a host filesystem path, or a temporary session directory is the intended project. Bootstrap, migration, update and removal additionally require an available command tool and Node.js. Use the packaged runtime with explicit `--root` and `--package` paths where applicable; review its plan and obtain confirmation of the exact plan ID before applying it. Do not replace the runtime with manual copies.

For `/aikido:init-aikido` without an installed lock, first choose STANDARD, LIGHT or UNSET with the user and run `node "<plugin-root>/scripts/bootstrap-plan.mjs" --root "<project-root>" --package "<plugin-root>" --mode <mode>`. Apply only after confirmation using `--apply --confirm <plan-id>`, then follow the canonical initialization command.

If a required path, tool, runtime or permission is unavailable, stop before writing and report `AIKIDO_COWORK_UNAVAILABLE` with the missing prerequisite. Do not install dependencies, change permissions or claim success to bypass the restriction. Never write into the plugin cache. These are prompt instructions, not a host-enforced sandbox.

When the project has `.aikido/lock.json`, prefer its installed `.aikido/hard_points/` source. Otherwise read the bundled source at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/system/structure/SKILL.md`. Never write into the plugin cache.


# Structure – AI-KIDO Internal Skill

## Description
The AI-KIDO **"structure" Skill** is responsible for **generating, analysing, and maintaining the project directory and file tree structure**.
It ensures compliance with naming conventions, the tree depth defined in the hard points, and creates or removes necessary configuration artifacts.

## Metadata
```yaml
name: "Structure"
version: "1.6.4"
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
[Kimono capability gate](../search/SKILL.md#kimono-capability-gate); this tool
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
- **Index limits**: default cleanup updates by-id and selected master fields only; run `/reindex-projet` before relying on secondary indexes. `--rebuild` instead regenerates all indexes from the current tree, including newly visible files, and refreshes metadata. See [`/clean-index`](../../commands/clean-index.md).
## Associated Aikido Agents
- `agent-aikido-balancer` – ensures tree structure balance by applying depth and branching rules.
- `agent-aikido-maj-md-index` – updates navigation indexes after any structure modification.
- `agent-aikido-projet-index` – maintains the JSON index of the project structure.
- `agent-aikido-explore-all` – uses the **structure** Skill when it needs to analyse the global project structure.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](references/contract.schema.json)).
