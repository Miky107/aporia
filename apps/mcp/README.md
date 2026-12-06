# Aporia MCP

Aporia combines an MCP server, an MCP Apps figure widget, shared authoring
instructions and local project storage. The assistant conducts the conversation;
the widget renders and manipulates figures. It does not run a separate lesson,
send chat messages or infer learning evidence from clicks.

## Tools

| Tool             | Purpose                                                                       |
| ---------------- | ----------------------------------------------------------------------------- |
| `aporia_begin`   | Start or reopen a project, select the current mode and return its playbook.   |
| `aporia_asset`   | Register sourced image or SVG bytes for figures; returns a reference.         |
| `aporia_guide`   | Read shared procedures, representation guidance or a primitive contract.      |
| `aporia_preview` | Inspect a native SVG draft as PNG without saving or opening a card.           |
| `aporia_show`    | Open a new figure or reopen a saved figure that is no longer visible.         |
| `aporia_update`  | Update the open figure's focus, parameters, presentation or versioned source. |
| `aporia_record`  | Save actual reasoning, evidence, sources, decisions and mode changes.         |
| `aporia_project` | Read project progress or recover a figure's source and live state.            |
| `aporia_recall`  | Find existing projects and recorded concepts.                                 |

The widget uses app-only tools to follow display revisions and save interactions.
A figure with an open prediction requires the actual quoted prediction before
reveal. Direct explanations and exploration do not require an invented exercise.
The assistant chooses teaching progression from the conversation; reader controls
manipulate the phenomenon being explained.

## Build and validate

From the repository root, using Node.js 22 or later and pnpm 10:

```bash
pnpm install
pnpm contracts:build
pnpm build
pnpm check
pnpm --dir apps/mcp smoke
```

The smoke test launches the built server over stdio and authenticated HTTP in
isolated temporary storage. It does not use a learner's project files.

## Local figure host

```bash
pnpm --dir apps/mcp dev:host
```

Open `http://localhost:5180`. The development host supplies mock MCP Apps context
to the built widget. It is useful for rendering and interaction checks; it does
not establish that a figure was successfully composed through the real server.
Use an isolated `APORIA_HOME` when testing the full server workflow. Keep personal
projects, exploratory galleries and screenshots outside version control.

## Connect a local MCP client

The built entry point defaults to stdio. Configure the client's MCP server entry
with Node.js and the absolute path of your checkout:

```json
{
  "mcpServers": {
    "aporia": {
      "command": "node",
      "args": ["/absolute/path/to/aporia/apps/mcp/dist/main.js"]
    }
  }
}
```

The client must support MCP Apps to display the interactive widget. Source and
project tools can still return text, but that is not a claim of visual support
in every MCP client. Plugin installation is described in the root
[README](../../README.md#getting-started).

## HTTP transport

```bash
node apps/mcp/dist/main.js --http
```

The default endpoint is `http://127.0.0.1:8731/mcp`. `PORT` also selects HTTP and
sets its port. `APORIA_HOST` controls the bind address. Non-loopback binding
requires `APORIA_TOKEN`; when configured, `/mcp` checks the HTTP
`Authorization: Bearer <token>` header. Hashed engine assets are served under
`/assets/`. On a loopback bind, `/mcp` also refuses a `Host` or `Origin` that is
not loopback or the host of `APORIA_PUBLIC_URL` (DNS rebinding); `/assets/` stays
public. `APORIA_PUBLIC_URL` supplies the externally reachable connector URL
and widget asset origin for a remote deployment. HTTPS termination and the
client's connector configuration belong to the deployment environment.

## Local storage

`APORIA_HOME` defaults to `~/.aporia`. Projects live in
`projects/<slug>/project.json`, with versioned scene files under
`projects/<slug>/figures/fig-N/vM.json` and a generated project summary.
The server stores project goals, locale, mode history, reasoning records,
provenance, scene source and final interaction/presentation state. Projects and
authored versions have no age-based deletion. Diagnostic logs rotate separately;
interactions and animation frames do not create automatic learning evidence.
The HTTP transport uses the server's filesystem. The AI client receives tool
calls, results and figure context as part of its conversation.

## Authoring and packaging

Primitive schemas in `contracts/` define accepted scene fields. Shared
playbooks in `playbooks/` generate the skill and host instructions. Read the
relevant guide instead of copying a topic-specific demo into a new request.
Code, comments, documentation and shared examples use English. Authored figure
content follows the reader's language; translations and explicit localization
fixtures may use other languages.

```bash
pnpm --dir apps/mcp release
```

This builds the server, widget, instruction bundles and installable plugin
packages. The marketplace workflow builds and publishes only from `v*` version tags. Versions come from the package manifests. Personal design notes
and local project stores are not plugin inputs.
