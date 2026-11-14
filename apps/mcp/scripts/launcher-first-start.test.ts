// The launcher's first start without Node: it answers initialize and the list requests from the shipped
// server/static answers while the executable downloads, then hands the client's stream to the executable.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  cached,
  launch,
  launchEnv,
  makeSandbox,
  stderrLines,
  withoutNode,
  type Sandbox,
} from "./launcher-sandbox.js";

/** A fake executable that echoes every line it receives, so a test sees what was handed over and in which order. */
const ECHO = "#!/bin/sh\nwhile IFS= read -r line; do printf '%s\\n' \"$line\"; done\n";
const VERSIONS = "2025-11-25 2025-06-18 2025-03-26";
const MEMBERS = '"capabilities":{"tools":{}},"serverInfo":{"name":"aporia","version":"1.2.3"}';
const TOOLS = '{"tools":[{"name":"aporia_begin","inputSchema":{"type":"object"}}]}';

const line = (message: object): string => JSON.stringify({ jsonrpc: "2.0", ...message });
const initialize = (id: number | string, protocolVersion = "2025-06-18"): string =>
  line({
    method: "initialize",
    params: { protocolVersion, capabilities: {}, clientInfo: { name: "host", version: "1" } },
    id,
  });
const INITIALIZED = line({ method: "notifications/initialized" });
const LIST = line({ method: "tools/list", params: {}, id: 1 });
const CALL = line({ method: "tools/call", params: { name: "aporia_begin", arguments: {} }, id: 2 });
const session = (...lines: string[]): string => lines.map((text) => `${text}\n`).join("");
const initAnswer = (id: number | string, version: string): string =>
  `{"jsonrpc":"2.0","id":${JSON.stringify(id)},"result":{"protocolVersion":"${version}",${MEMBERS}}}`;
const LIST_ANSWER = `{"jsonrpc":"2.0","id":1,"result":${TOOLS}}`;

let box: Sandbox;
beforeEach(() => {
  box = makeSandbox(ECHO);
  withoutNode(box);
  mkdirSync(join(box.server, "static"));
  writeFileSync(join(box.server, "static", "initialize.txt"), `${VERSIONS}\n${MEMBERS}\n`);
  writeFileSync(join(box.server, "static", "tools.list.json"), `${TOOLS}\n`);
});
afterEach(() => {
  rmSync(box.dir, { recursive: true, force: true });
});

const lines = (stdout: string): string[] => stdout.split("\n").filter(Boolean);

describe("launcher first start without Node", () => {
  it("answers initialize and tools/list itself, then hands the stream to the executable", () => {
    const run = launch(
      box,
      { FAKE_CURL: box.goodArchive },
      session(initialize(0), INITIALIZED, LIST, CALL),
    );
    expect(run.status).toBe(0);
    // The executable gets initialize again (its answer is dropped), the notification and the call, in order.
    expect(lines(run.stdout)).toEqual([
      initAnswer(0, "2025-06-18"),
      LIST_ANSWER,
      INITIALIZED,
      CALL,
    ]);
    expect(existsSync(cached(box))).toBe(true);
  });

  it("offers its newest protocol version to a client asking for one it does not support", () => {
    const run = launch(box, { FAKE_CURL: box.goodArchive }, session(initialize("a", "1999-01-01")));
    expect(lines(run.stdout)).toEqual([initAnswer("a", "2025-11-25")]);
  });

  it("hands over a request it has no answer for, even when a nested member names a list method", () => {
    const nested = line({ params: { method: "tools/list", id: 1 }, method: "tools/call", id: 3 });
    const prompts = line({ method: "prompts/list", id: 4 });
    const run = launch(
      box,
      { FAKE_CURL: box.goodArchive },
      session(initialize(0), nested, prompts),
    );
    expect(lines(run.stdout)).toEqual([initAnswer(0, "2025-06-18"), nested, prompts]);
  });

  it("ends without starting the executable when the client leaves, and still caches it", () => {
    const run = launch(
      box,
      { FAKE_CURL: box.goodArchive },
      session(initialize(0), INITIALIZED, LIST),
    );
    expect(run).toMatchObject({ status: 0, stderr: "" });
    expect(lines(run.stdout)).toEqual([initAnswer(0, "2025-06-18"), LIST_ANSWER]);
    expect(existsSync(cached(box))).toBe(true);
  });
});

describe("launcher first start without Node, when the download fails or stalls", () => {
  it("answers the first request that needs the server with an error and one stderr line when offline", () => {
    const run = launch(box, {}, session(initialize(0), LIST, CALL));
    expect(run.status).toBe(1);
    const [init, list, failed] = lines(run.stdout);
    expect([init, list]).toEqual([initAnswer(0, "2025-06-18"), LIST_ANSWER]);
    const error = JSON.parse(failed ?? "") as { id: number; error: { message: string } };
    expect(error.id).toBe(2);
    expect(error.error.message).toMatch(/^aporia: cannot download .*Node 22\+ is not installed/);
    expect(stderrLines(run)).toHaveLength(1);
  });

  it("answers initialize and tools/list at once while the download is still running", async () => {
    const child = spawn("/bin/sh", [join(box.server, "launch.sh")], {
      detached: true,
      stdio: ["pipe", "pipe", "ignore"],
      env: launchEnv(box, { FAKE_CURL: box.goodArchive, FAKE_CURL_HANG: "1" }),
    });
    const started = performance.now();
    let out = "";
    const answered = new Promise<number>((resolve) => {
      child.stdout.on("data", (chunk: Buffer) => {
        out += chunk.toString();
        if (lines(out).length === 2) resolve(performance.now() - started);
      });
    });
    child.stdin.write(session(initialize(0), INITIALIZED, LIST));
    const ms = await answered;
    process.kill(-(child.pid ?? 0), "SIGTERM");
    expect(lines(out)).toEqual([initAnswer(0, "2025-06-18"), LIST_ANSWER]);
    // The download hangs for 30 s; only an answer that does not wait for it arrives within this bound.
    expect(ms).toBeLessThan(10_000);
  });
});
