// The text-only guarantee: a person whose host shows no widget still gets the whole loop as text. Every reply is text alone;
// the question arrives without its answer, and the reveal names the prediction and the truth it was checked against.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFsStore } from "./adapters/fs-store.js";
import { ensureRenderers } from "./scenes/renderers.js";
import { createAporiaServer } from "./server.js";

let home: string;
let client: Client;

beforeAll(async () => {
  await ensureRenderers();
});

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "aporia-text-only-"));
  const server = createAporiaServer({
    store: createFsStore(home),
    clock: { now: () => new Date("2026-10-21T12:00:00.000Z") },
    home,
  });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  client = new Client({ name: "text-only", version: "0.0.0" });
  await client.connect(clientSide);
});

afterEach(async () => {
  await client.close();
  await rm(home, { recursive: true, force: true });
});

/** Calls a tool and returns its text. Every content part must be text: nothing a text-only host would drop. */
async function textOf(
  name: string,
  args: Record<string, unknown>,
): Promise<{ text: string; structured: Record<string, unknown> }> {
  const result = await client.callTool({ name, arguments: args });
  expect(result.isError, `${name} failed`).not.toBe(true);
  for (const part of result.content)
    expect(part.type, `${name} replied with a non-text part`).toBe("text");
  const text = result.content.map((part) => (part.type === "text" ? part.text : "")).join("\n");
  return { text, structured: (result.structuredContent ?? {}) as Record<string, unknown> };
}

describe("text-only loop", () => {
  it("asks, takes a prediction, then reveals the truth, all as text", async () => {
    const begun = await textOf("aporia_begin", { goal: "Understand Riemann sums" });
    const project = String(begun.structured["project"]);

    const asked = await textOf("aporia_show", { project, scene: "riemann-left" });
    expect(asked.text).toContain("Open question:");
    expect(asked.text).toContain("Expected answer:");
    expect(asked.text).not.toMatch(/Truth:|Readings:|State: revealed/);
    // This client declared no MCP Apps support, so nothing in the reply may promise it a card.
    expect(asked.text).not.toMatch(/card/i);

    const recorded = await textOf("aporia_record", {
      project,
      entries: [
        {
          kind: "prediction",
          text: "The left sum underestimates the area under a rising curve.",
          quote: "I think the left sum is too small.",
          provenance: "person",
          figure: 1,
        },
      ],
    });
    expect(recorded.text).toContain("Fig. 1 is predicted.");
    expect(recorded.text).toContain("reveal Fig. 1 with aporia_update");

    const revealed = await textOf("aporia_update", { project, figure: 1, reveal: true });
    expect(revealed.text).toContain(
      "State: revealed. Prediction: I think the left sum is too small.",
    );
    expect(revealed.text).toMatch(/^Truth: /m);
    expect(revealed.text).not.toMatch(/\d\.\d{5,}/);
  });
});
