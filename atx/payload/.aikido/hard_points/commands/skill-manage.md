---
name: skill-manage
description: "Search and manage installed skills through an explicitly approved human action. Do NOT use to create a skill or install an MCP server."
hosts: all !copilot-cowork
---

# /skill-manage

## Fiche

Search, install, update and uninstall skills from a configured Git catalog or
group, with user review and confirmation before changes. This command is a
human-initiated workflow, not authorization for an autonomous agent or MCP
tool to search and install skills. `/skill-get`, `/skill-update` and
`/skill-uninstall` remain shortcuts. Do not silently overwrite a skill,
manually modified command, mapping or backup.

**Preview and confirmation**: every write follows the preview and explicit approval steps below; nothing is written before approval. If a required tool, CLI, rule file or source is unavailable, stop and report it.

## Configuration and discovery

Read [skills.cfg](../configuration/skills.cfg), apply CLI and environment
overrides, and show active configuration with credentials masked. A token
comes from `AIKIDO_GIT_TOKEN` or untracked `skills.local.cfg`; never put it in
a command line, URL, log or versioned file. Ask for missing configuration
without requesting the secret in conversation. The default source is
`GIT_GROUP`, layout `auto` and target `.aikido/hard_points/system`; honor
configured branch, conflict and display settings.

An absolute local catalog may be a Git checkout or a downloaded folder. The
engine identifies non-Git content by digest, detects changes and reports
`versionChange` and warnings; show regressions and local provenance to the
user. Never modify the source. Catalogs contain `catalog.json` and may
declare external skill repositories in `sources.json`; import only skills,
not hooks, MCP servers or plugin agents.

The `group` layout has one repository per skill and is not supported by the
catalog engine. Explain the limitation, show the exact intended operations and
their effects, and wait for approval before any group operation. Use the group
API for discovery, then inspect the selected source and its file list. Preview
downloads, conflicts, backup, affected paths, registrations and deletions;
apply only after confirmation, without running downloaded scripts. A failed
download, absent `SKILL.md`, unresolved conflict or unsafe target blocks the
operation. Never use a destructive Git reset or recursive deletion of an
unchecked path.

## Catalog engine

Use the [deterministic engine](../system/skill-manage/skill-manage.mjs),
Node.js 24+, with one JSON object on stdout and nonzero exit on error:

```text
node .aikido/hard_points/system/skill-manage/skill-manage.mjs <config|list|search|get|update|uninstall> [options]
```

For catalog sources, do not manually clone, copy, move, remove or write into
`TARGET_DIR`. Read the engine's result, surface errors and ask the user when
needed. Engine options include `--query`, `--scope local|remote|all`,
`--source ID|all|catalog`, `--name`, `--group`, `--target`, `--branch`,
`--on-conflict update|reinstall|skip|ask`, `--dry-run`, `--purge` and
`--sync-hosts`.

The engine validates names and workspace target, rejects credential-bearing
URLs, symlinks, oversized sources and missing `SKILL.md`, stages changes and
records provenance. It keeps previous copies under `.backups/` unless
explicitly purged, and never executes skill scripts. Installed or updated
skills are checked against the [Node tooling standard](../system/Skills.md#default-tooling-standard-nodejs);
report non-Node scripts as deviations without rewriting third-party content.

## Actions

1. **Search**: obtain a query and scope from the user; call `search` and
   present local and remote results with source and installed status. Report
   remote errors; if local results remain available, identify them as partial.
   The user may inspect details, request a new search, explicitly choose a
   skill to install, or cancel.
2. **Get**: obtain the exact name and source, then request `get --dry-run`.
   If `confirmation_required`, show `fileList` and `scripts`; only after
   explicit approval repeat with `--confirm-third-party`. A catalog entry
   delivered by its tool returns `delivered_by_tool` and writes nothing:
   check the tool (`package`, at least `minVersion`), replace `<host>` with
   the calling host, show the `command`, and run that tool's preview then
   confirmation only after the user's approval. Show provenance,
   version changes, target, files, backups and any `conflict`. A conflict is
   never overwritten silently: ask whether to update, reinstall, skip or
   cancel; `--force` requires explicit approval. Confirm the final preview
   before the writing call.
3. **Update**: inventory installed skills and ask for the target or `all`.
   Preview each selected update with `--dry-run`, including source changes,
   warnings, backups and conflicts. Ask for confirmation before writing; show
   `up_to_date`, failures and partial results individually. Third-party and
   collision safeguards apply as for get.
4. **Uninstall**: inventory the selected skill, dependencies, registered
   commands, mappings and backups; preview with `--dry-run`. Confirm the
   specific removals. Preserve manually modified command files and customized
   wrappers unless individually approved; `--purge` requires explicit
   approval for the listed backups and does not authorize unrelated deletion.
   Inspect uninstall instructions without executing shell scripts. Report
   dependencies, preserved files and conflicts.

For every real catalog write, pass `--sync-hosts`; it is ignored during
dry-run. The engine discovers eligible installed hosts and remembered hosts
through [host-sync](../system/host-sync/host-sync.mjs), without spawning the
detected executables. Report each `hostSync.results[].status` and
`hostSync.status`; customized wrappers are preserved, and `runtime-missing`
means the user can run `aikido sync` or `/check-cli` once. Hints for a
workspace directory without an installed CLI are not permission to sync it.

## Registration and report

After `installed`, `up_to_date`, or `uninstalled`, run the `/check-cli`
registration gate for the calling CLI, even when an update reports `up_to_date`:
wrappers may be independently missing, stale or customized. Identify the
calling host from its active context, never from model choice or directories;
if ambiguous, ask for a host ID from the distribution catalog.
When `hostSync.status` is `ok`, confirm the calling host is covered. Otherwise
run `/check-cli --check`, preview missing or stale wrappers, and apply repairs
or clean managed-wrapper removal only after approval. Preserve customizations
and report conflicts; never force-replace an unmarked wrapper.

The host synchronization refreshes `tools.md`, where agents find the commands of
the installed modules.

Synchronize the relevant skill and command registries without duplicates,
validate changed definitions and report missing or failed checks. Show the
operation, source, paths, version change, backups, registrations, host-sync
results, warnings and failures. Do not claim completion for a partial
operation.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../system/orchestrator/contract.schema.json)).
