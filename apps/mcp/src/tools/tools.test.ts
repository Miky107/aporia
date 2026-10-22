// The tools end to end over a temporary APORIA_HOME. Each call goes through invoke, so the tool's own input schema and the
// refusal boundary both run, as they do inside the SDK.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createFsStore } from "../adapters/fs-store.js";
import { placeholdersOf } from "../domain/localization.js";
import type { ProjectFile } from "../domain/types.js";
import { createPlaybooks } from "../guide/playbooks.js";
import type { Clock } from "../ports/clock.js";
import { ENGLISH_CATALOG } from "../scenes/catalogs.js";
import { loadLibrary } from "../scenes/library.js";
import { ensureRenderers } from "../scenes/renderers.js";
import { type ToolDeps, type ToolResult, invoke } from "./context.js";
import { beginTool } from "./begin.js";
import { figureCommitTool } from "./figure-commit.js";
import { guideTool } from "./guide.js";
import { projectTool } from "./project.js";
import { projectGetTool } from "./project-get.js";
import { recallTool } from "./recall.js";
import { recordTool } from "./record.js";
import { showTool } from "./show.js";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const clock: Clock = { now: () => new Date("2026-10-21T12:00:00.000Z") };

let home: string;
let deps: ToolDeps;

beforeAll(async () => {
  await ensureRenderers();
});

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "aporia-tools-"));
  deps = {
    store: createFsStore(home),
    clock,
    home,
    playbooks: createPlaybooks(ROOT),
    library: loadLibrary(ROOT),
  };
});

afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

const textOf = (result: ToolResult): string => result.content.map((part) => part.text).join("\n");

const libraryDefinition = (id = "riemann-left"): Record<string, unknown> => {
  const scene = deps.library.get(id);
  if (scene === undefined) throw new Error(`the library has no ${id} scene`);
  return scene.spec as Record<string, unknown>;
};

async function startProject(locale?: string): Promise<string> {
  const started = await invoke(beginTool(deps), {
    goal: "Understand Riemann sums",
    ...(locale === undefined ? {} : { locale }),
  });
  return String(started.structuredContent?.project);
}

async function loadProject(slug: string): Promise<ProjectFile> {
  const project = await deps.store.load(slug);
  if (project === undefined) throw new Error(`no project ${slug}`);
  return project;
}

function keyWithPlaceholder(): [string, string] {
  const entry = Object.entries(ENGLISH_CATALOG).find(
    ([, template]) => placeholdersOf(template).length > 0,
  );
  if (entry === undefined) throw new Error("the catalog has no placeholder to test");
  return entry;
}

/** A three-event timeline figure whose question asks for the events in order. */
const timelineSpec = (): Record<string, unknown> => ({
  version: "1",
  model: {
    kind: "timeline",
    data: {
      events: [
        { id: "e1", label: "Crown's fiscal crisis", order: 1, provenance: "general" },
        { id: "e2", label: "Estates-General", order: 2, provenance: "general" },
        { id: "e3", label: "Storming of the Bastille", order: 3, provenance: "general" },
      ],
    },
    checks: [{ structure: "ordered" }],
  },
  primitives: [
    {
      type: "timeline",
      id: "tl",
      events: [
        { id: "e1", at: "1788", label: "Crown's fiscal crisis" },
        { id: "e2", at: "1789-05-05", label: "Estates-General" },
        { id: "e3", at: "1789-07-14", label: "Storming of the Bastille" },
      ],
    },
  ],
  question: {
    text: "Put these events in order from oldest to most recent.",
    expects: { kind: "order" },
  },
});

describe("aporia_begin", () => {
  it("starts an English project by default, with no translation request", async () => {
    const started = await invoke(beginTool(deps), { goal: "Understand Riemann sums" });
    expect(started.isError).toBeFalsy();
    expect(started.structuredContent).toMatchObject({ created: true, mode: "learn" });
    expect(started.structuredContent?.translate).toBeUndefined();
  });

  it("asks once for translations when the locale is not English", async () => {
    const started = await invoke(beginTool(deps), {
      goal: "Understand Riemann sums",
      locale: "es-MX",
    });
    expect(started.structuredContent?.translate).toMatchObject({ locale: "es-MX" });
    expect(textOf(started)).toContain("Translation needed once");
    const project = await loadProject(String(started.structuredContent?.project));
    expect(project.localization.locale).toBe("es-MX");
  });

  it("reopens a project by slug", async () => {
    const slug = await startProject();
    const reopened = await invoke(beginTool(deps), { project: slug });
    expect(reopened.structuredContent).toMatchObject({ project: slug, created: false });
  });

  it("refuses a locale that is not a BCP-47 tag", async () => {
    const refused = await invoke(beginTool(deps), {
      goal: "Understand Riemann sums",
      locale: "not a tag",
    });
    expect(refused.isError).toBe(true);
    expect(textOf(refused)).toContain("BCP-47");
  });

  it("needs a goal or a project", async () => {
    const refused = await invoke(beginTool(deps), {});
    expect(refused.isError).toBe(true);
    expect(textOf(refused)).toContain("needs goal");
  });
});

describe("aporia_project messages", () => {
  it("stores translations that keep every key and placeholder", async () => {
    const slug = await startProject("es-MX");
    const [key, template] = keyWithPlaceholder();
    const saved = await invoke(projectTool(deps), { project: slug, messages: { [key]: template } });
    expect(saved.isError).toBeFalsy();
    expect((await loadProject(slug)).localization.messages).toEqual({ [key]: template });
  });

  it("refuses a translation that drops a placeholder", async () => {
    const slug = await startProject("es-MX");
    const [key, template] = keyWithPlaceholder();
    const refused = await invoke(projectTool(deps), {
      project: slug,
      messages: { [key]: template.replace(/\{\w+\}/g, "") },
    });
    expect(refused.isError).toBe(true);
    expect(textOf(refused)).toContain("keep every placeholder");
  });

  it("refuses translations for an English project and unknown keys", async () => {
    const english = await startProject();
    const notNeeded = await invoke(projectTool(deps), {
      project: english,
      messages: { "w.any": "x" },
    });
    expect(textOf(notNeeded)).toContain("messages are for other languages");
    const slug = await startProject("es-MX");
    const unknown = await invoke(projectTool(deps), {
      project: slug,
      messages: { "w.no-such-key": "x" },
    });
    expect(textOf(unknown)).toContain("is not a message key");
  });
});

describe("aporia_show", () => {
  it("shows a library figure with its question and no readings", async () => {
    const slug = await startProject();
    const shown = await invoke(showTool(deps), { project: slug, scene: "riemann-left" });
    expect(shown.isError).toBeFalsy();
    expect(shown.structuredContent).toMatchObject({ figure: 1, version: 1, state: "question" });
    expect(shown.structuredContent?.readouts).toBeUndefined();
  });

  it("sends the widget the withheld spec until the reveal", async () => {
    const slug = await startProject();
    const definition = libraryDefinition();
    const primitives = (definition["primitives"] as Record<string, unknown>[]).map((p) =>
      Object.fromEntries(Object.entries(p).filter(([key]) => key !== "revealAfter")),
    );
    const shown = await invoke(showTool(deps), {
      project: slug,
      spec: { ...definition, primitives },
    });
    const sent = (shown._meta?.spec as { primitives: Record<string, unknown>[] }).primitives;
    expect(sent.find((p) => p["type"] === "label-readout")).toMatchObject({
      revealAfter: "prediction",
    });
    expect(sent.find((p) => p["type"] === "area")).not.toHaveProperty("revealAfter");
  });

  it("refuses a reveal before the person has predicted", async () => {
    const slug = await startProject();
    await invoke(showTool(deps), { project: slug, scene: "riemann-left" });
    const early = await invoke(showTool(deps), { project: slug, figure: 1, reveal: true });
    expect(early.isError).toBe(true);
    expect(textOf(early)).toContain("Record the person's prediction first");
  });

  it("reveals once a prediction is recorded on the figure", async () => {
    const slug = await startProject();
    await invoke(showTool(deps), { project: slug, scene: "riemann-left" });
    const recorded = await invoke(recordTool(deps), {
      project: slug,
      entries: [
        {
          kind: "prediction",
          text: "The sum doubles",
          quote: "I think it doubles",
          provenance: "person",
          figure: 1,
        },
      ],
    });
    expect(recorded.isError).toBeFalsy();
    const revealed = await invoke(showTool(deps), { project: slug, figure: 1, reveal: true });
    expect(revealed.isError).toBeFalsy();
    expect(revealed.structuredContent?.state).toBe("exploring");
    expect(revealed._meta?.spec).toEqual(libraryDefinition());
  });

  it("asks with a plain-language expected answer, not the kind's name", async () => {
    const slug = await startProject();
    const shown = await invoke(showTool(deps), { project: slug, scene: "riemann-left" });
    expect(textOf(shown)).toContain("Open question:");
    expect(textOf(shown)).toContain("Expected answer: up, down or same.");
  });
});

describe("aporia_show reveal text", () => {
  it("names the prediction and the probe's truth in the reveal text, with the readings rounded", async () => {
    const slug = await startProject();
    await invoke(showTool(deps), { project: slug, scene: "riemann-left" });
    await invoke(recordTool(deps), {
      project: slug,
      entries: [
        {
          kind: "prediction",
          text: "The sum doubles.",
          quote: "I think it doubles.",
          provenance: "person",
          figure: 1,
        },
      ],
    });
    const revealed = textOf(
      await invoke(showTool(deps), { project: slug, figure: 1, reveal: true }),
    );
    expect(revealed).toContain("State: revealed. Prediction: I think it doubles.");
    expect(revealed).toMatch(/Truth: moving n from 2 to 4 raises .+ from \d+\.\d+ to \d+\.\d+\./);
    expect(revealed).not.toMatch(/\.\d{5,}/);
  });

  it("names the true order of a timeline in the reveal text, by the events' labels", async () => {
    const slug = await startProject();
    const spec = timelineSpec();
    const shown = await invoke(showTool(deps), { project: slug, spec });
    expect(shown.isError).toBeFalsy();
    expect(textOf(shown)).toContain("Expected answer: the items in order.");
    await invoke(recordTool(deps), {
      project: slug,
      entries: [
        {
          kind: "prediction",
          text: "Oldest first.",
          quote: "Oldest first.",
          provenance: "person",
          figure: 1,
        },
      ],
    });
    const revealed = textOf(
      await invoke(showTool(deps), { project: slug, figure: 1, reveal: true }),
    );
    expect(revealed).toContain(
      "True order: Crown's fiscal crisis, Estates-General, Storming of the Bastille.",
    );
  });
});

describe("aporia_show repairs and patches", () => {
  it("returns repair text for a spec that does not validate", async () => {
    const slug = await startProject();
    const refused = await invoke(showTool(deps), { project: slug, spec: { nope: true } });
    expect(refused.isError).toBe(true);
    expect(textOf(refused)).toContain("fix these");
  });

  it("refuses an unknown library scene", async () => {
    const slug = await startProject();
    const refused = await invoke(showTool(deps), { project: slug, scene: "no-such-scene" });
    expect(textOf(refused)).toContain('no library scene "no-such-scene"');
  });

  it("saves a patch as a new version and leaves the old one as it was", async () => {
    const slug = await startProject();
    await invoke(showTool(deps), { project: slug, scene: "riemann-left" });
    const patched = await invoke(showTool(deps), {
      project: slug,
      figure: 1,
      patch: { model: { params: { n: { init: 3 } } } },
    });
    expect(patched.isError).toBeFalsy();
    expect(patched.structuredContent).toMatchObject({ figure: 1, version: 2, state: "question" });
    const original = await deps.store.loadFigure(slug, 1, 1);
    expect(original?.spec).toEqual(libraryDefinition());
  });
});

describe("figure_commit", () => {
  it("commits the widget's prediction, reveals with the truth and keeps a person-figure node", async () => {
    const slug = await startProject();
    await invoke(showTool(deps), { project: slug, scene: "riemann-left" });
    const committed = await invoke(figureCommitTool(deps), {
      project: slug,
      figure: 1,
      version: 1,
      prediction: { kind: "direction", value: "up", label: "It doubles" },
    });
    expect(committed.isError).toBeFalsy();
    expect(committed.structuredContent).toMatchObject({ revealed: true });
    expect(committed.structuredContent?.truth).toBeDefined();
    expect(textOf(committed)).toContain("State: revealed. Prediction: It doubles.");
    const project = await loadProject(slug);
    expect(
      project.nodes.some(
        (n) => n.kind === "prediction" && n.provenance === "person-figure" && n.figure === 1,
      ),
    ).toBe(true);
  });

  it("refuses a second commit on a revealed figure", async () => {
    const slug = await startProject();
    await invoke(showTool(deps), { project: slug, scene: "riemann-left" });
    const prediction = { kind: "direction", value: "up", label: "It doubles" };
    await invoke(figureCommitTool(deps), { project: slug, figure: 1, version: 1, prediction });
    const again = await invoke(figureCommitTool(deps), {
      project: slug,
      figure: 1,
      version: 1,
      prediction,
    });
    expect(again.isError).toBe(true);
    expect(textOf(again)).toContain("already revealed");
  });
});

describe("graph, recall and reading", () => {
  it("keeps the provenance of each node as recorded", async () => {
    const slug = await startProject();
    await invoke(recordTool(deps), {
      project: slug,
      entries: [
        {
          kind: "claim",
          text: "Finer rectangles give a closer sum",
          quote: "smaller pieces",
          provenance: "person",
        },
        { kind: "claim", text: "The function is increasing", provenance: "assumed" },
      ],
    });
    const project = await loadProject(slug);
    expect(project.nodes.map((n) => n.provenance)).toEqual(["person", "assumed"]);
  });

  it("finds recorded nodes across projects by query", async () => {
    const slug = await startProject();
    await invoke(recordTool(deps), {
      project: slug,
      entries: [
        { kind: "claim", text: "Finer rectangles give a closer sum", provenance: "person" },
      ],
    });
    const found = await invoke(recallTool(deps), { query: "rectangles" });
    expect(found.isError).toBeFalsy();
    expect(textOf(found)).toContain("Finer rectangles give a closer sum");
  });

  it("returns the localization in the project snapshot for the widgets", async () => {
    const slug = await startProject("es-MX");
    const snapshot = await invoke(projectGetTool(deps), { project: slug });
    expect(snapshot.structuredContent?.localization).toMatchObject({ locale: "es-MX" });
  });

  it("refuses an unknown project and names the way to find one", async () => {
    const refused = await invoke(projectTool(deps), { project: "no-such-project" });
    expect(refused.isError).toBe(true);
    expect(textOf(refused)).toContain("aporia_recall");
  });

  it("returns a flow's playbook text and refuses an unknown guide topic", async () => {
    const flow = await invoke(guideTool(deps), { topic: "stuck" });
    expect(flow.isError).toBeFalsy();
    expect(textOf(flow).length).toBeGreaterThan(100);
    const refused = await invoke(guideTool(deps), { topic: "no-such-topic" });
    expect(refused.isError).toBe(true);
    expect(textOf(refused)).toContain("no guide topic");
  });
});
