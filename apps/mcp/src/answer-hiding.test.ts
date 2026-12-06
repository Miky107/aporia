// The answer-hiding guarantee: for a figure with a question, nothing a tool returns before the reveal carries the answer.
// No truth line, no reading that answers the question, and the spec in _meta is the withheld one. Checked on every result
// the figure produces while it is asked and while it is predicted; the reveal then shows what was hidden.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFsStore } from "./adapters/fs-store.js";
import { ensureRenderers } from "./scenes/renderers.js";
import { truthOf, withheldSpec } from "./scenes/truth.js";
import { createAporiaServer } from "./server.js";
import type { ProjectStore } from "./ports/store.js";

let home: string;
let client: Client;
let store: ProjectStore;

beforeAll(async () => {
  await ensureRenderers();
});

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "aporia-hiding-"));
  store = createFsStore(home);
  const server = createAporiaServer({
    store,
    clock: { now: () => new Date("2026-10-21T12:00:00.000Z") },
    home,
  });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  client = new Client({ name: "answer-hiding", version: "0.0.0" });
  await client.connect(clientSide);
});

afterEach(async () => {
  await client.close();
  await rm(home, { recursive: true, force: true });
});

interface Out {
  readonly text: string;
  readonly structured: Record<string, unknown>;
  readonly meta: Record<string, unknown>;
}

async function call(name: string, args: Record<string, unknown>): Promise<Out> {
  const result = await client.callTool({ name, arguments: args });
  expect(result.isError, `${name} failed: ${JSON.stringify(result.content)}`).not.toBe(true);
  return {
    text: result.content.map((part) => (part.type === "text" ? part.text : "")).join("\n"),
    structured: (result.structuredContent ?? {}) as Record<string, unknown>,
    meta: result._meta ?? {},
  };
}

/** A spec whose answer-carrying readout names no reveal of its own: only the withholding keeps it from the person. */
const SPEC = {
  version: "2",
  model: {
    kind: "function",
    expr: "sqrt(x)",
    domain: [0, 4],
    params: { n: { init: 2, range: [1, 32], step: 1 } },
    derived: { sum: "riemann_left($n)" },
  },
  primitives: [
    {
      type: "axes",
      id: "ax",
      x: { range: [0, 4], label: "x" },
      y: { range: [0, 2.2], label: "f(x)" },
    },
    { type: "curve", id: "f", of: "model", on: "ax" },
    {
      type: "area",
      id: "rectangles",
      under: "f",
      method: "left",
      n: "$n",
      on: "ax",
      tone: "accent",
    },
    {
      type: "label-readout",
      id: "sum",
      value: "$sum",
      label: "left-endpoint sum",
      corner: "top-right",
    },
  ],
  interaction: [
    {
      kind: "slider",
      id: "i-n",
      label: "Number of rectangles",
      sets: "n",
      range: [1, 32],
      step: 1,
    },
  ],
  bindings: [{ param: "n", to: ["rectangles.n"] }],
  question: {
    text: "If you double the number of rectangles, what happens to the sum?",
    expects: { kind: "direction" },
    probe: { readout: "sum", param: "n", from: 2, to: 4 },
  },
};

const PREDICTION = {
  kind: "prediction",
  text: "The left sum underestimates the area under a rising curve.",
  quote: "I think the left sum is too small.",
  provenance: "person",
  figure: 1,
};

/** Every sentence and value that answers the question, built from the unwithheld spec. */
async function answersOf(project: string): Promise<{ spec: unknown; lines: string[] }> {
  const saved = await store.loadFigure(project, 1, 1);
  const spec = saved?.spec;
  const truth = truthOf(spec);
  const readings = truth.readouts.map((r) => String(r.value));
  const probe = truth.probe;
  const moved = probe === undefined ? [] : [probe.before, probe.after];
  const values = [...readings, ...moved.map(String)].filter((v) => v !== "undefined");
  return { spec, lines: [...new Set(values)] };
}

const withoutSpec = (record: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(record).filter(([key]) => key !== "spec"));

/** What the person or the model could read of a result without a reveal: the three channels as one text each. The spec is judged apart. */
function channels(out: Out): Record<string, string> {
  return {
    text: out.text,
    structuredContent: JSON.stringify(withoutSpec(out.structured)),
    _meta: JSON.stringify(withoutSpec(out.meta)),
  };
}

function expectNoAnswer(out: Out, answers: readonly string[], where: string): void {
  for (const [channel, body] of Object.entries(channels(out))) {
    expect(body, `${where}: ${channel} has a truth line`).not.toMatch(/Truth:|True order:/);
    expect(body, `${where}: ${channel} has readings`).not.toMatch(/Readings:|State: revealed/);
    for (const answer of answers)
      expect(body, `${where}: ${channel} gives "${answer}"`).not.toContain(answer);
  }
  expect(out.structured["readouts"], `${where}: structuredContent readouts`).toBeUndefined();
}

/** The spec the widget receives is the withheld one, and withholding changed it: an answer primitive waits for the prediction. */
function expectWithheldSpec(out: Out, spec: unknown, where: string): void {
  const given = out.meta["spec"] ?? out.structured["spec"];
  expect(given, `${where}: the spec shown is not the withheld spec`).toEqual(
    JSON.parse(JSON.stringify(withheldSpec(spec))),
  );
  expect(JSON.stringify(withheldSpec(spec)), "the fixture has no answer to withhold").not.toBe(
    JSON.stringify(spec),
  );
}

describe("answer hiding", () => {
  it("shows no answer in any channel while the question is open or predicted", async () => {
    const begun = await call("aporia_begin", { goal: "Understand Riemann sums" });
    const project = String(begun.structured["project"]);

    const asked = await call("aporia_show", { project, spec: SPEC });
    expect(asked.text).toContain("Open question:");
    const { spec, lines } = await answersOf(project);
    expect(lines.length, "the fixture has an answer to look for").toBeGreaterThan(0);
    expectNoAnswer(asked, lines, "aporia_show");
    expectWithheldSpec(asked, spec, "aporia_show");

    const polled = await call("figure_state", { project, figure: 1, version: 1 });
    expectNoAnswer(polled, lines, "figure_state");
    expectWithheldSpec(polled, spec, "figure_state");

    const early = await client.callTool({
      name: "aporia_update",
      arguments: { project, figure: 1, reveal: true },
    });
    expect(early.isError, "a reveal before the prediction is refused").toBe(true);
    expect(JSON.stringify(early.content)).toMatch(/Record the person's prediction first/);

    await call("aporia_record", { project, entries: [PREDICTION] });
    const predicted = await call("figure_state", { project, figure: 1, version: 1 });
    expect(predicted.text).toContain("Prediction recorded");
    expectNoAnswer(predicted, lines, "figure_state after the prediction");
    expectWithheldSpec(predicted, spec, "figure_state after the prediction");

    const revealed = await call("aporia_update", { project, figure: 1, reveal: true });
    expect(revealed.text).toMatch(/^Truth: /m);
    for (const answer of lines) expect(revealed.text).toContain(answer);
    const shown = await call("figure_state", { project, figure: 1, version: 1 });
    expect(shown.structured["spec"]).toEqual(JSON.parse(JSON.stringify(spec)));
  });
});
