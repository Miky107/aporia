// Smoke test of the built server (dist/main.js): the same flow over stdio, then over HTTP with a Bearer token. Run
// `pnpm --dir apps/mcp build:server` first; `pnpm --dir apps/mcp smoke` runs this. Every wait has a deadline, and the
// server process is always stopped, so a hang fails the run instead of blocking it.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer as createNetServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { StdioClientTransport, getDefaultEnvironment } from "@modelcontextprotocol/client/stdio";
import { SCOPE_LEAD } from "../src/guide/scope.js";

import { orcaExport, orcaState } from "./smoke-orca-export.js";

const MAIN = fileURLToPath(new URL("../dist/main.js", import.meta.url));
const DEADLINE_MS = 15_000;
const TOKEN = "smoke-token-not-a-secret";
const MODEL_TOOLS = [
  "aporia_begin",
  "aporia_asset",
  "aporia_guide",
  "aporia_show",
  "aporia_preview",
  "aporia_update",
  "aporia_record",
  "aporia_project",
  "aporia_recall",
];
const APP_ONLY_TOOLS = ["figure_state", "view_log"];
/** Tools of the old view (decision 002: the view only draws and never speaks in the chat): the view no longer predicts nor shows the project. */
const REMOVED_TOOLS = ["figure_commit", "project_get"];

type ToolReply = Awaited<ReturnType<Client["callTool"]>>;
type ToolMeta = { ui?: { visibility?: string[] } } | undefined;

function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`smoke check failed: ${message}`);
}

/** Fails with the label when the work does not settle before the deadline. */
async function within<T>(label: string, work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timed out after ${String(DEADLINE_MS)} ms: ${label}`));
    }, DEADLINE_MS);
  });
  try {
    return await Promise.race([work, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

const textOf = (reply: ToolReply): string =>
  reply.content.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n");

function recordOf(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null)
    throw new Error(`smoke check failed: ${label} is not an object`);
  return value as Record<string, unknown>;
}

const visibilityOf = (tool: { _meta?: unknown }): string[] | undefined =>
  (tool._meta as ToolMeta)?.ui?.visibility;

async function call(
  client: Client,
  label: string,
  name: string,
  args: Record<string, unknown>,
): Promise<ToolReply> {
  return within(`${label} ${name}`, client.callTool({ name, arguments: args }));
}

/** A call that must succeed; returns its structured content. */
async function succeed(
  client: Client,
  label: string,
  name: string,
  args: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const reply = await call(client, label, name, args);
  check(reply.isError !== true, `${label} ${name} failed: ${textOf(reply)}`);
  return recordOf(reply.structuredContent, `${label} ${name} structured content`);
}

async function checkDiscovery(client: Client, label: string): Promise<void> {
  const instructions = client.getInstructions() ?? "";
  check(
    instructions.slice(0, 512).startsWith(SCOPE_LEAD) && instructions.length <= 1000,
    `${label}: expected the full scope within 512 characters and at most 1000 characters overall`,
  );
  const { tools } = await within(`${label} tools/list`, client.listTools());
  const modelVisible = tools.filter(
    (tool) => visibilityOf(tool) === undefined || visibilityOf(tool)?.includes("model") === true,
  );
  check(
    JSON.stringify(modelVisible.map((tool) => tool.name).sort()) ===
      JSON.stringify([...MODEL_TOOLS].sort()),
    `${label}: the model sees ${modelVisible.map((tool) => tool.name).join(", ")}`,
  );
  const removed = tools.filter((tool) => REMOVED_TOOLS.includes(tool.name));
  check(
    removed.length === 0,
    `${label}: removed tools are listed: ${removed.map((t) => t.name).join(", ")}`,
  );
  const { resources } = await within(`${label} resources/list`, client.listResources());
  check(
    !resources.some((resource) => resource.uri === "ui://aporia/project"),
    `${label}: the project view is still offered`,
  );
  const update = tools.find((tool) => tool.name === "aporia_update");
  check(
    update !== undefined && (update._meta as ToolMeta)?.ui === undefined,
    `${label}: aporia_update must open no view`,
  );
  for (const name of APP_ONLY_TOOLS) {
    const tool = tools.find((candidate) => candidate.name === name);
    check(
      tool !== undefined && JSON.stringify(visibilityOf(tool)) === '["app"]',
      `${label}: ${name} is not app-only`,
    );
  }
}

/** A call that must be refused, with a reply that names `needle`. */
async function refuse(
  client: Client,
  step: { readonly label: string; readonly what: string; readonly needle: string },
  name: string,
  args: Record<string, unknown>,
): Promise<void> {
  const reply = await call(client, step.label, name, args);
  check(
    reply.isError === true && textOf(reply).includes(step.needle),
    `${step.label}: ${step.what} was not refused (${textOf(reply)})`,
  );
}

/** The chat-only prediction: shown without its answer; no reveal, no prediction without a quote, no revealing set. */
async function runGuards(client: Client, label: string, project: string): Promise<void> {
  const shown = await succeed(client, label, "aporia_show", { project, scene: "riemann-left" });
  check(
    shown.state === "question" && shown.readouts === undefined,
    `${label}: the figure leaked before the prediction`,
  );
  const reveal = { project, figure: 1, reveal: true };
  await refuse(
    client,
    { label, what: "reveal before the prediction", needle: "prediction" },
    "aporia_update",
    reveal,
  );
  const noQuote = { kind: "prediction", text: "It doubles", provenance: "person", figure: 1 };
  await refuse(
    client,
    { label, what: "a prediction without quote", needle: "needs quote" },
    "aporia_record",
    { project, entries: [noQuote] },
  );
  await refuse(
    client,
    { label, what: "a set that reveals the answer", needle: "give the answer away" },
    "aporia_update",
    { project, figure: 1, set: { n: 8 } },
  );
}

/** Automatic mode: begin without mode infers diagnose from an error message; a kind mode record switches to learn. */
async function runModes(client: Client, label: string): Promise<void> {
  const begun = await call(client, label, "aporia_begin", {
    goal: "TypeError: Cannot read properties of undefined (reading 'map')",
  });
  const started = recordOf(begun.structuredContent, `${label} begin without mode`);
  check(
    started.mode === "diagnose" && textOf(begun).includes("Mode inferred: diagnose"),
    `${label}: begin without mode did not infer diagnose (${textOf(begun).slice(0, 200)})`,
  );
  const project = String(started.project);
  const switched = await call(client, label, "aporia_record", {
    project,
    entries: [
      {
        kind: "mode",
        mode: "learn",
        text: "the person does not know what undefined means here",
        quote: "what does undefined mean?",
        provenance: "person",
      },
    ],
  });
  check(
    switched.isError !== true &&
      textOf(switched).includes("Mode is now learn (was diagnose)") &&
      !textOf(switched).includes("## Steps"),
    `${label}: the mode switch did not return the short delta (${textOf(switched)})`,
  );
  const read = await call(client, label, "aporia_project", { project });
  check(
    textOf(read).includes("switched to learning"),
    `${label}: aporia_project lacks the mode timeline`,
  );
}

/** The flow a person follows: predict in chat, record with a quote, reveal, narrate a step, then read the project back. */
async function runFlow(client: Client, label: string): Promise<void> {
  const begun = await succeed(client, label, "aporia_begin", { goal: "Smoke test: Riemann sums" });
  const project = String(begun.project);
  await runGuards(client, label, project);
  await runModes(client, label);

  await succeed(client, label, "aporia_record", {
    project,
    entries: [
      {
        kind: "prediction",
        text: "The sum doubles",
        quote: "It doubles",
        provenance: "person",
        figure: 1,
      },
    ],
  });
  await runLive(client, label, project);

  await succeed(client, label, "aporia_record", {
    project,
    entries: [
      {
        kind: "claim",
        text: "Finer rectangles give a closer sum",
        quote: "smaller pieces",
        provenance: "person",
      },
    ],
  });
  const read = await call(client, label, "aporia_project", { project, view: "claims" });
  check(
    read.isError !== true && textOf(read).includes("rectangles"),
    `${label}: aporia_project does not show the recorded claim`,
  );
  const found = await call(client, label, "aporia_recall", { query: "rectangles" });
  check(
    found.isError !== true && textOf(found).includes("rectangles"),
    `${label}: aporia_recall did not find the claim`,
  );
}

/** The figure_state the view reads, as a record. */
const viewState = (client: Client, label: string, args: Record<string, unknown>) =>
  succeed(client, label, "figure_state", args);

/** One live figure (decision 003: one live figure, updated in place and kept live by polling): reveal, step, highlight and patch the card on screen; the view's state follows. */
async function runLive(client: Client, label: string, project: string): Promise<void> {
  const ref = { project, figure: 1, version: 1 };
  const revealed = await succeed(client, label, "aporia_update", {
    project,
    figure: 1,
    reveal: true,
  });
  check(revealed.state === "exploring", `${label}: aporia_update did not reveal`);
  const after = await viewState(client, label, ref);
  check(after.rev === 1 && after.revealed === true, `${label}: figure_state missed the reveal`);
  const step = await call(client, label, "aporia_update", {
    project,
    figure: 1,
    set: { n: 8 },
    focus: ["sum"],
  });
  check(
    step.isError !== true && textOf(step).includes("Shown with set n = 8"),
    `${label}: a narrated step was not shown after the reveal`,
  );
  const stepped = await viewState(client, label, ref);
  check(
    stepped.rev === 2 &&
      JSON.stringify(stepped.set) === '{"n":8}' &&
      JSON.stringify(stepped.focus) === '["sum"]',
    `${label}: figure_state does not reflect set and focus (${JSON.stringify(stepped)})`,
  );
  await succeed(client, label, "aporia_update", { project, figure: 1, patch: { question: null } });
  const followed = await viewState(client, label, { ...ref, follow: true });
  check(
    followed.version === 2 && followed.rev === 3,
    `${label}: the open view cannot follow the patch`,
  );
  const latest = await viewState(client, label, { latest: true });
  check(
    latest.figure === 1 && latest.version === 2,
    `${label}: figure_state latest misses the figure`,
  );
  const logged = await call(client, label, "view_log", {
    event: "smoke",
    detail: "view diagnostics reach the log",
  });
  check(logged.isError !== true, `${label}: view_log failed`);
}

async function checkOrcaPlayback(client: Client, home: string, project: string): Promise<void> {
  const interaction = [{ id: "time-play", kind: "play", label: "Time", sets: "time" }];
  await succeed(client, "Orca", "aporia_show", {
    project,
    spec: {
      model: { kind: "custom", params: { time: { init: 0, range: [0, 2], step: 0.05 } } },
      primitives: [
        { id: "axis", type: "axes", x: { range: [0, 2] }, y: { range: [0, 2] } },
        { id: "bob", type: "point", on: "axis", at: { x: "$time", y: 1 } },
      ],
      interaction,
    },
  });
  const animation = await orcaState(MAIN, home, project, 2);
  const spec = recordOf(animation.state.spec, "Orca animation spec");
  const controls: unknown[] = Array.isArray(spec.interaction) ? spec.interaction : [];
  const playback = recordOf(controls[0], "Orca playback control");
  check(
    controls.length === 1 && playback.kind === "play" && playback.sets === "time",
    "Orca rewrote the author's playback interaction",
  );

  await succeed(client, "Orca", "aporia_show", { project, scene: "pendulum-sandbox" });
  const sandbox = orcaExport(MAIN, home, project, 3);
  check(
    sandbox.status === 1 &&
      sandbox.stdout === "" &&
      sandbox.stderr.includes("external engines (sandbox)"),
    "Orca silently replaced an unsupported sandbox animation",
  );
}

async function runOrca(): Promise<void> {
  const home = await mkdtemp(join(tmpdir(), "aporia-smoke-orca-"));
  const env = { ...getDefaultEnvironment(), APORIA_HOME: home };
  const transport = new StdioClientTransport({ command: process.execPath, args: [MAIN], env });
  const client = new Client({ name: "aporia-smoke-orca", version: "0.0.0" });
  try {
    await within("Orca stdio connect", client.connect(transport));
    const begun = await succeed(client, "Orca", "aporia_begin", {
      goal: "Orca smoke: Riemann sums",
    });
    const project = String(begun.project);
    await runGuards(client, "Orca", project);
    const initial = await orcaState(MAIN, home, project);
    check(initial.state.state === "question", "Orca did not preserve the open prediction");
    await succeed(client, "Orca", "aporia_record", {
      project,
      entries: [
        {
          kind: "prediction",
          text: "It doubles",
          quote: "It doubles",
          provenance: "person",
          figure: 1,
        },
      ],
    });
    await succeed(client, "Orca", "aporia_update", { project, figure: 1, reveal: true });
    const revealed = await orcaState(MAIN, home, project);
    check(
      initial.file !== revealed.file && revealed.state.state === "exploring",
      "Orca still shows the earlier state after reveal",
    );
    await succeed(client, "Orca", "aporia_update", { project, figure: 1, set: { n: 8 } });
    const stepped = await orcaState(MAIN, home, project);
    check(
      stepped.file !== revealed.file && JSON.stringify(stepped.state.set) === '{"n":8}',
      "Orca did not use the saved parameter value",
    );
    await checkOrcaPlayback(client, home, project);
    console.log("smoke: Orca reveal, saved state, and playback export passed");
  } finally {
    await within("Orca stdio close", client.close()).catch(() => undefined);
    await rm(home, { recursive: true, force: true });
  }
}

async function runStdio(): Promise<void> {
  const home = await mkdtemp(join(tmpdir(), "aporia-smoke-stdio-"));
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [MAIN],
    env: { ...getDefaultEnvironment(), APORIA_HOME: home },
  });
  const client = new Client({ name: "aporia-smoke", version: "0.0.0" });
  try {
    await within("stdio connect", client.connect(transport));
    await checkDiscovery(client, "stdio");
    await runFlow(client, "stdio");
    console.log("smoke: stdio passed");
    const log = await readFile(join(home, "logs", "server.log"), "utf8").catch(() => "");
    console.log(`smoke: server.log (${String(log.split("\n").length - 1)} lines)\n${log}`);
  } finally {
    await within("stdio close", client.close()).catch(() => undefined);
    await rm(home, { recursive: true, force: true });
  }
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createNetServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => {
        resolve(port);
      });
    });
  });
}

/** Starts the built server over HTTP and resolves once it reports that it listens. */
async function startHttp(port: number, home: string): Promise<ChildProcess> {
  const child = spawn(process.execPath, [MAIN], {
    env: { ...getDefaultEnvironment(), PORT: String(port), APORIA_TOKEN: TOKEN, APORIA_HOME: home },
    stdio: ["ignore", "ignore", "pipe"],
  });
  const listening = new Promise<void>((resolve, reject) => {
    let log = "";
    child.stderr.on("data", (chunk: Buffer) => {
      log += chunk.toString();
      if (log.includes("listening")) resolve();
    });
    child.once("exit", (code) => {
      reject(new Error(`the HTTP server exited with ${String(code)}: ${log}`));
    });
  });
  await within("HTTP server start", listening);
  return child;
}

async function checkBearer(base: string): Promise<void> {
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" });
  const headers = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
  };
  const missing = await within(
    "HTTP without token",
    fetch(`${base}/mcp`, { method: "POST", headers, body }),
  );
  check(missing.status === 401, `HTTP without a token answered ${String(missing.status)}, not 401`);
  check(
    missing.headers.get("www-authenticate") === "Bearer",
    "HTTP 401 lacks WWW-Authenticate: Bearer",
  );
  await missing.text();
  const wrong = await within(
    "HTTP with a wrong token",
    fetch(`${base}/mcp`, {
      method: "POST",
      headers: { ...headers, authorization: "Bearer not-the-token" },
      body,
    }),
  );
  check(wrong.status === 401, `HTTP with a wrong token answered ${String(wrong.status)}, not 401`);
  await wrong.text();
}

async function runHttp(): Promise<void> {
  const home = await mkdtemp(join(tmpdir(), "aporia-smoke-http-"));
  const port = await freePort();
  const child = await startHttp(port, home);
  const base = `http://127.0.0.1:${String(port)}`;
  const client = new Client({ name: "aporia-smoke", version: "0.0.0" });
  try {
    await checkBearer(base);
    const transport = new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
      requestInit: { headers: { authorization: `Bearer ${TOKEN}` } },
    });
    await within("HTTP connect", client.connect(transport));
    await checkDiscovery(client, "http");
    await runFlow(client, "http");
    console.log("smoke: HTTP passed");
  } finally {
    await within("HTTP close", client.close()).catch(() => undefined);
    child.kill("SIGTERM");
    await rm(home, { recursive: true, force: true });
  }
}

async function main(): Promise<void> {
  check(existsSync(MAIN), `${MAIN} is missing; run pnpm --dir apps/mcp build:server first`);
  if (process.argv.includes("--orca")) return runOrca();
  await runStdio();
  await runHttp();
  console.log("smoke: all transports passed");
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(`smoke failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  },
);
