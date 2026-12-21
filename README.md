# AI-KIDO Method

AI-KIDO is a method to build and maintain the knowledge base of a project, written in Markdown and stored in the
project, so that agents read verified facts instead of rediscovering them. This plugin adds its commands, Skills and
agents to Claude Code, and the files that initialize a project.

## Start

1. Install **AI-KIDO Method** from the Claude plugin directory.
2. Open the project, then run `/aikido-method:init-aikido`.
3. Read the plan, then confirm it. Nothing is written before.

`/aikido-method:maj-aikido --update` updates an initialized project, also with a plan to confirm. Updating the plugin
does not change the projects. In a project, its own `.aikido/` files take priority over those of the plugin.

Requirements: Node.js 24 or newer, and Git. The plugin installs neither.

## What it runs

- The plugin has no hook and no MCP server: nothing runs at installation or when a session starts.
- Commands and Skills ask Claude to run the Node.js scripts of this plugin, as readable source, or the copies installed
  in the project. Claude Code permissions apply.
- Those scripts call `git`. Some call a program that you installed, only for the function that needs it: `rtk`
  (version), `pcre2grep` (search plans), `wget` and `pandoc` (`download-site`), `atx` (`aikido-atx`).

## What it writes

- In the project, after confirmation of the plan: `.aikido/`, the AI-KIDO blocks of `AGENTS.md`, `CLAUDE.md` and
  `.gitignore`, the lists `agents_list.md`, `commands_list.md`, `skills_list.md` and `tools.md`, `LICENSE` and
  `TRADEMARK.md`. The plan names each file.
- In the user data directory: the task cards (`aikido/tasks/`).
- In `~/.aikido/core-agent/`: the token of a Tatami Core Agent, only if you save a connection with
  `/aikido-method:aikido-core-agent-config`. The file is readable by you only, and the same command deletes it.
- In the temporary directory: plans of the refactoring engine.
- In `.aikido/spec/logs/`: your prompts, only if you set `LLM_TRACIBILITY=TRUE` in `.aikido/index.md`. It is off by
  default.

## What it sends

The plugin has no telemetry and no server of its own. It uses the network only for these functions:

| Function | Destination | Data |
|---|---|---|
| `aikido-deps-check` | npm, crates.io, PyPI, Go proxy, Open VSX, GitHub, Docker Hub and the image registries that the project names | Names and versions of public dependencies; `--offline` sends nothing |
| `skill-manage` | The Git repository set in `.aikido/hard_points/configuration/skills.cfg` | Git requests |
| `download-site` | The site that you give | Page requests |
| Task commands | The Tatami Core Agent that you configured, if any | Task cards, workflows and project name |

## Credentials it can read

- `AIKIDO_CORE_AGENT_TOKEN`, with `AIKIDO_CORE_AGENT_URL`, `AIKIDO_CORE_AGENT_PROJECT` and `AIKIDO_CORE_AGENT_USER`:
  sent only to that Core Agent, over HTTPS or on this computer.
- `AIKIDO_GIT_TOKEN`: sent only to the HTTPS Git repository of `skill-manage`.

Both are optional. The plugin reads no other token.

## License

MIT. The AI-KIDO name is covered by `TRADEMARK.md`. Source and support:
[github.com/lcalmejane/aikido](https://github.com/lcalmejane/aikido).
