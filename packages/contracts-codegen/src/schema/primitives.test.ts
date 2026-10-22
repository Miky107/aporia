import { describe, expect, it } from "vitest";
import { FIXTURE_CTX, REAL_CTX } from "../testing/contexts.js";
import { catalogProblems, loadCatalog, loadPrimitives, primitiveIdSchema } from "./primitives.js";

describe("primitive catalog", () => {
  it("real contracts are consistent and cover every primitive the catalog lists", () => {
    const defs = loadPrimitives(REAL_CTX);
    const catalog = loadCatalog(REAL_CTX);
    expect(defs.map((d) => d.type).sort()).toEqual(Object.values(catalog.families).flat().sort());
    expect(catalogProblems(catalog, defs)).toEqual([]);
  });

  it("reports missing, unlisted, mis-familied and reserved-prop primitives", () => {
    const [dot] = loadPrimitives(FIXTURE_CTX);
    if (dot === undefined) throw new Error("fixture primitive missing");
    const catalog = loadCatalog(FIXTURE_CTX);
    const problems = catalogProblems({ ...catalog, families: { frame: ["ghost"], mark: [] } }, [
      dot,
      { ...dot, type: "bad", family: "mark", props: { id: { type: "string" } } },
    ]);
    expect(problems.join("\n")).toMatch(/ghost.*no primitive file/);
    expect(problems.join("\n")).toMatch(/"dot" is not listed/);
    expect(problems.join("\n")).toMatch(/reserved prop/);
    const wrong = catalogProblems({ ...catalog, families: { frame: ["dot"] } }, [dot]);
    expect(wrong[0]).toMatch(/declares family "mark"/);
  });

  it("takes the primitive id rule from scene-spec", () => {
    expect(primitiveIdSchema(FIXTURE_CTX).pattern).toBe("^[a-z]+$");
  });
});
