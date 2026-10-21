# @aporia/agent-gateway

Private port between the Aporia app and the coding agents installed on the user's
machine (Claude Code, Codex, Gemini CLI, Copilot CLI). The gateway detects the
agents, starts a session, streams the agent's output as UI-agnostic `AgentEvent`s,
and stops the agent again. It has no UI and holds no credentials.

## Transports

- **ACP** (preferred). JSON-RPC 2.0 over newline-delimited stdio, using
  `@agentclientprotocol/sdk` 2.0.0 (stable v1 API). Supports permission requests
  and the folder read grant.
- **Headless** (fallback). One process per prompt, prompt written to stdin, output
  parsed line by line. Claude runs `claude -p --output-format stream-json --verbose
--permission-mode dontAsk`; Codex runs `codex exec --json -`. There is no
  permission channel.

Launch commands and detection order live in `src/registry.ts`.

## Usage

```ts
import { createAgentGateway } from "@aporia/agent-gateway";

const gateway = createAgentGateway();
const agents = await gateway.detect();
const { sessionId } = await gateway.startSession({
  agentId: "claude-code",
  cwd,
  grants: { readFolders: [cwd] },
});
for await (const event of gateway.prompt(sessionId, "Summarise the README")) {
  // message_chunk, thought_chunk, tool_call, tool_call_update, plan,
  // permission_request, done, error
}
await gateway.shutdown();
```

Misuse (unknown agent or session, busy session, invalid grant or working folder,
agent not installed) throws `GatewayError`. Runtime failures (crash, timeout,
protocol error) arrive as a terminal `error` event.

## Security

- **Credentials.** Aporia never reads, stores or forwards agent credentials. Each
  agent CLI authenticates with its own login. The gateway does not open agent
  configuration or credential directories, and it does not persist agent output.
- **Environment.** Child processes receive only the variables in `ALLOWED_ENV_KEYS`
  (`src/security/env.ts`): PATH, HOME, locale, terminal, temp and XDG directories,
  and proxy settings. Every other variable is dropped, including API keys.
- **Spawning.** Agents start with `shell: false` and an argument array. Their stderr
  is discarded so it cannot leak into events.
- **Folder grants.** A read is allowed only for a regular file inside a granted
  folder, after `realpath` on both sides. Traversal and symlink escape are refused.
  Files over 1 MiB are refused. The working folder must lie inside a grant. A
  missing file and a file outside the grant produce the same error.
- **Permissions (ACP).** Default policy: `think` is allowed; `read` and `search` are
  allowed only when every location resolves inside a grant; everything else
  (edit, delete, move, execute, fetch, switch_mode, other) is denied. A policy that
  throws counts as deny. A denial selects a reject option. A caller can supply its
  own policy through `GatewayOptions.policy`.
- **Writes and terminals.** The gateway advertises `fs.readTextFile` only. It
  answers `fs/write_text_file`, `terminal/*` and any other client method with
  JSON-RPC `methodNotFound` (-32601).
- **Headless limits.** The headless transport has no permission channel and does
  not enforce the read grant. Its only confinement is the working directory. What
  the CLI may read or run is governed by that CLI's own permission settings, which
  this package does not verify. The app should tell the user this before it
  starts a headless session.

## ACP methods used

Names from the SDK's stable v1 method constants at
[`src/v1/schema/index.ts`, tag v2.0.0](https://github.com/agentclientprotocol/typescript-sdk/blob/v2.0.0/src/v1/schema/index.ts):

| Method                                   | Direction                     | Use                                                    |
| ---------------------------------------- | ----------------------------- | ------------------------------------------------------ |
| `initialize`                             | client to agent, request      | Handshake; advertises `fs.readTextFile` only           |
| `session/new`                            | client to agent, request      | Opens a session in the working folder                  |
| `session/prompt`                         | client to agent, request      | Sends the prompt; its response carries the stop reason |
| `session/cancel`                         | client to agent, notification | Cancels the running prompt                             |
| `session/update`                         | agent to client, notification | Streams message, thought, tool, plan and usage updates |
| `session/request_permission`             | agent to client, request      | Answered by the permission policy                      |
| `fs/read_text_file`                      | agent to client, request      | Served only inside grants                              |
| `fs/write_text_file`                     | agent to client, request      | Refused (`methodNotFound`)                             |
| `terminal/create` and other `terminal/*` | agent to client, request      | Refused (`methodNotFound`)                             |

## Open questions

- Claude stream-json block shapes beyond text, thinking, tool_use, tool_result and
  the final result line are not verified.
- Codex item types `agent_message` and `command_execution` are confirmed. The
  shapes of `reasoning`, `file_change`, `mcp` and `turn.failed` are not verified.
- ACP launch commands (`npx` adapter packages, `gemini --acp`, `copilot --acp --stdio`)
  are pinned in `src/registry.ts` and need re-checking at each upgrade.
- The env allowlist drops API keys. CLIs that expect a key in the environment
  will fail until the user signs in through that CLI. This is intentional, but
  the app needs a policy for it.

## Tests

```sh
pnpm --filter @aporia/agent-gateway typecheck
pnpm --filter @aporia/agent-gateway lint
pnpm --filter @aporia/agent-gateway test
```

Integration tests run fake agents from `src/testing/`: `fake-acp-agent.ts` speaks
raw JSON-RPC, and `fake-headless-agent.ts` prints canned stream-json and JSONL. The
fixtures are `.ts` files run by Node's built-in type stripping.
