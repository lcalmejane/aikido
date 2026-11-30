---
name: init-aikido
description: "Initialize or enrich a project's AI-KIDO Memory Bank in STANDARD or LIGHT mode. Do NOT use for upgrades, a full project audit or persona creation."
---

## Cowork execution boundary

Before following the canonical instructions, verify that the plugin root `${CLAUDE_PLUGIN_ROOT}` resolves to a readable installed package. Resolve relative references from the canonical source file, not this generated wrapper. Use only tools actually exposed in this Cowork session; Claude Code tool names do not prove that those tools are available here.

Before any project write, confirm the user-selected persistent project folder and its access permissions. Do not assume `${CLAUDE_PROJECT_DIR}`, a host filesystem path, or a temporary session directory is the intended project. Bootstrap, migration, update and removal additionally require an available command tool and Node.js. Use the packaged runtime with explicit `--root` and `--package` paths where applicable; review its plan and obtain confirmation of the exact plan ID before applying it. Do not replace the runtime with manual copies.

For `/aikido:init-aikido` without an installed lock, first choose STANDARD, LIGHT or UNSET with the user and run `node "<plugin-root>/scripts/bootstrap-plan.mjs" --root "<project-root>" --package "<plugin-root>" --mode <mode>`. Apply only after confirmation using `--apply --confirm <plan-id>`, then follow the canonical initialization command.

If a required path, tool, runtime or permission is unavailable, stop before writing and report `AIKIDO_COWORK_UNAVAILABLE` with the missing prerequisite. Do not install dependencies, change permissions or claim success to bypass the restriction. Never write into the plugin cache. These are prompt instructions, not a host-enforced sandbox.


# /aikido:init-aikido

Check whether the current project has an AI-KIDO installation and read its `.aikido/lock.json` first. If the project has `.aikido/hard_points/commands/init-aikido.md`, use that project-pinned command. Otherwise use the bundled command at `${CLAUDE_PLUGIN_ROOT}/payload/.aikido/hard_points/commands/init-aikido.md`. Never write into the plugin cache.

If `.aikido/lock.json` is missing, install the project files before initializing: ask the user to choose STANDARD, LIGHT or UNSET, then run `node "${CLAUDE_PLUGIN_ROOT}/scripts/bootstrap-plan.mjs" --root "<project-root>" --package "${CLAUDE_PLUGIN_ROOT}" --mode <mode>`. Show the plan, and only after the user confirms its exact plan ID rerun it with `--apply --confirm <plan-id>`. Never copy payload files manually. Then continue with the project-pinned command.

Follow that command's instructions exactly. A plugin install does not initialize or update the project by itself.