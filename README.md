<div align="center">

<img src="apps/mcp/assets/aporia.svg" width="112" alt="Aporia mascot, a manta ray" />

# Aporia

**An AI-powered engine for reasoning, exploration, and discovery.**

_Think first. Explore what happens. Discover why._

[Getting started](#getting-started) · [How it works](#how-it-works) · [Interactive scenes](#interactive-scenes) · [Contributing](#development)

</div>

---

Most AI assistants are built to give you answers. **Aporia helps you find your own.**

Instead of immediately explaining a concept or solving a problem, Aporia invites you to make a prediction, test an idea, inspect the outcome, and revise your reasoning. It combines guided dialogue with interactive visual experiences, so curiosity becomes something you can act on.

It's not just for studying. Use it to explore a scientific idea, reason through an engineering decision, investigate a problem, or learn something unfamiliar.

## See the difference

| A typical assistant                    | With Aporia                                                     |
| :------------------------------------- | :-------------------------------------------------------------- |
| “The area of a square is side × side.” | “What do you think happens to the area if we double the side?”  |
| Gives an explanation.                  | Lets you **predict**, manipulate a figure, and see the result.  |
| Moves on after an answer.              | Asks you to explain **why** your prediction did or didn't hold. |

> **The goal isn't to make answers harder to get. It's to make understanding easier to build.**

## How it works

<div align="center">

**Predict → Explore → Observe → Explain → Discover**

</div>

1. **Start with a question.** Tell Aporia what you're trying to understand, investigate, create, or debug.
2. **Choose a useful next step.** In guided exploration, make a prediction before revealing its outcome. Ask for a direct explanation when that is what you need.
3. **Explore an interactive scene.** Change parameters, test hypotheses, and watch how the system behaves.
4. **Explain what changed.** Reflect on the evidence, question assumptions, and refine your reasoning.
5. **Build on what you learned.** Aporia can track learning evidence locally to help guide later sessions.

## Interactive scenes

Aporia uses interactive figures within supported AI clients. Scenes let you manipulate the visualization and return observations to the conversation. Predictions and explanations are recorded from your actual chat replies.

The aim is not to decorate explanations with images. **The visual is part of the reasoning process.**

### Try asking

> I want to understand why doubling the side of a square doesn't just double its area. Use Aporia. Don't give me the formula first.

Or:

> Help me reason through a research hypothesis. Challenge my assumptions, ask for predictions, and help me design a test.

The first example is a concrete interactive learning scenario. Other domains depend on the tools and context available in your AI client.

## Getting started

### Claude Code

Add the plugin marketplace, then install Aporia:

```bash
claude plugin marketplace add miguelcsx/aporia
claude plugin install aporia@aporia
```

To install it for everyone who opens a project, commit this to the project's `.claude/settings.json`. The `marketplace`
branch lists Aporia by a relative path, which Claude Code installs from project settings (it fetches external plugin
sources only from user settings); the `marketplace-v<version>` tags pin one release:

```json
{
  "extraKnownMarketplaces": {
    "aporia": { "source": { "source": "github", "repo": "miguelcsx/aporia", "ref": "marketplace" } }
  },
  "enabledPlugins": { "aporia@aporia": true }
}
```

On macOS and Linux the plugin needs no Node: on first start it downloads Aporia's executable for your computer from the
GitHub release, checks its SHA-256 and keeps it in the plugin's data directory. The first session does not wait for
that download: with Node 22 or newer the bundled server serves it, and without Node the plugin answers the connection
and the tool list at once and starts the executable at the first tool call. Offline, or on other systems, it runs the
bundled server with Node 22 or newer.

### Codex

```bash
codex plugin marketplace add miguelcsx/aporia --ref marketplace
codex plugin add aporia@aporia
```

> **Repository access:** Aporia is currently private. Installation requires access to this GitHub repository. For Codex with SSH access, use `codex plugin marketplace add git@github.com:miguelcsx/aporia.git --ref marketplace` instead of the shorter marketplace command.

### Claude Desktop

In **Customize → Plugins → Add marketplace**, add `miguelcsx/aporia` and install Aporia. Claude Desktop can also load the
`aporia.mcpb` extension (built with `pnpm --dir apps/mcp mcpb`), which runs the same server over stdio. Availability of interactive figures
depends on your Claude Desktop build.

### Orca

Orca runs Claude Code or Codex, so install Aporia in one of them as above. Where Orca's native chat draws the MCP Apps
card, that card is the figure. Where it does not, the agent publishes a copy at the saved state with the server's
`--orca-visual` command; see [CONTRIBUTING](CONTRIBUTING.md#orca-native-chat).

### Other MCP-compatible clients

Aporia also includes an MCP server with two transports, both on your machine: stdio, and HTTP on `127.0.0.1`. Setup and development instructions are in [the MCP README](apps/mcp/README.md).

### What each client gets

Interactive figures are MCP Apps views, so they appear only in a client that renders MCP Apps. Every client gets the
conversation, the project memory and a text fallback: a figure's tool result carries its description, the open question
and, after the reveal, the computed readings as text.

| Client            | Install                                                         | Interactive figures                             | Without them  |
| :---------------- | :-------------------------------------------------------------- | :---------------------------------------------- | :------------ |
| Claude Code       | `claude plugin install aporia@aporia`                           | Only if your Claude Code build renders MCP Apps | Text fallback |
| Codex             | `codex plugin add aporia@aporia`                                | Only if your Codex build renders MCP Apps       | Text fallback |
| Claude Desktop    | Customize → Plugins → Add marketplace, or the `.mcpb` extension | Only where your build renders MCP Apps          | Text fallback |
| Orca              | Install in Claude Code or Codex                                 | Card, or a saved-state copy in the native chat  | Text fallback |
| Other MCP clients | stdio or HTTP server, see [the MCP README](apps/mcp/README.md)  | Only if the client supports MCP Apps            | Text fallback |

**Aporia is local only.** It runs on your machine and never listens beyond loopback. Claude on the web and on mobile, and
ChatGPT, connect only to remote servers, so they are not supported.

This repository does not test any of these clients for rendering, so no row says "yes". Check yours with the
[smoke test](#when-something-goes-wrong) and by asking for a figure.

## What's inside

| Component                | Purpose                                                                                        |
| :----------------------- | :--------------------------------------------------------------------------------------------- |
| **Guided playbooks**     | Structure exploration for different contexts instead of immediately generating a final answer. |
| **Interactive scenes**   | Render manipulable figures and bring predictions and observations back into the chat.          |
| **Local learning state** | Keep track of concepts, open misconceptions, and evidence gathered during a session.           |
| **MCP integration**      | Bring Aporia's tools into compatible assistants and clients.                                   |

Aporia currently exposes tools for retrieving guidance, reading and updating learner state, and displaying scenes. The broader vision is to support exploratory reasoning across learning, research, and creative work; not every envisioned workflow is implemented yet.

## Limitations

- The repository is private: installing needs access to it.
- There is no Windows executable. The plugin launcher is POSIX shell and the executables are built for macOS and Linux
  (x64 and arm64); elsewhere the plugin runs the bundled server with Node 22 or newer.
- The scene primitives are marked `experimental` in [`contracts/schemas/primitives`](contracts/schemas/primitives), and
  the sandbox primitive, which runs figure code written by the assistant, is one of them.
- Not every envisioned workflow is implemented; see "What's inside" above.
- Figures depend on the client's MCP Apps support. Without it you get the text fallback.
- Aporia keeps a plain record of what happened in a project. It does not score understanding, schedule reviews or send
  reminders.

## When something goes wrong

**Where the log is.** The server writes one redacted line per request to `$APORIA_HOME/logs/server.log` (`~/.aporia/logs/server.log`
by default), rotating at about 1 MB and keeping the previous file as `server.log.1`. The figure view adds its own
diagnostic lines to the same file, prefixed `view`. Projects live beside it in `$APORIA_HOME/projects/<slug>/`.

**Run the smoke test.** It starts the built server over stdio and over loopback HTTP in a temporary home and checks
the tools:

```bash
pnpm install
pnpm contracts:build
pnpm --dir apps/mcp build:server
pnpm --dir apps/mcp smoke
```

**Reinstall.** In Claude Code, remove and add the plugin again, then start a new session:

```bash
claude plugin uninstall aporia@aporia
claude plugin marketplace update aporia
claude plugin install aporia@aporia
```

On macOS and Linux the launcher keeps the downloaded executable in `$CLAUDE_PLUGIN_DATA/bin/<version>/` (outside Claude Code,
`${XDG_CACHE_HOME:-~/.cache}/aporia/bin/<version>/`). If a download was interrupted or its SHA-256 did not match, delete that
version's folder and start a session; the launcher fetches it again. Your projects are in `$APORIA_HOME`, not there, so
reinstalling does not touch them.

## Development

This repository is a TypeScript/pnpm workspace. You can build and test the MCP application locally:

```bash
pnpm install
pnpm contracts:build
pnpm build
pnpm --dir apps/mcp dev:host
```

Open `http://127.0.0.1:5180` to preview interactive scenes in the local development host.

Source landmarks:

- [`apps/mcp`](apps/mcp) — MCP server, plugin packaging, and interactive widget.
- [`packages/core`](packages/core) — shared domain logic.
- [`packages/scene-runtime`](packages/scene-runtime) — scene runtime.
- [`packages/scene-3d`](packages/scene-3d) — 3D scene support.
- [`contracts`](contracts) — shared schemas and contracts.

See [CONTRIBUTING.md](CONTRIBUTING.md) if you'd like to contribute.

---

<div align="center">

<img src="apps/mcp/assets/aporia.svg" width="40" alt="" />

**Aporia** — Learn by discovering.

_Built around a simple belief: the best AI doesn't replace your thinking. It expands it._

</div>
