// The server's fixed answers, shipped in the plugin as server/static/ so the launcher (launcher/aporia.sh) can answer
// a client before the executable has downloaded: initialize.txt (line 1 the protocol versions the server accepts, the
// one it offers a client asking for an unknown version first; line 2 the rest of the initialize result as JSON members
// without braces) and <method with / as .>.json per list request. Each is taken from the real server just built, never
// written by hand: the versions too, by asking the server for each one the SDK knows.
//   tsx scripts/static-answers.ts check <server dir> <command> [args...]
// proves that a command (the release executable) answers exactly what <server dir>/static holds.
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { LATEST_PROTOCOL_VERSION, SUPPORTED_PROTOCOL_VERSIONS } from "@modelcontextprotocol/server";

/** Requests whose answer depends only on the build; anything else reaches the executable. */
export const STATIC_METHODS = [
  "tools/list",
  "resources/list",
  "resources/templates/list",
  "prompts/list",
  "ping",
] as const;

const DEADLINE_MS = 30_000;
/** A protocol version no server supports: the server answers it with the version it offers instead. */
const UNKNOWN_VERSION = "1970-01-01";

/** The file holding the answer to `method`, relative to server/static. O(1). */
export const answerFile = (method: string): string => `${method.replaceAll("/", ".")}.json`;

interface Reply {
  readonly result?: Record<string, unknown>;
  readonly error?: unknown;
}

/** Sends requests to a stdio MCP server and returns each answer by request. */
function session(command: string, args: readonly string[], home: string) {
  const child = spawn(command, [...args], {
    stdio: ["pipe", "pipe", "ignore"],
    env: { ...process.env, APORIA_HOME: home },
  });
  const waiting = new Map<number, (reply: Reply) => void>();
  createInterface({ input: child.stdout }).on("line", (line) => {
    const message = JSON.parse(line) as Reply & { id?: number };
    if (typeof message.id === "number") waiting.get(message.id)?.(message);
  });
  let next = 0;
  const send = (message: object): void => {
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
  };
  const request = (method: string, params: object = {}): Promise<Reply> =>
    new Promise((resolve, reject) => {
      const id = next++;
      const timer = setTimeout(() => {
        reject(new Error(`no answer to ${method} within ${String(DEADLINE_MS)} ms`));
      }, DEADLINE_MS);
      waiting.set(id, (reply) => {
        clearTimeout(timer);
        resolve(reply);
      });
      send({ id, method, params });
    });
  return { request, send, close: () => child.kill() };
}

type Session = ReturnType<typeof session>;

/** Runs `work` against a fresh server process with its own empty APORIA_HOME, then stops it. */
async function withServer<T>(
  command: string,
  args: readonly string[],
  work: (server: Session) => Promise<T>,
): Promise<T> {
  const home = await mkdtemp(join(tmpdir(), "aporia-static-"));
  const server = session(command, args, home);
  try {
    return await work(server);
  } finally {
    server.close();
    await rm(home, { recursive: true, force: true });
  }
}

const initialize = (server: Session, protocolVersion: string): Promise<Reply> =>
  server.request("initialize", {
    protocolVersion,
    capabilities: {},
    clientInfo: { name: "aporia-build", version: "0" },
  });

/** The protocol version a server command answers to a client asking for `asked`. */
const negotiated = (command: string, args: readonly string[], asked: string): Promise<string> =>
  withServer(command, args, async (server) => {
    const version = (await initialize(server, asked)).result?.["protocolVersion"];
    if (typeof version !== "string") throw new Error(`initialize ${asked} has no protocolVersion`);
    return version;
  });

/**
 * The versions a server command accepts, as the launcher negotiates them: the one it offers for an unknown version,
 * then each SDK version it answers as asked. One short session per version, in parallel.
 */
export async function acceptedVersions(
  command: string,
  args: readonly string[],
): Promise<string[]> {
  const [offered = "", ...answers] = await Promise.all(
    [UNKNOWN_VERSION, ...SUPPORTED_PROTOCOL_VERSIONS].map((v) => negotiated(command, args, v)),
  );
  return [
    offered,
    ...SUPPORTED_PROTOCOL_VERSIONS.filter((v, i) => answers[i] === v && v !== offered),
  ];
}

/** The rest of the initialize result (JSON members without braces) and each list answer a server command gives. */
const fixedAnswers = (command: string, args: readonly string[]) =>
  withServer(command, args, async (server) => {
    const init = await initialize(server, LATEST_PROTOCOL_VERSION);
    if (init.result?.["serverInfo"] === undefined) throw new Error("initialize has no serverInfo");
    const rest = Object.fromEntries(
      Object.entries(init.result).filter(([key]) => key !== "protocolVersion"),
    );
    server.send({ method: "notifications/initialized" });
    const lists = new Map<string, string>();
    for (const method of STATIC_METHODS) {
      const reply = await server.request(method);
      if (reply.result !== undefined)
        lists.set(answerFile(method), `${JSON.stringify(reply.result)}\n`);
    }
    return { members: JSON.stringify(rest).slice(1, -1), lists };
  });

/** The answers a server command gives, by file name under server/static. */
export async function collectAnswers(
  command: string,
  args: readonly string[],
): Promise<Map<string, string>> {
  const [versions, { members, lists }] = await Promise.all([
    acceptedVersions(command, args),
    fixedAnswers(command, args),
  ]);
  return new Map([["initialize.txt", `${versions.join(" ")}\n${members}\n`], ...lists]);
}

/** Writes the answers of the bundled server `<server dir>/main.js`, run with Node, into `<server dir>/static`. */
export async function writeStaticAnswers(serverDir: string): Promise<number> {
  const answers = await collectAnswers(process.execPath, [join(serverDir, "main.js")]);
  const dir = join(serverDir, "static");
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  for (const [file, text] of answers) await writeFile(join(dir, file), text);
  return answers.size;
}

/** Shipped answers that `command` answers differently or not at all; empty when they agree. */
export async function staleAnswers(
  serverDir: string,
  command: string,
  args: readonly string[],
): Promise<string[]> {
  const live = await collectAnswers(command, args);
  const stale: string[] = [];
  for (const file of ["initialize.txt", ...STATIC_METHODS.map(answerFile)]) {
    const shipped = await readFile(join(serverDir, "static", file), "utf8").catch(() => undefined);
    if (shipped !== live.get(file)) stale.push(file);
  }
  return stale;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode, serverDir, command, ...args] = process.argv.slice(2);
  if (mode !== "check" || serverDir === undefined || command === undefined) {
    console.error("usage: tsx scripts/static-answers.ts check <server dir> <command> [args...]");
    process.exit(2);
  }
  staleAnswers(serverDir, command, args).then(
    (stale) => {
      if (stale.length === 0) console.log(`static answers match ${command}`);
      else console.error(`static answers differ from ${command}: ${stale.join(", ")}`);
      process.exit(stale.length === 0 ? 0 : 1);
    },
    (error: unknown) => {
      console.error(`static answers: ${error instanceof Error ? error.message : String(error)}`);
      process.exit(1);
    },
  );
}
