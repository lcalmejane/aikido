---
name: check-cli
description: "Audit and safely register all AI-KIDO distribution interfaces for the calling CLI. Do NOT use for installing packages or guessing the host from directories alone."
hosts: all !copilot-cowork
---

# /check-cli

## Fiche

Audit every project-level interface in the selected host distribution:
catalog agents/personas and commands (including `/check-cli` and its
`/check-claude` alias), bundled system Skills, separately installed Skills,
and host instruction/configuration surfaces. Use the packaged
`distribution/catalog.json`, templates and renderer runtime as the sole
inventory and layout source. Copilot also uses shared `AGENTS.md`; Claude Code
uses `CLAUDE.md`; Zoo/Roo modes use the catalog's `.roomodes` surface.

**Preview and confirmation**: write nothing before the dry-run and explicit approval below. If a tool or source is unavailable, stop and report it.

## Host identity

Use the **calling CLI's host identity**, not the selected model or presence of
`.claude/`, `.roo/`, `.github/`, or another host directory. Prefer the ID
supplied by the active command integration. If unavailable, ask the user to
select an ID from `distribution/catalog.json`; never guess. Pass it as `--host`.

## Execution

Inspect the current host's Node capability and version before using it. The
baseline is stable Node 24+; another host or executor having Node is not proof.
If absent, denied or failing, report the audit unavailable; never install Node
or change permissions automatically.

Prefer the package root supplied by the active host integration (for Claude
Code, its active plugin root). For a workspace-only installation, use
`.aikido/state/cli-runtime/<calling-host-id>/` when the installer has retained
the package there. The persistent package contains `scripts/check-cli.mjs`,
`lib/`, `templates/`, and `catalog.json`; validate it with its
`scripts/validate-package.mjs` before using it.
Do not search unrelated plugin caches or use a temporary build.
If neither package root, runtime nor catalog is
available, stop and report that fact; do not reconstruct wrappers by hand.
Use an exposed host direct-process action to launch Node with the packaged
`scripts/check-cli.mjs` and each flag or value as a separate argv entry.
Alternatively, a host Node execution facility may import the packaged `auditCli`
API. `host-actions.mjs` is a library, not an automatically registered Tool. Do
not construct shell text; if neither facility is available, report and stop.

For every host, first discover the current executor's tools following the
[Kimono capability gate](../system/search/SKILL.md#kimono-capability-gate).
Pass the complete, verified inventory as `AIKIDO_TOOLS` (a JSON array of exact
callable names) or `--tools-file <inventory.json>`. A remote MCP is eligible
only when the host exposes its tools; a URL is not proof.
The runtime reports `kimono.status` and `kimono.tools` and refreshes the local
`kimono` flag only with a supplied inventory. Without one, report `unknown`
without clearing the flag. Packaged bootstrap and update accept the same input;
none opens MCP connections or reads secrets.
`--dry-run` leaves both Kimono and RTK state untouched.

The synchronization also refreshes `tools.md`, at the project root: the modules
discovered and how to use them together. Agents read it before choosing a route.

For `zoo-code`, the check detects RTK through the packaged host-feature
inspection and records `rtk: ON` or `rtk: OFF` in the local, Git-ignored
`.aikido/state/features.json`. Updating this file, with RTK and/or Kimono flags
merged together, is the only project write performed by a normal check;
`--repair --dry-run` does not write it. Install and update use
the same detection to include or remove `.roo/rules/rtk.md`.

## RTK detection for command optimization

`detectFeatures: true` enables RTK detection for **any calling host**, including
Claude Code, Codex and Copilot. Without this option or a Kimono inventory, other
hosts' normal checks remain read-only. Use this gate from
[/optimize-command-with-aikido-agents](optimize-command-with-aikido-agents.md)
and [/create-command](create-command.md), using the validated runtime and
caller identity described above:

Invoke the packaged script with separate argv entries: `--root`, project root,
`--host`, verified host ID, `--check` and `--detect-features`.

Add `--dry-run` to detect without writing, including during analysis before
the user selects a dry-run or approves changes. Read `featureFlags.rtk` from
the JSON result; never trust a stale saved flag or infer RTK from host/model.
Pass the current tool inventory too, and apply the shared Kimono gate before
recommending search substitutions. Keep Kimono retrieval and RTK shell-output
opportunities separate; preserve native verification and explicit fallbacks.
Only a confirmed missing executable means `OFF`; permission errors and other
inspection failures must stop detection and be reported, not treated as
absence. Preserve other flags and the portable lock. This gate does not install
RTK, hooks or the Zoo Code rule.

When `ON`, RTK is an output optimization, not an agent: use it only for
supported host actions whose reduced output preserves the result. Obtain its
supported-action list from the host, keep native tools and
unsupported actions unchanged, and never compress output consumed by a parser,
exact-content comparison or exhaustive inventory. Avoid duplicate RTK
processing and leave existing rewrite hooks intact. When `OFF`, use original
host actions without RTK.
Generated commands must retain this runtime condition, never hard-code the
current machine's `ON` state or require RTK on another installation. Include
the flag, eligible substitutions, skipped commands and reasons in optimization
reports. Report RTK gains separately from agent gains; use measurements when
available (`rtk gain`), otherwise mark them unmeasured.

First invoke the packaged script with separate argv entries `--root`, the
project root, `--host`, the verified host ID, and `--check`.

The JSON result contains `created`, `updated`, `unchanged`, `removed`,
`conflicts`, `unsupported` and a separate `runtimeDiscovery`. `nodeRuntime`
reports this process's version, executable and baseline assessment only;
`below-baseline` is advisory, not proof of failure or of another executor's
availability or permission. File conformance does not prove a wrapper was
discovered or loaded.

For a preview, call the same script with root and host, followed by separate
`--repair` and `--dry-run` argv entries.

Show the plan and conflicts to the user. Apply only after explicit approval by
calling the same script with root, host and `--repair`, without `--dry-run`.

Apart from the feature-state detection above, the engine only reads
Markdown, the distribution catalog, templates, the project lock and wrapper
configuration. It never executes installed skill
scripts, install hooks, providers, MCP configuration or secrets. It writes
only the selected host's declared wrapper and instruction surfaces. Generated
blocks are marked; updates replace only those blocks. Recognizable legacy
wrappers are accepted without being rewritten. Unmarked custom files, edited
metadata, symlinks, target collisions and custom content that cannot be safely
preserved are reported as conflicts, not overwritten. Instruction blocks are
updated only when the installed lock confirms their unchanged baseline.
Removed canonical skills cause only clean generated wrappers to be removed;
customized orphans remain conflicts.

**Conflicts**: never end on one; follow [resolving conflicts](references/check-cli-hosts.md#resolving-conflicts).

## Other hosts

All installed CLIs (`host-sync`) and the `/check-claude` alias: see
[other hosts and legacy alias](references/check-cli-hosts.md).

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../system/orchestrator/contract.schema.json)).
