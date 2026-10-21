/**
 * Fake headless CLI for tests. Reads the prompt from stdin, prints canned output
 * for one scenario, and exits with the scenario's code.
 *
 * Usage: node fake-headless-agent.ts <scenario>
 */

interface Script {
  readonly lines: readonly string[];
  readonly exitCode: number;
}

const scenario = process.argv[2] ?? "claude-ok";

const CLAUDE_OK: readonly string[] = [
  '{"type":"system","subtype":"init","session_id":"s1"}',
  '{"type":"assistant","message":{"content":[{"type":"thinking","thinking":"plan"}]}}',
  '{"type":"assistant","message":{"content":[{"type":"text","text":"Hello from claude"}]}}',
  '{"type":"assistant","message":{"content":[{"type":"tool_use","id":"toolu_1","name":"Read","input":{"file_path":"/x"}}]}}',
  '{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"toolu_1","content":"ok"}]}}',
  '{"type":"result","subtype":"success","is_error":false,"result":"Hello from claude","stop_reason":"end_turn"}',
];

const CODEX_OK: readonly string[] = [
  '{"type":"thread.started","thread_id":"t1"}',
  '{"type":"turn.started"}',
  '{"type":"item.started","item":{"id":"item_0","type":"command_execution","command":"ls","status":"in_progress"}}',
  '{"type":"item.completed","item":{"id":"item_0","type":"command_execution","command":"ls","aggregated_output":"a\\n","exit_code":0,"status":"completed"}}',
  '{"type":"item.completed","item":{"id":"item_1","type":"agent_message","text":"Listed files"}}',
  '{"type":"turn.completed","usage":{"input_tokens":1,"output_tokens":1}}',
];

const CODEX_FAILED: readonly string[] = [
  '{"type":"turn.started"}',
  '{"type":"item.started","item":{"id":"item_0","type":"command_execution","command":"false"}}',
  '{"type":"item.completed","item":{"id":"item_0","type":"command_execution","command":"false","exit_code":1,"status":"failed"}}',
  '{"type":"turn.failed","error":{"message":"Rate limited"}}',
];

const GARBAGE: readonly string[] = [
  "not json at all",
  '{"type":"unknown","x":1}',
  '{"type":"assistant","message":{"content":"not-an-array"}}',
  '{"type":"assistant","message":{"content":[{"type":"text","text":"still here"}]}}',
  '{"type":"result","subtype":"success","is_error":false,"result":"still here","stop_reason":"end_turn"}',
];

function echoScript(input: string): Script {
  const text = JSON.stringify(input.trim());
  return {
    lines: [
      `{"type":"assistant","message":{"content":[{"type":"text","text":${text}}]}}`,
      '{"type":"result","subtype":"success","is_error":false,"result":"done","stop_reason":"end_turn"}',
    ],
    exitCode: 0,
  };
}

function scriptFor(name: string, input: string): Script | undefined {
  switch (name) {
    case "claude-ok":
      return { lines: CLAUDE_OK, exitCode: 0 };
    case "claude-error":
      return {
        lines: [
          '{"type":"result","subtype":"error_max_turns","is_error":true,"result":"Stopped early"}',
        ],
        exitCode: 1,
      };
    case "codex-ok":
      return { lines: CODEX_OK, exitCode: 0 };
    case "codex-failed":
      return { lines: CODEX_FAILED, exitCode: 1 };
    case "fail":
      return {
        lines: ['{"type":"assistant","message":{"content":[{"type":"text","text":"partial"}]}}'],
        exitCode: 2,
      };
    case "garbage":
      return { lines: GARBAGE, exitCode: 0 };
    case "echo":
      return echoScript(input);
    default:
      return undefined;
  }
}

function finish(input: string): void {
  if (scenario === "hang") {
    // Announces that the turn started, then stays alive until the gateway kills it.
    process.stdout.write(
      '{"type":"assistant","message":{"content":[{"type":"text","text":"working"}]}}\n',
    );
    setInterval(() => undefined, 60_000);
    return;
  }
  const script = scriptFor(scenario, input);
  if (script === undefined) {
    process.exitCode = 64;
    return;
  }
  const body = script.lines.map((line) => `${line}\n`).join("");
  process.stdout.write(body, () => {
    process.exit(script.exitCode);
  });
}

let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk: string) => {
  input += chunk;
});
process.stdin.on("end", () => {
  finish(input);
});
