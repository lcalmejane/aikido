---
description: Publish a tested workflow/2 version to the project's Core Agent, after confirmation. Do NOT use for untested drafts or replacing an already published version.
hosts: all
---

# /workflow-publish

Apply the [aikido-workflow skill](.aikido/hard_points/system/aikido-workflow/SKILL.md).

1. Check `validate` and `test` (`complete: true`) on the exact version to publish.
2. Preview id, version, SHA-256 and the diff against the published version.
3. Publishing reaches every project member: ask for confirmation, then save the
   version with `publication: published` on the remote Core Agent. Never overwrite a
   published version.
4. If the remote Core Agent is unavailable (`aikido task host status`), stop and report it.

## Execution contract

1. Preview every write and apply it only after the user's confirmation (with the plan ID when a script gives one).
2. If a required tool, runtime, file or permission is missing, stop before writing and report `blocked`.
3. Answer in short Markdown citing the files used; for an agent caller, return one JSON `task-result/1` object ([contract](../references/contract.schema.json)).
