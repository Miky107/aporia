import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { expect, it } from "vitest";
import { createFsStore } from "../adapters/fs-store.js";
import { createAporiaServer } from "../server.js";
import { defaultPlaybooks, SHARED } from "./playbooks.js";
import { GUIDE_TOPICS } from "./index.js";

it("serves the same shared authoring procedures to a client with no filesystem skill access", async () => {
  const home = await mkdtemp(join(tmpdir(), "aporia-shared-guide-"));
  const server = createAporiaServer({
    home,
    store: createFsStore(home),
    clock: { now: () => new Date() },
  });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "guide-access-test", version: "1" });
  try {
    await server.connect(serverSide);
    await client.connect(clientSide);
    const playbooks = defaultPlaybooks();
    expect(new Set(GUIDE_TOPICS).size).toBe(GUIDE_TOPICS.length);
    for (const topic of SHARED) {
      const reply = await client.callTool({ name: "aporia_guide", arguments: { topic } });
      expect(reply.isError).not.toBe(true);
      const blocks = reply.content as { type: string; text?: string }[];
      expect(
        blocks
          .filter((block) => block.type === "text")
          .map((block) => block.text ?? "")
          .join("\n"),
      ).toBe(playbooks.shared(topic));
    }
  } finally {
    await client.close();
    await server.close();
    await rm(home, { recursive: true, force: true });
  }
});
