// One figure on screen per aporia_show. A host that draws the MCP App card reads the view resource after the show; Claude
// Code and Codex declare no MCP Apps capability, so that read is the only thing the server can observe. The Orca export
// must publish a copy only when it did not happen.
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createFsStore } from "../adapters/fs-store.js";
import { ensureRenderers } from "../scenes/renderers.js";
import { createAporiaServer } from "../server.js";
import { RESOURCE } from "../shared/types.js";
import { orcaVisual } from "./orca-visual.js";

// The page embeds the built widget, which `pnpm test` does not have; `smoke --orca` covers the real export.
vi.mock("./orca-page.js", () => ({
  interactiveOrcaPage: () => Promise.resolve("<!doctype html>"),
}));

const DIRECTIVE = /^::orca-visual\{file="aporia-[a-f0-9-]+\.html"\}$/;

let home: string;
let scratch: string;
let client: Client;
let project: string;

beforeAll(async () => {
  await ensureRenderers();
});

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "aporia-orca-home-"));
  scratch = await mkdtemp(join(tmpdir(), "aporia-orca-scratch-"));
  const server = createAporiaServer({
    home,
    store: createFsStore(home),
    clock: { now: () => new Date("2026-12-24T12:00:00.000Z") },
  });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  client = new Client({ name: "no-apps-capability", version: "0.0.0" });
  await client.connect(clientSide);
  const begun = await client.callTool({
    name: "aporia_begin",
    arguments: { goal: "Understand Riemann sums" },
  });
  project = String((begun.structuredContent as Record<string, unknown>)["project"]);
});

afterEach(async () => {
  await client.close();
  await rm(home, { recursive: true, force: true });
  await rm(scratch, { recursive: true, force: true });
});

const show = (args: Record<string, unknown>) =>
  client.callTool({ name: "aporia_show", arguments: { project, ...args } });
const drawCard = () => client.readResource({ uri: RESOURCE.figure });
const publish = (...flags: string[]) =>
  orcaVisual(createFsStore(home), { home, scratch }, [project, "1", ...flags]);

it("publishes a copy for a host that did not draw the card", async () => {
  await show({ scene: "riemann-left" });
  expect(await publish()).toMatch(DIRECTIVE);
});

it("publishes no copy once the host drew the card", async () => {
  await show({ scene: "riemann-left" });
  await drawCard();
  const answer = await publish();
  expect(answer).toContain("No copy published");
  expect(answer).not.toContain("::orca-visual{");
  expect(await readdir(scratch)).toEqual([]);
});

it("publishes a copy the person asks for", async () => {
  await show({ scene: "riemann-left" });
  await drawCard();
  expect(await publish("--copy")).toMatch(DIRECTIVE);
});

it("forgets an earlier host's card when the figure is shown again", async () => {
  await show({ scene: "riemann-left" });
  await drawCard();
  await show({ figure: 1 });
  expect(await publish()).toMatch(DIRECTIVE);
});
