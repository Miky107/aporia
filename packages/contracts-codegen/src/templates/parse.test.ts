import { describe, expect, it } from "vitest";
import { ContractError } from "../schema/types.js";
import { parseTemplates, placeholdersIn } from "./parse.js";

const CATALOG = {
  version: 1,
  limits: { maxExpressionChars: 160, maxSlices: 512 },
  derivedHoles: { mid: "midpoint", tol: "tolerance" },
  templates: ["curve"],
};

const CURVE = {
  id: "curve",
  version: 1,
  title: "Curve",
  holes: { expr: { type: "expression" }, a: { type: "number" } },
  spec: {
    version: "2",
    model: {
      kind: "function",
      expr: "{{expr}}",
      domain: ["{{a}}", "{{mid}}"],
      checks: [{ tol: "{{tol}}" }],
    },
  },
};

function parse(overrides: { catalog?: unknown; docs?: Record<string, unknown> } = {}): unknown {
  return parseTemplates(
    overrides.catalog ?? CATALOG,
    overrides.docs ?? { "curve.yaml": CURVE, "_catalog.yaml": CATALOG },
  );
}

function problemsOf(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    if (error instanceof ContractError) return error.message;
    throw error;
  }
  return "";
}

/** The problems raised when `curve.yaml` holds `curve` beside the catalog. */
function problemsWithCurve(curve: unknown): string {
  return problemsOf(() => parse({ docs: { "curve.yaml": curve, "_catalog.yaml": CATALOG } }));
}

describe("placeholdersIn", () => {
  it("collects every {{name}} from nested strings, arrays and objects", () => {
    expect(
      [...placeholdersIn({ a: "{{x}} and {{ y }}", b: [{ c: "{{x}}" }], d: 3 })].sort(),
    ).toEqual(["x", "y"]);
  });
});

describe("parseTemplates", () => {
  it("accepts a catalog whose listed templates match their files and placeholders", () => {
    expect(
      parseTemplates(CATALOG, { "curve.yaml": CURVE, "_catalog.yaml": CATALOG }).templates,
    ).toHaveLength(1);
  });

  it("rejects a placeholder that is neither a hole nor a derived hole", () => {
    const bad = {
      ...CURVE,
      spec: {
        ...CURVE.spec,
        model: { kind: "function", expr: "{{expr}}", domain: ["{{a}}", "{{missing}}"] },
      },
    };
    expect(problemsWithCurve(bad)).toContain("{{missing}} is neither a hole nor a derived hole");
  });

  it("rejects a declared hole that shadows a derived name", () => {
    const bad = { ...CURVE, holes: { ...CURVE.holes, tol: { type: "number" } } };
    expect(problemsWithCurve(bad)).toContain('hole "tol" is derived');
  });

  it("rejects a declared hole that the spec never uses", () => {
    const bad = { ...CURVE, holes: { ...CURVE.holes, extra: { type: "number" } } };
    expect(problemsWithCurve(bad)).toContain('hole "extra" is never used');
  });

  it("rejects an integer hole without a range, and a range past maxSlices", () => {
    const noRange = { ...CURVE, holes: { ...CURVE.holes, n: { type: "integer" } } };
    const tooWide = {
      ...CURVE,
      holes: { ...CURVE.holes, n: { type: "integer", range: [1, 900] } },
    };
    expect(problemsWithCurve(noRange)).toContain("an integer hole needs a range");
    expect(problemsWithCurve(tooWide)).toContain("maxSlices");
  });

  it("rejects a listed template with no file, and a file that is not listed", () => {
    expect(problemsOf(() => parse({ docs: { "_catalog.yaml": CATALOG } }))).toContain(
      "templates/curve.yaml is listed but missing",
    );
    expect(
      problemsOf(() =>
        parse({ docs: { "curve.yaml": CURVE, "other.yaml": CURVE, "_catalog.yaml": CATALOG } }),
      ),
    ).toContain("other.yaml is not listed");
  });

  it("rejects an id that does not match its file name", () => {
    expect(problemsWithCurve({ ...CURVE, id: "other" })).toContain('id "other" does not match');
  });
});
