/**
 * Fake ACP agent for tests, run as a child process. It speaks raw newline-delimited
 * JSON-RPC so the tests exercise the real wire format rather than the SDK.
 *
 * Usage: node fake-acp-agent.ts <scenario> [insideFile] [outsideFile] [writeFile] [linkFile]
 */
import { createInterface } from "node:readline";

type Json = Record<string, unknown>;
type Id = number | string;

const [scenario = "default", insideFile = "", outsideFile = "", writeFile = "", linkFile = ""] =
  process.argv.slice(2);

const pending = new Map<number, (message: Json) => void>();
let nextId = 1000;
let cancelWaiter: (() => void) | undefined;
let turnCount = 0;

const PERMISSION_OPTIONS = [
  { optionId: "allow", name: "Allow once", kind: "allow_once" },
  { optionId: "reject", name: "Reject once", kind: "reject_once" },
];

function isRecord(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringAt(record: Json, key: string): string {
  const value = record[key];
  return typeof value === "string" ? value : "";
}

function send(message: Json): void {
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
}

function respond(id: Id, result: Json): void {
  send({ id, result });
}

function notifyUpdate(sessionId: string, update: Json): void {
  send({ method: "session/update", params: { sessionId, update } });
}

function note(sessionId: string, value: string): void {
  notifyUpdate(sessionId, {
    sessionUpdate: "agent_message_chunk",
    content: { type: "text", text: value },
  });
}

function callClient(method: string, params: Json): Promise<Json> {
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    send({ id, method, params });
  });
}

/** "ok" when the client answered with a result, otherwise the JSON-RPC error code. */
function outcomeOf(response: Json): string {
  const error = response.error;
  if (isRecord(error) && typeof error.code === "number") return String(error.code);
  return "ok";
}

function resultOf(response: Json): Json {
  return isRecord(response.result) ? response.result : {};
}

function permissionText(response: Json): string {
  const outcome = resultOf(response).outcome;
  if (!isRecord(outcome) || outcome.outcome !== "selected") return "cancelled";
  return `selected:${typeof outcome.optionId === "string" ? outcome.optionId : "?"}`;
}

function askPermission(
  sessionId: string,
  toolCallId: string,
  kind: string,
  path?: string,
): Promise<Json> {
  const locations = path === undefined ? [] : [{ path }];
  return callClient("session/request_permission", {
    sessionId,
    toolCall: { toolCallId, title: `${kind} tool`, kind, status: "pending", locations },
    options: PERMISSION_OPTIONS,
  });
}

function streamPrompt(sessionId: string): Promise<string> {
  notifyUpdate(sessionId, {
    sessionUpdate: "agent_thought_chunk",
    content: { type: "text", text: "thinking" },
  });
  note(sessionId, "Hello");
  notifyUpdate(sessionId, {
    sessionUpdate: "tool_call",
    toolCallId: "tool-1",
    title: "Read notes",
    kind: "read",
    status: "pending",
  });
  notifyUpdate(sessionId, {
    sessionUpdate: "tool_call_update",
    toolCallId: "tool-1",
    status: "completed",
  });
  notifyUpdate(sessionId, {
    sessionUpdate: "plan",
    entries: [{ content: "Step one", priority: "high", status: "in_progress" }],
  });
  notifyUpdate(sessionId, { sessionUpdate: "usage_update", used: 1, size: 10 });
  return Promise.resolve("end_turn");
}

async function permissionPrompt(sessionId: string): Promise<string> {
  const execute = await askPermission(sessionId, "exec-1", "execute");
  note(sessionId, `execute:${permissionText(execute)}`);
  const read = await askPermission(sessionId, "read-1", "read", insideFile);
  note(sessionId, `read:${permissionText(read)}`);
  return "end_turn";
}

async function fsPrompt(sessionId: string): Promise<string> {
  const inside = await callClient("fs/read_text_file", { sessionId, path: insideFile });
  const content = resultOf(inside).content;
  note(sessionId, `inside:${typeof content === "string" ? content : ""}`);
  const outside = await callClient("fs/read_text_file", { sessionId, path: outsideFile });
  note(sessionId, `outside:${outcomeOf(outside)}`);
  const link = await callClient("fs/read_text_file", { sessionId, path: linkFile });
  note(sessionId, `link:${outcomeOf(link)}`);
  const write = await callClient("fs/write_text_file", {
    sessionId,
    path: writeFile,
    content: "changed",
  });
  note(sessionId, `write:${outcomeOf(write)}`);
  const terminal = await callClient("terminal/create", {
    sessionId,
    command: "echo",
    args: ["hi"],
  });
  note(sessionId, `terminal:${outcomeOf(terminal)}`);
  return "end_turn";
}

function cancelPrompt(sessionId: string): Promise<string> {
  note(sessionId, "working");
  return new Promise((resolve) => {
    cancelWaiter = () => {
      resolve("cancelled");
    };
  });
}

/** Writes pending output, then exits, so the crash scenario's last chunk reaches the client. */
function exitAfterFlush(code: number): void {
  process.stdout.write("", () => {
    process.exit(code);
  });
}

/** Many chunks immediately before the response, so the client sees them queued together. */
const BURST_CHUNKS = 200;

function burstPrompt(sessionId: string): Promise<string> {
  for (let index = 0; index < BURST_CHUNKS; index += 1) note(sessionId, `${String(index)},`);
  return Promise.resolve("end_turn");
}

/** Replies with the prompt text inside a fenced JSON block, so tests can see exactly what the agent received. */
function echoPrompt(sessionId: string, promptText: string): Promise<string> {
  note(sessionId, `Result:\n\`\`\`json\n${JSON.stringify({ echoed: promptText })}\n\`\`\``);
  return Promise.resolve("end_turn");
}

/** Turns are counted per process. The gateway starts one process per session, so this counts turns per session. */
function sessionTurn(sessionId: string, promptText: string): Promise<string> {
  turnCount += 1;
  if (scenario === "invalid-then-echo" && turnCount === 1) {
    note(sessionId, "I cannot put that in JSON.");
    return Promise.resolve("end_turn");
  }
  if (scenario === "crash-after-first" && turnCount === 2) {
    note(sessionId, "about to crash");
    exitAfterFlush(3);
    return new Promise(() => undefined);
  }
  return echoPrompt(sessionId, promptText);
}

function runScenario(sessionId: string, promptText: string): Promise<string> {
  switch (scenario) {
    case "permission":
      return permissionPrompt(sessionId);
    case "fs":
      return fsPrompt(sessionId);
    case "cancel":
      return cancelPrompt(sessionId);
    case "crash":
      note(sessionId, "about to crash");
      exitAfterFlush(3);
      return new Promise(() => undefined);
    case "burst":
      return burstPrompt(sessionId);
    case "stuck":
      // Ignores session/cancel and never answers, so the gateway must kill the process.
      return new Promise(() => undefined);
    case "echo":
    case "invalid-then-echo":
    case "crash-after-first":
      return sessionTurn(sessionId, promptText);
    default:
      return streamPrompt(sessionId);
  }
}

/** Text of the ACP prompt content blocks, joined in order. */
function promptTextOf(params: Json): string {
  const blocks: unknown = params.prompt;
  if (!Array.isArray(blocks)) return "";
  return blocks.map((block: unknown) => (isRecord(block) ? stringAt(block, "text") : "")).join("");
}

function onRequest(id: Id, method: string, params: Json): void {
  if (scenario === "silent") return;
  switch (method) {
    case "initialize":
      respond(id, { protocolVersion: scenario === "badversion" ? 99 : 1, agentCapabilities: {} });
      return;
    case "session/new":
      respond(id, { sessionId: "upstream-1" });
      return;
    case "session/prompt":
      void runScenario(stringAt(params, "sessionId"), promptTextOf(params)).then((stopReason) => {
        respond(id, { stopReason });
      });
      return;
    default:
      send({ id, error: { code: -32601, message: `Unknown method ${method}` } });
  }
}

function onNotification(method: string): void {
  if (method === "session/cancel" && scenario === "cancel") cancelWaiter?.();
}

function route(message: Json): void {
  if (typeof message.method !== "string") {
    if (typeof message.id === "number") {
      const resolve = pending.get(message.id);
      pending.delete(message.id);
      resolve?.(message);
    }
    return;
  }
  const params = isRecord(message.params) ? message.params : {};
  if (message.id === undefined) {
    onNotification(message.method);
  } else if (typeof message.id === "number" || typeof message.id === "string") {
    onRequest(message.id, message.method, params);
  }
}

function handleLine(line: string): void {
  let message: unknown;
  try {
    message = JSON.parse(line);
  } catch {
    return;
  }
  if (isRecord(message)) route(message);
}

const lines = createInterface({ input: process.stdin });
lines.on("line", handleLine);
// The client closes stdin when it is done with the agent; exit with it.
lines.on("close", () => {
  process.exit(0);
});
