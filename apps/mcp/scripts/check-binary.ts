// Proves that a packaged server command works on its own: MCP initialize, tools/list with every documented tool, and
// one aporia_preview of a library scene, which needs the resvg WebAssembly. Run on the single-file executables and on
// the plugin launcher before they are published:
//   tsx scripts/check-binary.ts <command> [args...]
// Every wait has a deadline and the child is always closed, so a hang fails the check instead of blocking it.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport, getDefaultEnvironment } from "@modelcontextprotocol/client/stdio";
import { PNG } from "pngjs";
import { RESOURCE } from "../src/shared/types.js";
import { TOOLS } from "./guidance.js";

const DEADLINE_MS = 60_000;
const SCENE = "quantity-curve";
const SIZE = { width: 640, height: 400 } as const;

export interface Proof {
  readonly startMs: number;
  readonly tools: number;
  readonly widgetBytes: number;
  readonly png: { readonly width: number; readonly height: number; readonly bytes: number };
}

type Reply = Awaited<ReturnType<Client["callTool"]>>;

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

/** Documented tools the server does not list; empty when discovery is complete. O(tools). */
export function missingTools(listed: readonly string[]): string[] {
  return TOOLS.map(([name]) => name).filter((name) => !listed.includes(name));
}

/** The decoded size of the reply's PNG, or a reason it has none. O(image size). */
export function pngOf(reply: Reply): Proof["png"] | string {
  if (reply.isError === true) return "the preview failed";
  const image = reply.content.find((part) => part.type === "image");
  if (image?.type !== "image" || image.mimeType !== "image/png") return "the preview has no PNG";
  const bytes = Buffer.from(image.data, "base64");
  const { width, height } = PNG.sync.read(bytes);
  return { width, height, bytes: bytes.length };
}

function require(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

async function prove(client: Client): Promise<Omit<Proof, "startMs">> {
  const { tools } = await within("tools/list", client.listTools());
  const missing = missingTools(tools.map((tool) => tool.name));
  require(missing.length === 0, `tools/list lacks ${missing.join(", ")}`);
  const reply = await within(
    "aporia_preview",
    client.callTool({ name: "aporia_preview", arguments: { scene: SCENE, ...SIZE } }),
  );
  const png = pngOf(reply);
  if (typeof png === "string") throw new Error(png);
  require(png.width === SIZE.width * 2 ||
    png.width === SIZE.width, `unexpected width ${String(png.width)}`);
  return { tools: tools.length, png, widgetBytes: await widgetBytes(client) };
}

/** Size of the figure view; fails when the binary lacks the built widget and serves the placeholder. */
async function widgetBytes(client: Client): Promise<number> {
  const { contents } = await within(
    "resources/read",
    client.readResource({ uri: RESOURCE.figure }),
  );
  const text = contents.map((part) => ("text" in part ? part.text : "")).join("");
  require(!text.includes("Widget not built"), "the figure view is not built into the server");
  return text.length;
}

/** Starts `command`, proves it and stops it. */
export async function checkCommand(command: string, args: readonly string[]): Promise<Proof> {
  const home = await mkdtemp(join(tmpdir(), "aporia-check-binary-"));
  const transport = new StdioClientTransport({
    command,
    args: [...args],
    env: { ...getDefaultEnvironment(), ...process.env, APORIA_HOME: home },
  });
  const client = new Client({ name: "aporia-check-binary", version: "0.0.0" });
  const started = performance.now();
  try {
    await within("initialize", client.connect(transport));
    const startMs = Math.round(performance.now() - started);
    return { startMs, ...(await prove(client)) };
  } finally {
    await within("close", client.close()).catch(() => undefined);
    await rm(home, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, ...args] = process.argv.slice(2);
  if (command === undefined) {
    console.error("usage: tsx scripts/check-binary.ts <command> [args...]");
    process.exit(2);
  }
  checkCommand(command, args).then(
    (proof) => {
      console.log(`check-binary ok: ${command} ${JSON.stringify(proof)}`);
      process.exit(0);
    },
    (error: unknown) => {
      console.error(
        `check-binary failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      process.exit(1);
    },
  );
}
