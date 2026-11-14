// The static answers the plugin ships come from a running server: a fake stdio server here, so the test is fast.
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  acceptedVersions,
  answerFile,
  collectAnswers,
  staleAnswers,
  writeStaticAnswers,
} from "./static-answers.js";

/**
 * Answers initialize (the asked version when it is in FAKE_ACCEPTS, else the first), tools/list and ping; every other
 * request is an error, as for a capability it lacks.
 */
const FAKE_SERVER = `
const accepts = (process.env.FAKE_ACCEPTS ?? "2025-11-25 2025-06-18").split(" ");
const results = (params) => ({
  initialize: { protocolVersion: accepts.includes(params?.protocolVersion) ? params.protocolVersion : accepts[0], capabilities: { tools: {} }, serverInfo: { name: "fake", version: process.env.FAKE_VERSION ?? "1" } },
  "tools/list": { tools: [{ name: "fake_tool", inputSchema: { type: "object" } }] },
  ping: {},
});
require("node:readline").createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, method, params } = JSON.parse(line);
  if (id === undefined) return;
  const known = results(params);
  const answer = method in known ? { result: known[method] } : { error: { code: -32601, message: "no" } };
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, ...answer }) + "\\n");
});
`;

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "aporia-static-test-"));
  writeFileSync(join(dir, "main.js"), FAKE_SERVER);
  writeFileSync(join(dir, "package.json"), '{"type":"commonjs"}');
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("static answers", () => {
  it("names each answer file after its method", () => {
    expect(answerFile("resources/templates/list")).toBe("resources.templates.list.json");
  });

  it("keeps the server's initialize result without the negotiated version, after the versions it accepts", async () => {
    const answers = await collectAnswers(process.execPath, [join(dir, "main.js")]);
    expect(answers.get("initialize.txt")).toBe(
      `2025-11-25 2025-06-18\n"capabilities":{"tools":{}},"serverInfo":{"name":"fake","version":"1"}\n`,
    );
  });

  it("asks the server which versions it accepts, offered one first, instead of trusting the SDK list", async () => {
    const main = [join(dir, "main.js")];
    process.env["FAKE_ACCEPTS"] = "2025-06-18 2024-11-05";
    try {
      expect(await acceptedVersions(process.execPath, main)).toEqual(["2025-06-18", "2024-11-05"]);
    } finally {
      delete process.env["FAKE_ACCEPTS"];
    }
  });

  it("writes only the requests the server answers, so the launcher hands the others over", async () => {
    expect(await writeStaticAnswers(dir)).toBe(3);
    expect(readdirSync(join(dir, "static")).sort()).toEqual([
      "initialize.txt",
      "ping.json",
      "tools.list.json",
    ]);
    expect(JSON.parse(readFileSync(join(dir, "static", "tools.list.json"), "utf8"))).toEqual({
      tools: [{ name: "fake_tool", inputSchema: { type: "object" } }],
    });
  });

  it("finds shipped protocol versions that the executable does not accept", async () => {
    await writeStaticAnswers(dir);
    process.env["FAKE_ACCEPTS"] = "2025-11-25";
    try {
      expect(await staleAnswers(dir, process.execPath, [join(dir, "main.js")])).toEqual([
        "initialize.txt",
      ]);
    } finally {
      delete process.env["FAKE_ACCEPTS"];
    }
  });

  it("finds shipped answers that another build of the server no longer gives", async () => {
    await writeStaticAnswers(dir);
    const main = [join(dir, "main.js")];
    expect(await staleAnswers(dir, process.execPath, main)).toEqual([]);
    process.env["FAKE_VERSION"] = "2";
    try {
      expect(await staleAnswers(dir, process.execPath, main)).toEqual(["initialize.txt"]);
    } finally {
      delete process.env["FAKE_VERSION"];
    }
  });
});
