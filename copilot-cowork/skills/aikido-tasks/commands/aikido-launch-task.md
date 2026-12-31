---
description: Launch an explicitly requested private task with the agents of the current CLI, or on the Core Agent when present. Do NOT use for creating a plan, scheduling for later or resuming a waiting task.
hosts: all
---

# /aikido-launch-task

## Fiche

Apply the [aikido-tasks skill](.aikido/hard_points/system/aikido-tasks/SKILL.md).

Use this only when the user explicitly asks to launch or execute a task. Ordinary
conversation, analysis or implementation requests stay in the current
conversation unless the user asks for a task card.

Without a Core Agent (`aikido task host status`), or with `--local`: create the card
if needed, then follow the [local path](.aikido/hard_points/system/task-store/SKILL.md#local-path-the-store-organises-the-agents-of-this-cli-work).
The agents of the current CLI do the work; the request to launch is the confirmation.

With a Core Agent:

1. Collect a private prompt, optional title, installed agent or persona and provider.
   Use `automatic` by default, or a workflow listed by `aikido task workflow list` or
   named by the user. Do not bypass Plan mode, permissions or confirmation.
2. Keep the prompt in a private file outside the checkout; never put it in
   command-line arguments, logs, the Memory Bank, Kimono, RAG or shared output.
3. Show title, agent, provider, workflow and target, get confirmation, then run
   `aikido task launch --prompt-file <file>`.
4. A disabled target or an unavailable workflow is reported, never replaced by
   another provider or runner. Report a launch only from the host's acknowledgement.

## Execution contract

1. On a Core Agent, preview every write and apply it only after the user's confirmation.
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).
