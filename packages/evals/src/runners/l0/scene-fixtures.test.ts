import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { functionSpec } from "@aporia/tutor/testing";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EvalCaseSchema, type EvalCase } from "../../cases/schema";
import { FIXTURES_DIR } from "../../paths";
import { checkSceneFixtures, gradeSceneOffline } from "./scene-fixtures";

const REAL_ID = "compose.scene/gen-phil-counterexample-type-039";

const caseOf = (id: string, task = "compose.scene"): EvalCase =>
  EvalCaseSchema.parse({ id, task, tags: ["t"], input: {}, expect: {}, graders: ["scene-valid"] });

async function realScene(): Promise<{
  spec: { model: Record<string, unknown>; primitives: unknown[] };
}> {
  return JSON.parse(await readFile(join(FIXTURES_DIR, `${REAL_ID}.json`), "utf8")) as {
    spec: { model: Record<string, unknown>; primitives: unknown[] };
  };
}

let dir: string;

async function writeFixture(id: string, body: unknown): Promise<void> {
  const path = join(dir, `${id}.json`);
  await mkdir(join(path, ".."), { recursive: true });
  await writeFile(path, JSON.stringify(body));
}

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "l0-scenes-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("gradeSceneOffline", () => {
  it("passes a real scene through validateScene and runChecks", async () => {
    const result = gradeSceneOffline("x", await realScene(), { input: {} });
    expect(result.pass).toBe(true);
    expect(result.score).toBe(1);
    expect(result.graders?.map((g) => g.id)).toEqual(["scene-valid", "scene-checks"]);
  });

  it("reports scene.missing for output that is not a scene", () => {
    const result = gradeSceneOffline("x", { nothing: true }, { input: {} });
    expect(result.pass).toBe(false);
    expect(result.ruleIds).toEqual(["scene.missing"]);
    expect(result.details).toContain("scene-valid");
  });

  it("reports the violated composition rule ids when a primitive is invalid", async () => {
    const scene = await realScene();
    scene.spec.primitives = [...scene.spec.primitives, { type: "no-such-primitive", id: "zz" }];
    const result = gradeSceneOffline("x", scene, { input: {} });
    expect(result.pass).toBe(false);
    expect(result.ruleIds?.length).toBeGreaterThan(0);
  });

  it("reports a failing model check by rule id", async () => {
    const scene = await realScene();
    scene.spec.model = {
      ...scene.spec.model,
      data: {
        nodes: [{ id: "a" }, { id: "b" }],
        edges: [
          { from: "a", to: "b" },
          { from: "b", to: "a" },
        ],
      },
    };
    const result = gradeSceneOffline("x", scene, { input: {} });
    expect(result.pass).toBe(false);
    expect(result.graders?.find((g) => g.id === "scene-checks")?.pass).toBe(false);
    expect(result.ruleIds).toBeDefined();
  });
});

describe("gradeSceneOffline with the display gate", () => {
  const CEILING =
    "Show how a price ceiling creates a shortage between the supply and demand curves";
  const figure = { title: "A figure", spec: functionSpec() };

  it("runs the display gate only for a case that lists scene-display", () => {
    const input = { intent: CEILING, lang: "en" };
    expect(gradeSceneOffline("x", figure, { input }).graders?.map((g) => g.id)).toEqual([
      "scene-valid",
      "scene-checks",
    ]);
    const shown = gradeSceneOffline("x", figure, { input }, ["scene-valid", "scene-display"]);
    expect(shown.graders?.map((g) => g.id)).toEqual([
      "scene-valid",
      "scene-checks",
      "scene-display",
    ]);
    expect(shown.pass).toBe(false);
    expect(shown.ruleIds).toEqual(["display.thin"]);
    expect(shown.details).toContain("scene-display: ");
  });

  it("passes a figure whose controls move what the request names", () => {
    const input = { intent: "Rectangles approximating areas", lang: "en" };
    expect(gradeSceneOffline("x", figure, { input }, ["scene-display"]).pass).toBe(true);
  });
});

describe("checkSceneFixtures", () => {
  it("grades a good fixture and fails a bad one, with prefixed ids", async () => {
    await writeFixture("compose.scene/good", await realScene());
    await writeFixture("compose.scene/bad", {
      title: "x",
      spec: { version: "2", model: { kind: "graph" }, primitives: "nope" },
    });
    const results = await checkSceneFixtures(
      [caseOf("compose.scene/good"), caseOf("compose.scene/bad")],
      dir,
    );
    const byId = new Map(results.map((r) => [r.id, r]));
    expect(byId.get("scene-fixture:compose.scene/good")?.pass).toBe(true);
    const bad = byId.get("scene-fixture:compose.scene/bad");
    expect(bad?.pass).toBe(false);
    expect(bad?.ruleIds).toEqual(["scene.missing"]);
  });

  it("holds a fixture to the display gate when its case lists scene-display", async () => {
    await writeFixture("compose.scene/thin", { title: "A figure", spec: functionSpec() });
    const input = {
      intent: "Show how a price ceiling creates a shortage between the supply and demand curves",
      lang: "en",
    };
    const thin = EvalCaseSchema.parse({
      id: "compose.scene/thin",
      task: "compose.scene",
      tags: ["t"],
      input,
      expect: {},
      graders: ["scene-valid", "scene-display"],
    });
    const lenient = EvalCaseSchema.parse({ ...thin, graders: ["scene-valid"] });
    expect((await checkSceneFixtures([thin], dir))[0]?.ruleIds).toEqual(["display.thin"]);
    expect((await checkSceneFixtures([lenient], dir))[0]?.pass).toBe(true);
  });

  it("skips cases without a fixture and cases of other tasks", async () => {
    await writeFixture("plan.turn/other", { anything: true });
    const results = await checkSceneFixtures(
      [caseOf("compose.scene/missing"), caseOf("plan.turn/other", "plan.turn")],
      dir,
    );
    expect(results).toEqual([]);
  });

  it("treats an unparseable fixture file as missing", async () => {
    await mkdir(join(dir, "compose.scene"), { recursive: true });
    await writeFile(join(dir, "compose.scene", "junk.json"), "{nope");
    expect(await checkSceneFixtures([caseOf("compose.scene/junk")], dir)).toEqual([]);
  });
});
