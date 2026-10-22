// Reproducible agent-authored figures through the actual MCP protocol. No simulated validator or fabricated success.
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createAporiaServer } from "../src/server.js";
import { createFsStore } from "../src/adapters/fs-store.js";
import type { IdeaCase } from "../evals/ideas/common.js";
import { DIAGRAMS } from "../evals/ideas/diagrams.js";
import { EVIDENCE } from "../evals/ideas/evidence.js";
import { COMPLEX } from "../evals/ideas/complex.js";
import { PLOTS } from "../evals/ideas/plots.js";
import { SPATIAL } from "../evals/ideas/spatial.js";
import { LINKED } from "../evals/ideas/linked.js";

const root = resolve(fileURLToPath(new URL("../../..", import.meta.url)));
const out = resolve(process.argv[2] ?? join(root, ".tmp", "ideas-gallery"));
await mkdir(out, { recursive: true });
const sourceFiles = await readdir(join(root, "idea")).catch((error: unknown) => {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  console.log("No local idea/ directory; using the authored evaluation corpus.");
  return [];
});
const inventory = await Promise.all(
  sourceFiles
    .filter((f) => f.endsWith(".md"))
    .map(async (name) => {
      const text = await readFile(join(root, "idea", name), "utf8");
      return {
        name,
        lines: text.split("\n").length,
        headings: text.split("\n").filter((l) => /^#{1,6} /.test(l)),
        text,
      };
    }),
);
await writeFile(join(out, "sources.json"), JSON.stringify(inventory, null, 2));
const home = join(out, "store");
const store = createFsStore(home);
const server = createAporiaServer({ home, store, clock: { now: () => new Date() } });
const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
await server.connect(serverSide);
const client = new Client({ name: "aporia-ideas-agent-eval", version: "1" });
await client.connect(clientSide);
let prior: { cases?: { id: string; attempts: number; errors: unknown[]; runs?: unknown[] }[] } = {};
try {
  prior = JSON.parse(await readFile(join(out, "report.json"), "utf8")) as typeof prior;
} catch {
  /* first run */
}
async function saveStates(
  item: IdeaCase,
  project: string,
  figure: number,
  spec: unknown,
): Promise<void> {
  for (const [name, set] of Object.entries(item.states ?? {})) {
    const step = await client.callTool({
      name: "aporia_update",
      arguments: { project, figure, set },
    });
    if (step.isError) throw new Error(JSON.stringify(step.content));
    const states = join(out, "states");
    await mkdir(states, { recursive: true });
    await writeFile(
      join(states, `${item.id}-${name}.json`),
      JSON.stringify(
        { title: `${item.title} · ${name}`, spec, after: { ...item.after, ...set } },
        null,
        2,
      ),
    );
  }
}

const report: unknown[] = [];
let failures = 0;
try {
  for (const item of [...PLOTS, ...DIAGRAMS, ...SPATIAL, ...COMPLEX, ...EVIDENCE, ...LINKED]) {
    const begin = await client.callTool({
      name: "aporia_begin",
      arguments: { goal: `Galería de ideas: ${item.id}`, locale: "es-CO" },
    });
    const project = String(
      (begin.structuredContent as Record<string, unknown> | undefined)?.["project"],
    );
    const started = performance.now();
    const result = await client.callTool({
      name: "aporia_show",
      arguments: { project, title: item.title, spec: item.spec },
    });
    const errors = result.isError ? result.content : [];
    const previous = prior.cases?.find((c) => c.id === item.id);
    const run = {
      at: new Date().toISOString(),
      specHash: createHash("sha256").update(JSON.stringify(item.spec)).digest("hex"),
      accepted: !result.isError,
      errors,
      ms: performance.now() - started,
    };
    report.push({
      id: item.id,
      title: item.title,
      source: item.source,
      representation: item.representation,
      attempts: (previous?.attempts ?? 0) + 1,
      runs: [...(previous?.runs ?? []), run],
      history: prior.cases?.find((c) => c.id === item.id)?.errors,
      ms: performance.now() - started,
      accepted: !result.isError,
      errors,
    });
    if (result.isError) {
      failures++;
      console.log(`${item.id}: REFUSED ${JSON.stringify(errors)}`);
      continue;
    }
    const figure = Number(
      (result.structuredContent as Record<string, unknown> | undefined)?.["figure"],
    );
    const saved = await store.loadFigure(project, figure, 1);
    if (!saved) throw new Error("accepted figure was not saved");
    await writeFile(
      join(out, `${item.id}.json`),
      JSON.stringify(
        { title: item.title, spec: saved.spec, source: item.source, after: item.after },
        null,
        2,
      ),
    );
    const prediction = await client.callTool({
      name: "aporia_record",
      arguments: {
        project,
        entries: [
          {
            kind: "prediction",
            figure,
            quote: "Predicción ficticia del arnés de pruebas: quiero comparar los dos estados",
            text: "Dato sintético de evaluación",
            provenance: "person",
          },
        ],
      },
    });
    if (prediction.isError) throw new Error(JSON.stringify(prediction.content));
    const reveal = await client.callTool({
      name: "aporia_update",
      arguments: { project, figure, reveal: true, ...(item.after ? { set: item.after } : {}) },
    });
    if (reveal.isError) throw new Error(JSON.stringify(reveal.content));
    await saveStates(item, project, figure, saved.spec);
    console.log(`${item.id}: accepted, reveal${item.after ? " + manipulation" : ""} verified`);
  }
} finally {
  await client.close();
  await server.close();
}
await writeFile(
  join(out, "report.json"),
  JSON.stringify(
    {
      at: new Date().toISOString(),
      attemptMetric:
        "Cumulative server submissions, including unchanged regression reruns; not a difficulty score",
      sources: inventory.map((item) => ({
        name: item.name,
        lines: item.lines,
        headings: item.headings,
      })),
      cases: report,
    },
    null,
    2,
  ),
);
console.log(`Gallery: ${out}; ${String(report.length)} cases, ${String(failures)} refused.`);
if (failures) process.exitCode = 1;
