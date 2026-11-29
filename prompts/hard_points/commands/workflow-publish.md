---
description: Publish a tested workflow/2 version to the project's Core Agent, after confirmation. Do NOT use for untested drafts or replacing an already published version.
hosts: all
---

# /workflow-publish

Apply the [aikido-workflow skill](../system/aikido-workflow/SKILL.md).

1. Check `validate` and `test` (`complete: true`) on the exact version to publish.
2. Preview id, version, SHA-256 and the diff against the published version.
3. Publishing reaches every project member: ask for confirmation, then save the
   version with `publication: published` on the remote Core Agent. Never overwrite a
   published version.
4. If the remote Core Agent is unavailable (`aikido task host status`), stop and report it.
