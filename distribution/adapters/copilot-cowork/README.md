# AI-KIDO for Microsoft Copilot Cowork

This package delivers AI-KIDO to Microsoft Copilot Cowork as grouped skills.
Copilot Cowork has no slash commands: each AI-KIDO command is served by one
skill, and the user asks for it in plain words. It is distinct from the
`claude-cowork` package, which targets Claude Cowork.

## Contents

- `skills/<skill>/` — one folder per skill, uploaded one by one. Each holds a
  `SKILL.md`, a `LICENSE.txt`, and copies of the AI-KIDO command files it
  serves under `commands/`. The entry skill is `aikido-memory-bank`.
- `command-map.md` — the AI-KIDO command served by each skill (also in
  `skills/aikido-memory-bank/references/command-map.md`).
- `manifest.json` — plugin name, version, skills and the tools each one needs.

A skill holds at most 20 files. When its sources exceed that budget, they are
packed into `runtime.mjs`: run `node runtime.mjs extract <work-dir>` and use the
extracted folder as the skill folder. Skill folders are read-only; no script
writes into its own folder.

## Use in a project

The project's AI-KIDO Memory Bank (`AGENTS.md` and `.aikido/`) is read from a
working copy of the project. Node.js scripts need the host's script tool.
Changes are shown as a plan and applied only after the user confirms its plan
ID. Acquisition of the package (download or npm) follows the capabilities the
host offers.
