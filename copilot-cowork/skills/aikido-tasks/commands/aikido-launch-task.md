---
description: Launch an explicitly requested private task through a verified authenticated host action. Do NOT use for creating a plan, scheduling for later or resuming a waiting task.
hosts: all
---

# /aikido-launch-task

## Fiche

Apply the [aikido-tasks skill](.aikido/hard_points/system/aikido-tasks/SKILL.md).

Use this only when the user explicitly asks to launch or execute a task. Ordinary
conversation, analysis or implementation requests stay in the current
conversation unless the user asks for a task card.

1. Collect a private prompt, optional title, installed agent/persona, configured
   provider and execution mode. Pin `automatic@1.0.0` by default, or use another
   workflow only when its exact ID/version is available in authenticated host
   context or explicitly provided by the user. Require Act mode; do not bypass
   Plan, permissions or confirmation.
2. Discover the current host's actual authenticated task-action capability.
   The host must authenticate the actor and bind project/session scope itself.
   Select Core Agent only if the live Core descriptor advertises that exact
   enabled target. A disabled target is never replaced by another provider,
   AI Hub, Kimono MCP or local runner.
3. If a real host launch adapter is unavailable, stop and report that launch is
   unavailable. Do not create a partial card, infer an MCP tool name, or claim
   that a prepared request was dispatched.
4. Keep the prompt in a private file outside the checkout; never put it in
   command-line arguments, logs, the Memory Bank, Kimono, RAG or shared output.
   The Node task-store CLI may prepare a typed create envelope from private
   files, but it does not authenticate, invoke the host or launch work.
5. Include the selected `workflowId` and `workflowVersion` in the create
   envelope. `task-service/1` create accepts these fields and Core validates
   that the pinned workflow exists. Show a preview (title, agent/provider, exact
   workflow ID/version, scope and target) and ask for confirmation before invoking the
   discovered authenticated action. If Core rejects an unavailable workflow,
   do not silently fall back; obtain an explicit selection and use a new
   submission ID.
   The selected Core target is a client-side guard, not a command input;
   Core derives the authorized provider route from session settings.
   Report a launch only from the host's matching verified acknowledgement.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).
