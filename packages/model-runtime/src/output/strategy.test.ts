import { describe, expect, it } from "vitest";
import type { ModelCapabilities } from "../domain/capabilities.js";
import type { StructuredStrategy } from "../domain/request.js";
import { baseCaps } from "../registry/test-fixtures.js";
import { selectStrategy, type StrategyInput } from "./strategy.js";

const ORDER: readonly StructuredStrategy[] = ["json-schema-strict", "forced-tool", "json-schema", "json-object", "prompted"];

const caps = (over: Partial<ModelCapabilities>): ModelCapabilities => ({ ...baseCaps, ...over });
const input = (over: Partial<StrategyInput>): StrategyInput => ({
  order: ORDER,
  caps: baseCaps,
  schemaStrictOk: true,
  allowPrompted: true,
  override: "auto",
  ...over,
});

const strictCaps = caps({ structuredOutput: { jsonSchema: "strict", jsonObject: true }, tools: { calling: true, forcedChoice: true } });
const toolsOnly = caps({ tools: { calling: true, forcedChoice: true } });
const looseCaps = caps({ structuredOutput: { jsonSchema: "loose", jsonObject: true } });
const jsonObjectOnly = caps({ structuredOutput: { jsonSchema: "none", jsonObject: true } });

describe("selectStrategy (auto)", () => {
  it.each([
    ["strict model with strict-ok schema", strictCaps, true, "json-schema-strict"],
    ["strict model but schema outside the strict subset", strictCaps, false, "forced-tool"],
    ["tools-only model", toolsOnly, true, "forced-tool"],
    ["tool calling without forced choice", caps({ tools: { calling: true, forcedChoice: false } }), true, "prompted"],
    ["loose json schema", looseCaps, true, "json-schema"],
    ["json_object only", jsonObjectOnly, true, "json-object"],
    ["no structured features", baseCaps, true, "prompted"],
  ])("%s", (_n, c, strictOk, expected) => {
    expect(selectStrategy(input({ caps: c, schemaStrictOk: strictOk }))).toBe(expected);
  });

  it("returns undefined when nothing is honorable and prompted is disallowed", () => {
    expect(selectStrategy(input({ allowPrompted: false }))).toBeUndefined();
  });

  it("respects the policy order, not a fixed preference", () => {
    const order: readonly StructuredStrategy[] = ["json-object", "json-schema-strict"];
    expect(selectStrategy(input({ caps: strictCaps, order }))).toBe("json-object");
    expect(selectStrategy(input({ caps: strictCaps, order: [] }))).toBeUndefined();
  });
});

describe("selectStrategy (override)", () => {
  it("honors a satisfiable override even when order prefers another", () => {
    expect(selectStrategy(input({ caps: strictCaps, override: "json-object" }))).toBe("json-object");
  });

  it("returns undefined for an unsatisfiable override instead of falling back", () => {
    expect(selectStrategy(input({ caps: baseCaps, override: "json-schema-strict" }))).toBeUndefined();
    expect(selectStrategy(input({ caps: strictCaps, schemaStrictOk: false, override: "json-schema-strict" }))).toBeUndefined();
  });

  it("override prompted needs allowPrompted", () => {
    expect(selectStrategy(input({ override: "prompted" }))).toBe("prompted");
    expect(selectStrategy(input({ override: "prompted", allowPrompted: false }))).toBeUndefined();
  });
});
