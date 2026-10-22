// Smoke test of the built server (dist/main.js): the same flow over stdio, then over HTTP with a Bearer token. Run
// `pnpm --dir apps/mcp build:server` first; `pnpm --dir apps/mcp smoke` runs this. Every wait has a deadline, and the
// server process is always stopped, so a hang fails the run instead of blocking it.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer as createNetServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { StdioClientTransport, getDefaultEnvironment } from "@modelcontextprotocol/client/stdio";

const MAIN = fileURLToPath(new URL("../dist/main.js", import.meta.url));
const DEADLINE_MS = 15_000;
const TOKEN = "smoke-token-not-a-secret";
const MODEL_TOOLS = [
  "aporia_begin",
  "aporia_guide",
  "aporia_show",
  "aporia_record",
  "aporia_project",
  "aporia_recall",
];
const APP_ONLY_TOOLS = ["figure_commit", "figure_state", "project_get"];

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
    instructions.length > 0 && instructions.length <= 512,
    `${label}: instructions are ${String(instructions.length)} characters`,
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
  for (const name of APP_ONLY_TOOLS) {
    const tool = tools.find((candidate) => candidate.name === name);
    check(
      tool !== undefined && JSON.stringify(visibilityOf(tool)) === '["app"]',
      `${label}: ${name} is not app-only`,
    );
  }
}

/** The flow a person follows: predict first, record, then read the project back. */
async function runFlow(client: Client, label: string): Promise<void> {
  const begun = await succeed(client, label, "aporia_begin", { goal: "Smoke test: Riemann sums" });
  const project = String(begun.project);
  const shown = await succeed(client, label, "aporia_show", { project, scene: "riemann-left" });
  check(
    shown.state === "question" && shown.readouts === undefined,
    `${label}: the figure leaked before the prediction`,
  );

  const early = await call(client, label, "aporia_show", { project, figure: 1, reveal: true });
  check(
    early.isError === true && textOf(early).includes("prediction"),
    `${label}: reveal was not refused before the prediction`,
  );

  const committed = await succeed(client, label, "figure_commit", {
    project,
    figure: 1,
    version: 1,
    prediction: { kind: "direction", value: "up", label: "It doubles" },
  });
  check(
    committed.revealed === true && committed.truth !== undefined,
    `${label}: figure_commit did not reveal`,
  );

  const revealed = await succeed(client, label, "aporia_show", {
    project,
    figure: 1,
    reveal: true,
  });
  check(revealed.state === "exploring", `${label}: the reveal did not reach the exploring state`);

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
