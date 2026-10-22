// The prompts as a host sees them: listed over MCP, and each one returns a single user message that names its mode or flow.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createFsStore } from "./adapters/fs-store.js";
import { MODE_NAMES } from "./domain/types.js";
import { FLOWS } from "./guide/playbooks.js";
import { PROMPTS } from "./prompts.js";
import { createAporiaServer } from "./server.js";

let home: string;
let client: Client;

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "aporia-prompts-"));
  const server = createAporiaServer({
    store: createFsStore(home),
    clock: { now: () => new Date() },
    home,
  });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  client = new Client({ name: "prompts", version: "0.0.0" });
  await client.connect(clientSide);
});

afterEach(async () => {
  await client.close();
  await rm(home, { recursive: true, force: true });
});

/** The text of the single user message a prompt returns. */
async function textOfPrompt(name: string, goal?: string): Promise<string> {
  const result = await client.getPrompt({ name, arguments: goal === undefined ? {} : { goal } });
  expect(result.messages).toHaveLength(1);
  const [message] = result.messages;
  expect(message?.role).toBe("user");
  expect(message?.content.type).toBe("text");
  return message?.content.type === "text" ? message.content.text : "";
}

describe("MCP prompts", () => {
  it("offers one prompt per mode and one per flow, each with a description", async () => {
    const { prompts } = await client.listPrompts();
    const names = prompts.map((p) => p.name).sort();
    expect(names).toEqual([...MODE_NAMES, ...FLOWS].sort());
    expect(PROMPTS).toHaveLength(MODE_NAMES.length + FLOWS.length);
    for (const prompt of prompts) expect(prompt.description?.length ?? 0).toBeGreaterThan(0);
  });

  it("starts a mode with the goal, its name and aporia_begin", async () => {
    const text = await textOfPrompt("diagnose", "The kettle trips the fuse");
    expect(text).toContain('"The kettle trips the fuse"');
    expect(text).toContain('mode "diagnose"');
    expect(text).toContain("aporia_begin");
  });

  it("starts a flow with aporia_guide on its own topic when no goal is given", async () => {
    const text = await textOfPrompt("stuck");
    expect(text).toContain("the goal the person states");
    expect(text).toContain("aporia_begin");
    expect(text).toContain('aporia_guide with topic "stuck"');
  });
});
