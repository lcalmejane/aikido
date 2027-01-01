## AI-KIDO Memory Bank

This project uses AI-KIDO {{AIKIDO_VERSION}}, an AI Memory Bank construction method by meta-harness.

### How to work

Observe, plan, carry out, adapt, by passes that never cost more than they save
([task preparation](.aikido/hard_points/concepts/task-preparation.md)):
0. **Small and clear** (one place, known change, one answer): act directly, prepare nothing.
1. Otherwise, before the first tool call, a one-line **task profile**: nature (find, change, rename, document, build),
   precision (exact or overview), scope (file, folder, project), risk (read, local write, shared write). It sets the route
   and the checks, and goes into every subagent brief. Exact: when two candidates appear, keep the one the request's words
   describe and name the other. Overview: no added check.
2. Several parts, a shared write, or a costly error: plan from `tools.md` and the Memory Bank before acting.

The plan is a starting point: leave it when what you discover justifies a gain, as long as the work converges.
When it no longer converges, take the next pass once.
A setting read from the Memory Bank is trusted unless `node .aikido/hard_points/system/structure/scripts/freshness.mjs`
lists its line as stale: then read its file and fix the line. Adding or changing a setting updates its line in the same change.

**Choose the route**, from the request alone: count its **independent parts** (folders, modules,
features, documents that do not write the same files), then take the first line that fits. Do not explore first to decide.

| The request | Route |
|---|---|
| Small, or one part | **Alone.** No plan, no subagent, no card. |
| The same replacement in many files | **One command**, below. Never one edit per file. |
| 2 parts or more, each producing its own files (a document per folder, a feature per module) | **One subagent per part, in parallel**: your first tool call launches them all. You do not search, map or read the parts yourself. |
| Steps that depend on each other, or work that outlives this session | **[Task store](.aikido/hard_points/system/task-store/SKILL.md)**: one card per part, with the files it `touches`. |

**On every route**

- [`tools.md`](tools.md) holds the project topology and the modules and Skills discovered in it, with their exact commands. Use them
  **instead of** `grep`, `find`, `head`, `cat` and file-by-file reading, from the first call.
- Group independent searches, reads and commands in one call, or in several calls of the same message.

**Parallel subagents**: launch them **all in the same message**. Each brief holds the task profile, its scope, the files it alone writes, the
expected result, the checks to run, and the lines of `tools.md` it needs, copied (a subagent may not see that file), and who to ask
for a missing fact when a message tool exists. Plain text, no JSON descriptor, no copy of the conversation. Ask for
a report of a few lines. Then check the whole once, without redoing their work. Parts that write the same files go to one
agent. Unsure: `node .aikido/hard_points/system/task-store/task.mjs task plan batches --file plan.json` tells which can start now, and what each of the others waits for.

**Same replacement everywhere**: the request itself is the approval.
`node .aikido/hard_points/system/refactoring/scripts/refactor.mjs plan --find "old" --replace "new" --word --apply`
reports files and matches, and can undo (`rollback --plan ID`). `--regex`, `--path DIR`, `--ext ts` narrow it.

Specialists: [agents](agents_list.md) | [commands](commands_list.md) | [skills](skills_list.md). Pick one when its description matches the task.

### Knowledge

- **Entry point**: [`.aikido/index.md`](.aikido/index.md) leads to the project's documents; load only what the request needs.
- **Priority**: `.aikido/hard_points/` (method, immutable) > `.aikido/gen/` (project Truth Tables)
  > `.aikido/spec/` (personal, ignored unless explicitly activated).
- **Learned rules**: read [`.aikido/gen/learned.md`](.aikido/gen/learned.md) at the start of every request,
  together with the hard points (mandatory, even when it holds no rule yet). Maintained by `/learn`.
- **Internal agents** (`agent-aikido-*`) do not load `.aikido/index.md`; exchanges with them are strict JSON.

Details when needed: [orchestrator](.aikido/hard_points/agents/agent-aikido-orchestrator.md) (works with the host's native one),
[`swarm.md`](.aikido/hard_points/system/orchestrator/swarm.md) (delegation, agent reuse),
[Kimono capability gate](.aikido/hard_points/system/search/SKILL.md) (search and fallback).
