# AI-KIDO Changelog

All notable changes to the AI-KIDO project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## How releases are documented

- **`[1.4]` is the public baseline.** It is a full inventory of what AI-KIDO provides. It is the only entry that describes the project as a whole.
- **Every release after 1.4 is differential.** Its entry (and its GitHub release notes) lists only what changed since the previous tag, grouped as `Added`, `Changed`, `Deprecated`, `Removed`, `Fixed` and `Security`. It does not repeat the baseline.
- Each GitHub release body is the matching section of this file, copied as is.
- Add new work under `[Unreleased]` while developing. Rename it to the version number and date at tag time.
- Each release gets an annotated tag matching its heading (e.g. `1.4`).

## Version overview

| Version | Date | Highlights |
|---------|------|-----------|
| **1.6.5** | 2026-12-31 | One lead agent per task card, local life of a card, tasks that start as soon as their files are free, plugin for the Claude directory |
| **1.6.4** | 2026-12-21 | `tools.md` and task preparation sized to the task, facts of the memory kept fresh, skills delivered by their own tool, complete packages |
| **1.6.3** | 2026-12-16 | Task store: task starting state and results with a remote Core Agent, `aikido task bulk`, subtask integration |
| **1.6.2** | 2026-12-11 | `integration` skill and `/aikido-integrate` for task branches, `aikido deps` older-release image tags |
| **1.6.1** | 2026-12-07 | `ai-hub/2` capability families, complexity-based routing, workflow overrides and layout, task series on the Core Agent, knowledge base link fixes |
| **1.6.0** | 2026-12-01 | Knowledge base in `.aikido/`, lighter prompts with safety contracts, Microsoft Copilot Cowork and seven new hosts, resolvable `/check-cli` conflicts |
| **1.5.5** | 2026-11-24 | Task Store `workflow/2` format with workflow simulation, scoring and publishing tools, task commands, `/aikido-review` and `aikido deps` |
| **1.5.4** | 2026-11-08 | npm scope `@aikido-method/cli` and token-free GitHub Actions trusted publishing |
| **1.5.3** | 2026-11-08 | Node.js tooling standard, multi-host AI-KIDO CLI and integrations, deterministic workflows, and task-store support |
| **1.5.2** | 2026-10-31 | New `/learn` self-learning command and an always-read `learned.md` shipped empty with every installation |
| **1.5.1** | 2026-10-29 | Install guide in the distribution packages now points to the final release tag |
| **1.5.0** | 2026-10-28 | Multi-host distribution groundwork (templates, bootstrap, updates, catalog, Claude Code and VS Code plugin packages, GitHub coding agent adapter, generated agent wrappers for every host); bundled Roo Code reference docs removed |
| **1.4** | 2026-10-03 | First public release. English-language baseline, MIT license, secrets hardening |
| **1.3.3** | 2026-02-27 | Skill lifecycle management (install, update, uninstall from a Git group) |
| **1.3.1** | 2026-01-16 | External skills integration, `create-skill` command, technical audit plan |
| **1.2.1** | 2025-12-01 | Claude Code compatibility validated and consolidated |
| **1.3.0** | 2025-12-09 | Centralization of agents, commands and skills under `hard_points/` |
| **1.2** | 2025-11-21 | Core method: Memory Bank structure, 18 rules, first agents and commands |

---

## [Unreleased]

### Fixed

- Antigravity is detected by its command line `agy` (formerly Gemini CLI), on `PATH` or in `~/.gemini/bin`, where its VS Code extension installs it.

## [1.6.5] - 2026-12-31

### Added

- `agent-aikido-card-lead`: leads one Task Store card with four tools and a short brief, and looks in the conversation for a missing rule.
- `conversation.mjs` (orchestrator skill): finds what the person said in the transcript of the running Claude Code session. `pack` proposes the lines to join to a brief within a token budget, `search` and `show` serve the worker. By words, and by meaning when the engine and the multilingual model of the Kimono extension are installed.
- Plugin `aikido-method` for the Claude plugin directory, where the name `aikido` belongs to another publisher. The release publishes it alone on the `claude-directory` branch; the `aikido` plugin and its marketplace do not change.
- `aikido task next|start|brief|verify|deliver|finish`: the local life of a card, worked on by the agents of the current CLI, without an execution host.
- Task Preparation: which context an agent receives, from what the session exposes (Kimono snapshot and pack, inherited or fresh agent, prompt cache, output filter, test bench), and the order of a lead agent's brief.
- `--checked-writes` on `task plan batches`, `task next` and `task finish`: cards on the same files start together when their agents write through one Kimono work session, which refuses a file changed since it was read.
- Orchestrator runtime: `checked_tools` in the host snapshot, the tools that only read or refuse to overwrite a changed file. Tasks that use only these may share files.

### Changed

- Task Store: each card gets its own lead agent, in the local file store too; independent cards start together, and the coordinator integrates and moves the cards.
- A card without an explicit choice gets an automated, scored review; only `review:human` or an approval step waits for a person.
- A workflow saved in the project is usable at once by local cards.
- Reading commands of the Task Store take no writer lock, and unchanged projections are not rewritten.
- `tools.md` leads to the context policy, with the lines that match the modules found.
- The licence names DEDALE-SOFTWARE SAS as copyright holder, and the contact address is contact@dedale-software.com.
- A task starts as soon as the files and tasks it waits for are free, instead of waiting for its whole batch. `task plan batches` answers `starts`, each task with what it waits for (`after`), in place of `batches`; the cards of `task next` that wait name the others in `waitsFor`.
- Task Store library: `planTaskStarts` replaces `planSubtaskBatches`.

### Fixed

- `task next` offered cards that were stored before `predecessors` existed although their dependencies were not met: the former `dependsOn` of a stored card is now read as its predecessors.
- Task Store Skill: the steps given for the `implementation` workflow are those it has (`verify` → `complete`).
- Task Store commands that cross wait for their turn (up to 30 s); an abandoned lock is taken over by a single process, and a lock is no longer reported as "Task not found".

## [1.6.4] - 2026-12-21

### Added

- `tools.md`: `init`, `update`, `sync` and `/check-cli` discover the modules of a project (Kimono, RTK, installed Skills) and write how to use them, for agents to read before they choose how to work. When the public `kimono-search` Skill is installed, it presents its direct commands; otherwise, the batched MCP calls.
- `aikido task plan batches`: the cards of a plan grouped into batches that can run at the same time.
- Refactoring engine: `plan --apply` previews and applies a mechanical change in one command.

### Changed

- `AGENTS.md` and `CLAUDE.md` blocks: the agent chooses its route before its first tool call. Batched search, one engine command for a mass change, and one subagent per independent part, launched together.

### Fixed

- Distribution packages are complete: no link or import points to a file that is not shipped. `LIGHT` projects receive the detailed references their documents link to, and the repository's own tests are no longer shipped. A test checks every package in the three modes.
- Comparing two evaluations requires the same served models, also behind an `auto` route.
- `tools.md` tells agents to search the whole project first, and to limit a search only to a folder they have seen. The example used to limit the very first search, which could hide the answer.
- `/init-aikido` writes full paths and checks that every folder and file it cites exists.
- `aikido init` installs in a project that has its own `LICENSE` or `TRADEMARK.md`: they are kept, and no update touches them. The installation used to stop on a conflict.
- `aikido init` and `aikido update` honour `--hosts`: only the listed hosts are installed. The option was accepted and ignored, so every detected CLI received its files. `uninstall` and `detect` now refuse it.

## [1.6.3] - 2026-12-16

### Added

- Task store: a task launched on a remote Core Agent starts from this workstation's state (branch, uncommitted and untracked files). Only the differing files are sent, for that task's own space (`task-seed/1`), never into the server's shared copy; `--no-seed` starts from the server's copy. `task result show|pull <id>` previews a task's files (`task-result-bundle/1`) and `--digest` writes them here, all or nothing, without commit or push; `--file` applies a downloaded bundle offline (`task-transfer.mjs`).
- Task store: the starting state is sent in parts, each under the Core Agent request limit.
- Task store: `subtaskIntegration` on a parent card integrates its subtasks' results at the end (default) or as each one is accepted.
- Task store: `aikido task bulk` applies one action (launch, accept, pause, interrupt, cancel, archive, restore, delete, priority) to several Core Agent cards, with a preview and a confirmation.

## [1.6.2] - 2026-12-11

### Added

- `integration` system skill and `/aikido-integrate`: dependency-free engine (`integrate.mjs`, git 2.38+) for task branches. `status`, `check` and `order` predict conflicts without writing; `integrate` rebases the task in its worktree then fast-forwards the target (linear history, optional `--squash`); `apply` writes without a commit; `restack` rebases the other waiting tasks aimed at the same branch after an integration, skipping running ones and leaving conflicting ones intact; `conflicts` lists open conflicts per hunk (`current`, `base`, `task`) and `resolve` applies explicit choices; `abort`, `discard`, `setTarget`. The working-tree snapshot is never integrated; a per-repository lock serialises integrations; never a push. Output `integration-result/1`.

### Fixed

- `aikido deps check`: an image tag on an older Debian or Ubuntu release (`26-bookworm-slim` while `26-trixie-slim` exists) is now reported as a `minor` gap with the newer tag; it used to read as `ok` because only the version number was compared.

## [1.6.1] - 2026-12-07

### Added

- `ai-hub/2`: AI Hub profile keeps the `ai-hub/1` worker pool and adds eight capability families (models, routing, agents, tools, storage, publication, governance, observability), each declared then verified by a probe; schema `ai-hub-2.schema.json`, same validator.
- `workflow/2`: optional `overrides` (card may replace prompt, agent, MCP) and `layout` (graph positions by state), validated.
- Task Store: optional declared `complexity` on cards (create and update; `auto` clears it).
- `optimize/complexity.mjs`: deterministic complexity level (`low`, `medium`, `high`, `auto`) with points, reasons and input hash, written in headers.
- Hosted task CLI: `task series list|save --file|pause|resume|skip|run|delete --confirm` for recurring cards on a Tatami Core Agent.
- Task Store, conditional predecessors: `predecessors { join: all|any, items: [{ taskId, until, delay, kind, origin, reason }] }` replace `dependsOn` on cards. `until` is `accepted`, `integrated`, `finished`, `failed` or `cancelled`; by default `integrated` when the successor reads the predecessor's files (`touches`), otherwise `accepted`. `predecessorStatus` returns blockers, `wakeAt` and impossible items with choices (`unlink`, `retry`, `cancel`); every link kind is checked for cycles (code `cycle` with its path). `recordIntegration` stores the integration outcome.
- Task Store, dependency study: `studyDependencies` reports write conflicts between planned `touches`, unknown touches, redundant links and cycles; `proposeDependency` and `decideDependency` record typed proposals (`order`, `resource`, `information`) that a person accepts or rejects.
- `parallel-plan.mjs`: `planSubtaskBatches` turns estimated touches into parallel batches and single-owner shared zones; sub-tasks without estimate stay apart. Orchestrator recommendation, never injected into agent prompts.
- `workflow-chain/1` (`chain.mjs`): ordered rules linking workflows outside their immutable versions, with `validateChain`, `simulateChain` and `planChainOutputs` (backlog, linked workflow, same card, return); bounded loops, depth and card budget.
- `workflow-sync/1` (`sync.mjs`): three-way state per element, preview, guarded apply (expected fingerprint, deletion only on confirmation) and drafts from a published version; first contact with different contents is a conflict, never newest wins.
- `workflow-move/1` (`move.mjs`): move a card to another workflow or back to an earlier state after an exact preview (equivalent states, work redone, capabilities, downstream cards) and its digest; batch moves; history kept; a linked follow-up is a new card with `originTaskId`.
- Task Store: project roles from the host (`owner`, `member` with masked view of other people's cards, `admin`), opt-in `projectTaskScope` for an owner's tasks across sessions, short per-project card `number`, `order` and `backlogId`, card `estimate` (`value`, `unit`, `source`; unknown stays absent), text acceptance criteria.
- `task-launch/1` schema: launch envelope frozen at confirmation (workflow, target, route with ordered fallbacks, capabilities, context, rights, limits, actor), references only, no secret. `workflow/2` states may declare a model `route` (`inherit`, or connection and model with up to five ordered fallbacks).
- Hosted task CLI: `task plan send` (preview, then idempotent import and instantiation on the Core Agent), `task link|unlink`, `task preflight` and `task launch --command-id`; when a Core Agent is configured but unusable, commands are refused with `host_unavailable` instead of silently working locally, and every answer names its `route`.

### Changed

- **Breaking** (Task Store): `dependsOn` input on cards is refused; use `predecessors` (plans keep `dependsOn` keys, instantiated as predecessors with `origin: plan`).
- Orchestrator `routing` v3: `selectRoute` matches the task complexity with the level each route serves (lowest matching level, `auto` routers, one level up per failed attempt). Cost axiom: low < medium < high.

### Fixed

- Broken links in the knowledge base: generated agents index, legacy explore-bank reference, examples in `ai-kido_details.md`, repository-only files in `Skills.md` and `install-aikido.md`, and nested code fences in the audit expert plan.

### Removed

- Price grid routing: `price_sources`, `score_to_quality`, quality and price fields, `parsePriceSource`, `findSourceRow`, `deriveCatalog` and the volatile price source file.

## [1.6.0] - 2026-12-01

### Added

- Hosts: Microsoft Copilot Cowork (`copilot-cowork`, grouped Skills), Devin Desktop/CLI/Cloud (`devin`, formerly Windsurf), Cursor (`cursor`, renamed Grok Build), OpenCode (`opencode`), Pi (`pi`), Hermes Agent (`hermes`), AWS Transform custom (`atx`, Skills only) and Amazon Q Developer (`amazon-q`, project rule only; AWS ends its support on 2027-04-30).
- `aikido-atx` Skill and `atx-transformation` workflow: run an AWS Transform custom transformation under a confirmed plan and an independent check, and export AI-KIDO prompts as transformation definitions.
- `/check-cli` resolves conflicts: `--accept` takes the AI-KIDO version after a backup, `--keep` keeps the local file until it or the AI-KIDO version changes.
- `hosts:` header on commands: a command is packaged only for the hosts it applies to.
- Skills catalog synchronisation (`sync-aikido.mjs`), consumer check (`check-aikido-consumer.mjs`), prompt evaluation suites, token budgets and lexical overlap reports.

### Changed

- **Breaking**: the knowledge base moves from `prompts/` to `.aikido/`. `aikido update` shows the move, then applies it with `--yes` before updating; project content is kept. `update-plan.mjs` refuses to update around a `prompts/` folder.
- VS Code Copilot workspace commands are Skills in `.github/skills/` with explicit invocation, as VS Code migrates prompt files; untouched `.github/prompts` wrappers are removed.
- Kiro agents use `permissions` (CLI V3 and IDE 1.0); the sub-agent list is no longer applied by CLI 2.x.
- Commands, agents and Skills are rewritten with on-demand references, trigger descriptions, previews and an execution contract.
- `review:automated` rests on a scored agent review (at least 6/10) covering every acceptance criterion.
- `update-plan.mjs`: `--force` spares files named by `--keep-local`, and applying an update refreshes the retained runtime.
- Claude Code commands are listed as `/name`; the plugin prefix `aikido:` is stated once.

### Removed

- The `roo-code-legacy` host, replaced by `zoo-code` (same files): existing installations update with the Zoo Code package.
- Historical 1.3.x migration plans and the CSV price source (JSON only).

### Fixed

- Secondary-host files written by earlier releases get a baseline during the move, so untouched files no longer conflict.
- Packaged Skill names match their folder on every host.
- A changed wrapper header no longer causes a false conflict at the next update.

## [1.5.5] - 2026-11-24

### Added

- Workflow tooling for `workflow/2`: the `aikido-workflow` skill and the `/workflow-new`, `/workflow-edit`, `/workflow-test`, `/workflow-score` and `/workflow-publish` commands. The CLI simulates a workflow with stub agents (coverage, branches, loop bounds), scores its automated share and applies validated value proposals as diffs.
- Task commands `/aikido-stop-task`, `/aikido-delete-task`, `/aikido-sync-tasks`, `/aikido-show-workflow`, `/aikido-create-workflow` and `/aikido-core-agent-config`, with the `aikido-tasks` skill, to run task cards with or without a Tatami Core Agent.
- `/aikido-review`: review a change against evidence, reporting only reproducible findings, without editing code.
- `aikido deps` and the `aikido-deps` skill (`/aikido-deps-check`): report outdated or nonexistent dependency versions in any project.
- Code Economy and Agent Economy hard points; task CLI output is compact by default.

### Changed

- Task cards show explicit progress, numbered acceptance criteria with their verification, and a human or automated review mode (Full Auto workflows).
- Search: one Kimono snapshot per user prompt, shared with delegated agents and swarm workers.
- Task Store workflows use the `workflow/2` format (schema, validation, `.workflow.md` render and parse, patch and diff), which replaces `workflow/1`. Workflows saved as `workflow/1` are not read: save them again in `workflow/2`. Released as a patch, since no production store holds `workflow/1` data.

### Fixed

- Task Store writer lock by process identity and token, purge check, interruption reason and task filter.

## [1.5.4] - 2026-11-08

### Changed

- The npm CLI is published as `@aikido-method/cli`; active installation instructions and task-store API references use the `@aikido-method/` scope. The `aikido` executable and commands are unchanged.

### Security

- The npm publication workflow uses GitHub Actions OIDC trusted publishing with provenance, authorized for the `release` environment, instead of the long-lived `NPM_TOKEN` secret.

## [1.5.3] - 2026-11-08

### Added

- Forced update: `aikido update --force` (and `update-plan.mjs --force`, `planUpdate({ force: true })`) resolves every conflict in favour of the package: edited files are overwritten, upstream-removed files are deleted even when edited, managed blocks are replaced. The plan flags them (`forced`, `forcedFiles`), its id differs from a normal plan so it cannot be confirmed by mistake, every touched file is saved in `.aikido/backups/updates/` first, and path/symlink/host safety checks still block. Mutually exclusive with `--keep-local`; rejected outside `update`.
- Install and update from a local folder: `aikido init|update --from <folder>` (a `dist` clone, an extracted release, one host package, an npm package or a source checkout built on the fly), `--trust local` on `bootstrap-plan` / `update-plan`, and `/skill-manage` with an absolute `GIT_GROUP` that is a plain folder (no `.git` needed). A local source is analysed, announced and traced, never refused for its identity: checksums and official-repository mismatches become `warnings`, the lock records the real installed bytes, and the plan reports `versionChange` (upgrade, same, downgrade); a regression needs the confirmation of the exact plan, not a flag. Safety checks (paths, symbolic links, host) still block.
- `@aikido/cli` npm package (`distribution/npm/`): `aikido init|update|sync|check|detect|uninstall`. It bundles every host package, detects the assistant CLIs used on the machine and in the workspace, shows the reviewable plan before any write, and keeps the package runtime in `.aikido/state/cli-runtime/`.
- Host detection in three layers, each result carrying its evidence: a binary on `PATH` or an editor extension (now including the Codex extension, `openai.chatgpt`), a workspace proof (`node_modules/.bin/<cli>` as `workspace-binary`, or a directory only one host creates: `.claude`, `.codex`, `.kiro`), and hints for directories shared by several hosts (`.roo`, `.agents`, `.github/agents`), which are reported but never wrapped.
- Zoo Code receives the system skills under `.roo/skills/` (the directory its extension reads), 96 files for the seven bundled skills, so a Skill installed or updated is available there like on the other hosts.
- Multi-CLI host sync: bootstrap and update accept `--sync-hosts`, and `prompts/hard_points/system/host-sync/host-sync.mjs` plus `/skill-manage --sync-hosts` wrap every detected CLI after a skill, agent or command is created, installed or updated. Detection is factored in one shared module; state is recorded in `.aikido/state/hosts.json` and the lock is unchanged.
- `/check-cli`: catalog-driven host selection and a read-only audit / controlled repair engine for core instructions, commands, agents and installed skill wrappers. It preserves customizations, reports unsupported surfaces, and does not claim runtime discovery.
- A mandatory `/skill-manage` registration gate after successful install, update (including `up_to_date`) and uninstall.
- `agent-aikido-refactoring` and the `refactoring` system skill: before a refactoring the agent compares routes (existing tool, generic Node engine, temporary script outside Git, direct edit), works in wide batches with short ok/failure reports, and uses RTK, Kimono, explore agents, parallel workers and Swarm only when verified at runtime. The dependency-free `refactor.mjs` engine (scan, batches, plan, apply, rollback, report, script-new) refuses stale plans, backs up before writing and keeps all state outside Git. Wrappers are generated for every enabled host.

### Changed

- Update plans sort lock entries by code point, as bootstrap does, so an update right after an install no longer reports a spurious lock rewrite.
- Default Tooling Standard for skills: skills created, optimized or compiled (`/create-skill`, `/skill-manage`, `/optimize-command-with-aikido-agents`, `/compile-agent-from-use`) implement their deterministic tooling in dependency-free Node.js `.mjs` (24+ baseline, highest version available in the workspace). Bash/Python/PowerShell entry points are no longer offered by `/create-skill`; the `/skill-manage` script now declares Node.js 24+ instead of 18. See `prompts/hard_points/system/Skills.md`.
- `/check-claude` remains a compatible Claude-specific alias; cross-host wrapper work is directed to `/check-cli`.
- Distribution catalog now declares workspace wrapper targets for each supported host and packages the check-cli runtime.
- Update plans accept explicit per-file `--keep-local` resolutions after a reviewed manual merge, preserving local bytes while advancing the upstream baseline.

### Fixed

- Skill wrapper audits ignore backup/staging directories and accept valid documentation links to directories.
- Workspace-only `/check-cli` calls can use a retained package runtime under `.aikido/state/cli-runtime/`.

## [1.5.2] - 2026-10-31

### Added

- `/learn` command: analyzes the current context, deduces errors, corrections and preferences, proposes preventive rules and, only after user validation, stores them in `prompts/gen/learned.md`. It checks the wiring on every run, reports broken anchors and proposes a one-line repair.
- `prompts/gen/learned.md`: the always-read rule store, shipped empty by the distribution (`create-only`, so updates never overwrite a project's rules). It is referenced from `AGENTS.md` (Getting Started block and general prompt prefix), `CLAUDE.md` (`@` import), `prompts/index.md` and `prompts/gen/index.md`, and from the matching distributed templates and managed blocks (`agents-block.md`, `claude-block.md`, the three `index.*.md`).
- `learn` is registered in the command catalog and `commands_list.md`, so every host gets its wrapper.

---

## [1.5.1] - 2026-10-29

### Fixed

- The install guide bundled in the distribution packages referenced a pre-release tag (`aikido-dist-v1.5.0-rc.1`); it now references `aikido-dist-v1.5.1`.

---

## [1.5.0] - 2026-10-28

### Added

- `distribution/`: groundwork for installing AI-KIDO into any project from several AI hosts. Blank project templates per mode (STANDARD, LIGHT, not initialized), managed instruction blocks for `AGENTS.md`, `CLAUDE.md` and `.gitignore`, the `.aikido/lock.json` schema, merge policy, and dependency-free Node helpers with tests. Nothing is published yet.
- Read-only bootstrap planning and a catalog-driven deterministic staging build. Per-host command delivery avoids native-command/Skill duplicates; unverified host surfaces remain explicit. Generated packages are not installable releases.
- Confirmed bootstrap application with package validation, rollback and an idempotent lock; package-based `/maj-aikido --update` with three-way merge, explicit conflicts, backups and recovery, legacy migration and adapter-only uninstall.
- Generated host plugins: Claude Code plugin (strict native validation) and VS Code/Copilot Agent Plugins 1.0 package (slash prompts, Skills, namespaced agent). Host end-to-end recipes are not yet run.
- GitHub Copilot coding agent adapter: repository Skills in `.github/skills/` (commands as fallback Skills, no prompt files), agents in `.github/agents/` and the shared `AGENTS.md` block.
- Codex CLI/IDE workspace adapter: discoverable command/system Skills, generated TOML agents, bundled installation and permissions guide, and extracted-package lifecycle tests (installation in three modes, migration, customized update, conflicts, removal and recovery). Native CLI and IDE recipes remain untested.
- Kiro CLI workspace adapter: command and system Skills in `.kiro/skills/`, custom-agent Markdown with canonical `file://` role resources and documented tool selectors, and explicit sub-agent allowlists that exclude top-level/self delegation. Packaged bootstrap and removal are tested; Kiro CLI discovery and invocation remain untested because the CLI is unavailable.
- Separate Zoo Code and legacy Roo Code distribution targets: both use the documented `.roo/commands/` and `.roomodes` formats, but carry independent package identities and qualification guidance. Zoo Code is primary; the Roo package is explicitly best-effort against archived docs. Generated custom modes include documented descriptions.
- Every command, Skill and agent wrapper is generated from the canonical `hard_points/` sources. Each enabled host gets a native wrapper for all 15 agents: Claude plugin agents, Copilot `.agent.md`, Codex `.codex/agents/*.toml`, Kiro `.kiro/agents/`, Antigravity `.agents/agents/` and one Zoo Code or legacy Roo custom mode per agent in `.roomodes`. Tool permissions come from the canonical frontmatter; package validation rejects a missing or detached agent wrapper.

### Fixed

- Skills copied into a project keep working Markdown links to the installed Memory Bank (Codex, Kiro CLI, Antigravity, GitHub coding agent).
- Codex command lists use `$skill` and `/skills` rather than unsupported command aliases; Codex system Skills now carry required `name`/`description` metadata, preserving canonical descriptions in the shared Skill generator.

### Changed

- `/init-aikido` treats an `AIKIDO_MODE: UNSET` entry point as not initialized and keeps the AI-KIDO managed block of `AGENTS.md` intact.

### Removed

- Bundled Roo Code reference documentation (`prompts/hard_points/roo-code/docs/`). It is no longer needed in the Memory Bank; Roo Code integration (`.roomodes`, `.roo/`) is unchanged.

### Fixed

- Broken relative links in the `maj` and `audit-complet` analysis plans and in `gestion-logs-aikido.md`.
- `gestion-logs-aikido.md` no longer points to the `logllmon`/`logllmoff` core commands, which moved to an external skill in 1.3.3.

---

## [1.4] - 2026-10-03

First public release. This entry is the **baseline**: later releases only document differences from it.

### Baseline inventory

| Component | Count | Location |
|-----------|-------|----------|
| Internal agents | 14 | `prompts/hard_points/agents/` |
| Commands | 22 (21 core + 1 from the `web` skill) | `prompts/hard_points/commands/`, `prompts/hard_points/system/web/commands/` |
| System skills | 5 | `prompts/hard_points/system/` |
| Shell scripts | 59 | `prompts/hard_points/system/*/scripts/`, `prompts/hard_points/system/web/script/` |
| AI-KIDO rules | 18 | `prompts/hard_points/ai-kido.md` |
| Operating modes | 2 (STANDARD, LIGHT) | `ai-kido.md`, `ai-kido-light.md` |
| Roo Code custom modes | 13 | `.roomodes` |
| Claude Code agent mappings | 13 | `.claude/agents/` |
| Claude Code / Roo Code command mappings | 22 each | `.claude/commands/`, `.roo/commands/` |

### Method and Memory Bank

- Memory Bank construction method optimized for LLMs, based on 18 rules: tree structure, theory/practice separation, self-population, balancing, bidirectional links.
- Two modes: **STANDARD** (larger teams) and **LIGHT** (solo or small teams). Rule files are kept concise, with details split into `ai-kido_details.md` and `ai-kido-light_details.md`.
- Four knowledge domains in `prompts/gen/` (evolving) and `prompts/hard_points/` (immutable, validated): `concepts`, `techniques`, `personas`, `use_cases`. `hard_points` always take priority over `gen`.
- Single entry point `prompts/index.md` for both mono-project and multi-project setups.
- Structural constraints: files of at most 500 lines (1000 for agents, personas, commands and skills), tree depth of at most 4, 3 to 7 children per node.
- RACI matrix support to organize the Memory Bank by role, and a four-level persona taxonomy.
- Standard interface files: `AGENTS.md`, `CLAUDE.md`, `agents_list.md`, `commands_list.md`, `skills_list.md`.

### Internal agents (14)

| Agent | Purpose |
|-------|---------|
| `agent-aikido-explore-bank` | Memory Bank search with filtering and cross-references |
| `agent-aikido-explore-code` | Source code search with structured metadata and dependency mapping |
| `agent-aikido-explore-all` | Runs Bank and code search in parallel |
| `agent-aikido-truth-evaluator` | Determines authoritative sources, with last-check optimization |
| `agent-aikido-raci-delegator` | Classifies and routes documents by RACI role |
| `agent-aikido-doc-header` | Standardized document headers, versioning and validation metadata |
| `agent-aikido-projet-index` | Project tree manager backed by a JSON cache |
| `agent-aikido-bank-populate` | Populates the Memory Bank from code and context |
| `agent-aikido-validator` | Fast AI-KIDO compliance validation |
| `agent-aikido-balancer` | Memory Bank tree balancing |
| `agent-aikido-maj-md-index` | Keeps `index.md` files and `AGENTS.md` in sync |
| `agent-aikido-fusion` | Intelligent file fusion during updates |
| `agent-aikido-update-controller` | Controls updates: backup, validation, plan execution, rollback |
| `agent-aikido-helper` | Assistant for AI-KIDO usage questions |

- Internal agents are tools, agents and modes at once. Exchanges with them are encoded as JSON, with a single aggregated call per request.
- Documented inter-agent workflows, for example `explore-bank → truth-evaluator → raci-delegator`, `bank-populate → doc-header → validator` and `source update → fusion → truth-evaluator → doc-header → validator`.

### Commands (22)

- **Initialization**: `init-aikido`, `init-glossaire`, `init-raci-aikido`
- **Analysis and audit**: `analyse-project`, `analyse-aikido`, `check-truth`, `check-claude`
- **Maintenance**: `maj-aikido`, `reindex-projet`, `clean-index`, `list-command`
- **Creation**: `create-persona`, `create-command`, `create-skill`, `create-analyse-plan`, `create-search-plan`
- **Validation**: `validate-analyse-plan`, `validate-search-plan`
- **Skills and export**: `skill-manage` (search, install, update, uninstall), `compile-agent-from-use`, `optimize-command-with-aikido-agents`
- **Web**: `download-site` (provided by the `web` skill)

### System skills (5)

| Skill | Contents |
|-------|----------|
| `analyse` | Reusable analysis plans (survey, standard, in-depth, expert) and a complete technical audit plan |
| `maj` | Update process: ordered plans (`beginning`, `ending-0` to `ending-10`, version migration plans) and scripts for backup, diff, fusion, validation and rollback |
| `search` | Technology-aware code search plans (generic, JavaScript, PHP, Terraform) |
| `structure` | JSON project index (by path, directory, type, name), incremental updates, orphan cleaning, change watching |
| `web` | Website download and HTML to Markdown conversion |

- Skills are described in `prompts/hard_points/system/Skills.md`.
- Additional skills can be installed from a Git group with `skill-manage`. Defaults live in `prompts/hard_points/configuration/skills.cfg`.

### Tool integrations

- **Claude Code**: agent and command mappings in `.claude/`, generated and kept in sync by `check-claude`.
- **Roo Code**: custom modes in `.roomodes`, command wrappers in `.roo/commands/`, orchestrator rules in `.roo/rules-orchestrator/`. Reference documentation for Roo Code is bundled in `prompts/hard_points/roo-code/docs/`.
- Command sources live in `prompts/hard_points/commands/`. Tool-specific folders only hold thin wrappers.

### Update and migration

- `maj-aikido` updates an existing AI-KIDO installation from a Git repository, an archive or a local path. It offers per-file REPLACE, MERGE or IGNORE choices, replaces hard points automatically, creates backups and supports rollback.
- Migration plans are provided from the earlier layouts to V1.3.

### Documentation, license and governance

- `README.md` (English) and `README_FR.md` (French).
- MIT license (`LICENSE`). The AI-KIDO name and identity are covered by `TRADEMARK.md`.
- `refactor/` contains the planning documents for the ongoing refactoring (translation, manifest, dependency graph, install mechanism, common layer, validation).

### Changes made for the public release

- Documentation and comments translated to English.
- `GIT_TOKEN` removed from `skills.cfg`. The token is read from the `AIKIDO_GIT_TOKEN` environment variable or from an untracked `skills.local.cfg`. See *Security*.
- `.gitignore` extended with `*.local.cfg`, `.env*`, `*.pem`, `*.key` and `.claude/settings.local.json`.
- Example `.roomodes` file removed from `prompts/hard_points/` and its reference removed from `prompts/hard_points/index.md`.
- Git history rewritten to remove the removed example file and to redact a previously committed access token. All commit hashes and earlier tags were rewritten. Re-clone any existing copy of the repository.

### Security

- The previously committed token was revoked and redacted from the entire Git history. Never commit secrets to `skills.cfg`.

### Known limitations

- The version string in `prompts/hard_points/ai-kido.md` still reads `1.3.1-LLM`.
- Some Memory Bank content, examples and older Git commit messages are still written in French.
- `.claude/agents/` has no mapping for `agent-aikido-helper`, and `.roomodes` defines no mode for it. The `agent-aikido-maj-md-index` mapping is still named `agent-aikido-indexer`.

---

## Previous versions

These entries are kept for history. Later releases are differential.

### [1.3.3] - 2026-02-27

#### Added
- Skill lifecycle management: install, update and uninstall skills from a remote Git group (`skill-get`, `skill-update`, `skill-uninstall`), configured through `skills.cfg`.

#### Changed
- The three skill commands were merged into `skill-manage`, with the old names kept as shortcuts.
- The `logllm` commands were moved out of the core into a skill.
- Improved semantic density of command files.

### [1.3.1] - 2026-01-16

#### Added
- `create-skill` command, which also packages an existing command into an AI-KIDO skill. The skill skeleton includes a Personas directory.
- Complete technical audit analysis plan (credit: Ludovic Landschoot).
- Integration of external skills (Jira, Confluence) and web search script fixes.

#### Changed
- Jira and Confluence access moved to the aikido.fr MCP servers.

#### Fixed
- `reindex-projet` command errors.

### [1.3.0] - 2025-12-09

#### Added
- Centralization of agents (`prompts/hard_points/agents/`), commands (`prompts/hard_points/commands/`) and skills (`prompts/hard_points/system/`).
- Five base skills: `analyse`, `maj`, `search`, `structure`, `web`.
- Eight new agents: `explore-code`, `explore-all`, `projet-index`, `doc-header`, `fusion`, `update-controller`, `maj-md-index` and `helper`.
- Unified entry point `prompts/index.md`.
- Claude Code mappings in `.claude/`, and `agents_list.md`, `skills_list.md` and `commands_list.md`.
- JSON inter-agent communication format.

#### Changed
- `ai-kido.md` and `ai-kido-light.md` were split into concise rule files plus `*_details.md` files.
- `.roo/commands/` entries became wrappers around `prompts/hard_points/commands/`.
- `agent-aikido-indexer` was renamed `agent-aikido-maj-md-index`.
- `explore-bank` moved to a strict-budget, Grep-only design, and agents use the `projet-index` cache as a fast path.

#### Fixed
- Infinite inter-agent call loops.
- POSIX `sh` compatibility of bash scripts.

### [1.2.1] - 2025-12-01

- AI-KIDO and Claude Code compatibility validated and consolidated.

### [1.2] - 2025-11-21

#### Added
- Base method with 18 rules, STANDARD and LIGHT modes, and the four Memory Bank domains.
- Six base agents: `explore-bank`, `truth-evaluator`, `raci-delegator`, `validator`, `balancer`, `bank-populate`.
- Ten base commands, including `init-aikido`, `init-glossaire`, `init-raci-aikido`, `analyse-project`, `analyse-aikido`, `create-persona` and `compile-agent-from-use`.
- `README.md`, `AGENTS.md`, `CLAUDE.md` and the LLM interaction logging commands.

---

## License

MIT - © 2025-2026 DEDALE-SOFTWARE SAS (see [LICENSE](LICENSE)). The AI-KIDO name and identity are covered by [TRADEMARK.md](TRADEMARK.md).
