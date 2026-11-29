---
description: Show, save or clear the connection used to reach a remote Tatami Core Agent. Do NOT use for launching tasks or storing tokens in files; tokens stay in environment variables.
hosts: all
---

# /aikido-core-agent-config

## Fiche

Use `aikido task config core-agent show`, `aikido task config core-agent set --url <url> --project <id> --token-env <VARIABLE>` or `aikido task config core-agent clear`. Never put a token on the command line or in the conversation. The address is stored in the ignored part of the knowledge base and the token in the private user directory.

**Preview and confirmation**: before `set` or `clear`, show the address, project and token variable name that will change and wait for confirmation; `show` is read-only. If a required tool, CLI, rule file or source is unavailable, stop and report it.
