import { describe, expect, it } from "vitest";
import type { ModelRequest, OutputSpec, StructuredStrategy } from "../../domain/request.js";
import { FAMILIES, providerOptionsOf, sdkReasoningOf } from "./families.js";
import { jsonSourceOf, toCallOptions } from "./request-map.js";
import { SCHEMA, makeRequest } from "./test-fixtures.js";

const signal = new AbortController().signal;
const json = (strategy: StructuredStrategy): OutputSpec => ({
  kind: "json",
  strategy,
  name: "Out",
  schema: SCHEMA,
});
const fam = (name: string): (typeof FAMILIES)[string] => {
  const f = FAMILIES[name];
  if (!f) throw new Error(`no family ${name}`);
  return f;
};

const STRATEGIES: readonly (readonly [StructuredStrategy, "text" | "tool"])[] = [
  ["json-schema-strict", "text"],
  ["json-schema", "text"],
  ["json-object", "text"],
  ["prompted", "text"],
  ["forced-tool", "tool"],
];

describe("toCallOptions output strategy table", () => {
  it("text output asks for text and has no tools", () => {
    const o = toCallOptions(makeRequest(), fam("openai"), "openai", signal);
    expect(o.responseFormat).toEqual({ type: "text" });
    expect(o.tools).toBeUndefined();
  });

  it.each(["json-schema-strict", "json-schema"] as const)(
    "%s -> responseFormat json with schema",
    (s) => {
      const o = toCallOptions(makeRequest({ output: json(s) }), fam("openai"), "openai", signal);
      expect(o.responseFormat).toEqual({ type: "json", name: "Out", schema: SCHEMA });
      expect(o.tools).toBeUndefined();
    },
  );

  it("json-object -> bare json responseFormat", () => {
    const o = toCallOptions(
      makeRequest({ output: json("json-object") }),
      fam("openai"),
      "openai",
      signal,
    );
    expect(o.responseFormat).toEqual({ type: "json" });
  });

  it("prompted -> no responseFormat, no tools", () => {
    const o = toCallOptions(
      makeRequest({ output: json("prompted") }),
      fam("openai"),
      "openai",
      signal,
    );
    expect(o.responseFormat).toBeUndefined();
    expect(o.tools).toBeUndefined();
    expect(o.toolChoice).toBeUndefined();
  });

  it("forced-tool -> one strict function tool and a tool choice", () => {
    const o = toCallOptions(
      makeRequest({ output: json("forced-tool") }),
      fam("openai"),
      "openai",
      signal,
    );
    expect(o.tools).toEqual([{ type: "function", name: "Out", inputSchema: SCHEMA, strict: true }]);
    expect(o.toolChoice).toEqual({ type: "tool", toolName: "Out" });
    expect(o.responseFormat).toBeUndefined();
  });

  it.each(STRATEGIES)("jsonSourceOf(%s) = %s", (strategy, source) => {
    expect(jsonSourceOf(json(strategy))).toBe(source);
  });

  it("jsonSourceOf(text) = none", () => {
    expect(jsonSourceOf({ kind: "text" })).toBe("none");
  });
});

const promptRequest = (): ModelRequest =>
  makeRequest({
    system: [
      { text: "stable", cache: true },
      { text: "volatile", cache: false },
    ],
    messages: [
      { role: "user", text: "q" },
      { role: "assistant", text: "a" },
    ],
    temperature: 0.2,
    seed: 7,
  });

describe("toCallOptions prompt and scalars", () => {
  const req = promptRequest();

  it("maps messages, scalars and the abort signal", () => {
    const o = toCallOptions(req, fam("openai"), "openai", signal);
    expect(o.prompt.map((m) => m.role)).toEqual(["system", "system", "user", "assistant"]);
    expect(o.prompt[2]).toEqual({ role: "user", content: [{ type: "text", text: "q" }] });
    expect(o).toMatchObject({
      maxOutputTokens: 100,
      temperature: 0.2,
      seed: 7,
      abortSignal: signal,
    });
  });

  it("omits temperature and seed when undefined", () => {
    const o = toCallOptions(makeRequest(), fam("openai"), "openai", signal);
    expect("temperature" in o).toBe(false);
    expect("seed" in o).toBe(false);
  });

  it("caps explicit markers at the family breakpoint budget, keeping the earliest stable blocks", () => {
    const blocks = Array.from({ length: 6 }, (_, i) => ({
      text: `layer ${String(i)}`,
      cache: true,
    }));
    const o = toCallOptions(makeRequest({ system: blocks }), fam("anthropic"), "anthropic", signal);
    const marked = o.prompt.slice(0, blocks.length).map((m) => m.providerOptions !== undefined);
    expect(marked).toEqual([true, true, true, true, false, false]);
  });

  it("never marks a volatile block, even inside the budget", () => {
    const o = toCallOptions(
      makeRequest({
        system: [
          { text: "a", cache: false },
          { text: "b", cache: true },
        ],
      }),
      fam("anthropic"),
      "anthropic",
      signal,
    );
    expect(o.prompt.slice(0, 2).map((m) => m.providerOptions !== undefined)).toEqual([false, true]);
  });
});

describe("toCallOptions cache markers", () => {
  it("puts cache markers on cacheable system blocks for anthropic only", () => {
    const req = promptRequest();
    const a = toCallOptions(req, fam("anthropic"), "anthropic", signal);
    expect(a.prompt[0]?.providerOptions).toEqual({
      anthropic: { cacheControl: { type: "ephemeral" } },
    });
    expect(a.prompt[1]?.providerOptions).toBeUndefined();
    for (const name of ["openai", "google", "openai-compatible"]) {
      const o = toCallOptions(req, fam(name), name, signal);
      expect(o.prompt.every((m) => m.providerOptions === undefined)).toBe(true);
    }
  });
});

describe("toCallOptions reasoning", () => {
  it.each(["anthropic", "openai", "google"])(
    "%s: reasoning off -> reasoning:'none' and no providerOptions",
    (name) => {
      const o = toCallOptions(makeRequest({ reasoning: "off" }), fam(name), name, signal);
      expect(o.reasoning).toBe("none");
      expect(o.providerOptions).toBeUndefined();
    },
  );

  it("sdk families map low/default levels", () => {
    expect(
      toCallOptions(makeRequest({ reasoning: "low" }), fam("openai"), "openai", signal).reasoning,
    ).toBe("low");
    expect(
      toCallOptions(makeRequest({ reasoning: "default" }), fam("openai"), "openai", signal)
        .reasoning,
    ).toBe("provider-default");
  });

  it("openai-compatible: off -> sdk reasoning 'none' (sent as reasoning_effort), no vendor body flag", () => {
    const o = toCallOptions(
      makeRequest({ reasoning: "off" }),
      fam("openai-compatible"),
      "ollama",
      signal,
    );
    expect(o.reasoning).toBe("none");
    expect(o.providerOptions).toBeUndefined();
  });

  it("openai-compatible: low/default map like the sdk families", () => {
    expect(
      toCallOptions(makeRequest({ reasoning: "low" }), fam("openai-compatible"), "ollama", signal)
        .reasoning,
    ).toBe("low");
    expect(
      toCallOptions(
        makeRequest({ reasoning: "default" }),
        fam("openai-compatible"),
        "ollama",
        signal,
      ).reasoning,
    ).toBe("provider-default");
  });

  it("family helpers are consistent", () => {
    const bodyFlag = {
      name: "x",
      cacheMarker: undefined,
      cacheBreakpoints: 0,
      reasoningOff: { think: false },
      sdkReasoning: false,
    } as const;
    expect(sdkReasoningOf(bodyFlag, "off")).toBeUndefined();
    expect(providerOptionsOf(bodyFlag, "x", "off")).toEqual({ x: { think: false } });
    expect(providerOptionsOf(bodyFlag, "x", "low")).toBeUndefined();
    expect(providerOptionsOf(fam("openai"), "openai", "off")).toBeUndefined();
  });
});
