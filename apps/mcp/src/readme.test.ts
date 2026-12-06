// The README's tool table is the public list of tools: it must name exactly the tools the server offers the model.
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import { createFsStore } from "./adapters/fs-store.js";
import { createAporiaServer } from "./server.js";

const README = new URL("../README.md", import.meta.url);

type Visibility = { ui?: { visibility?: string[] } } | undefined;

/** The tool names in the first column of the README's "## Tools" table. */
function tabulatedTools(readme: string): string[] {
  const section = readme.split(/^## Tools$/m)[1]?.split(/^## /m)[0] ?? "";
  return [...section.matchAll(/^\|\s*`([a-z_]+)`\s*\|/gm)].map((m) => m[1] ?? "");
}

describe("README tool table", () => {
  it("lists exactly the model-visible tools the server registers", async () => {
    const home = await mkdtemp(join(tmpdir(), "aporia-readme-"));
    const server = createAporiaServer({
      store: createFsStore(home),
      clock: { now: () => new Date("2026-10-21T12:00:00.000Z") },
      home,
    });
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await server.connect(serverSide);
    const client = new Client({ name: "readme", version: "0.0.0" });
    await client.connect(clientSide);
    try {
      const { tools } = await client.listTools();
      const visible = tools
        .filter((t) => (t._meta as Visibility)?.ui?.visibility?.includes("model") !== false)
        .map((t) => t.name)
        .sort();
      const readme = await readFile(README, "utf8");
      expect(tabulatedTools(readme).sort()).toEqual(visible);
    } finally {
      await client.close();
      await rm(home, { recursive: true, force: true });
    }
  });
});
