import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { makeContract } from "../registry/test-fixtures.js";
import { compileTemplate, parseSegments, type PromptTemplate } from "./template.js";

const encode = (t: string): string => `<<${t}>>`;

function compile(sections: {
  prefix?: string;
  system: string;
  stable?: string;
  state?: string;
  user?: string;
}): PromptTemplate {
  const r = compileTemplate(makeContract({ sections }));
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}

describe("parseSegments", () => {
  it("splits literals and slots, trimming slot names", () => {
    expect(parseSegments("a {{ x }} b{{y}}")).toEqual({
      ok: true,
      value: [{ lit: "a " }, { slot: "x" }, { lit: " b" }, { slot: "y" }],
    });
  });

  it("returns a single literal when there are no slots", () => {
    expect(parseSegments("plain")).toEqual({ ok: true, value: [{ lit: "plain" }] });
    expect(parseSegments("")).toEqual({ ok: true, value: [] });
  });

  it("reports unterminated and empty placeholders with offsets", () => {
    expect(parseSegments("ab {{x")).toEqual({
      ok: false,
      error: "unterminated placeholder at offset 3",
    });
    expect(parseSegments("{{  }}")).toEqual({ ok: false, error: "empty placeholder at offset 0" });
  });

  it("is linear on adversarial input (many opens without closes)", () => {
    const t0 = performance.now();
    expect(parseSegments("{{".repeat(20_000)).ok).toBe(false);
    expect(performance.now() - t0).toBeLessThan(2_000);
  });

  it("round-trips literals joined with slots (property)", () => {
    const lit = fc
      .string()
      .filter(
        (s) => !s.includes("{{") && !s.includes("}}") && !s.endsWith("{") && !s.startsWith("}"),
      );
    const name = fc.stringMatching(/^[a-z]{1,5}$/);
    fc.assert(
      fc.property(fc.array(fc.tuple(lit, name), { maxLength: 6 }), (pairs) => {
        const text = pairs.map(([l, n]) => `${l}{{${n}}}`).join("");
        const r = parseSegments(text);
        expect(r.ok).toBe(true);
        if (r.ok)
          expect(
            r.value.filter((s) => "slot" in s).map((s) => ("slot" in s ? s.slot : "")),
          ).toEqual(pairs.map(([, n]) => n));
      }),
    );
  });
});

describe("compileTemplate", () => {
  it("surfaces contract metadata and placeholders from every section", () => {
    const t = compile({ system: "S {{a}}", state: "T {{b}}", user: "U {{a}} {{c}}" });
    expect(t.taskId).toBe("t.one");
    expect(t.promptVersion).toBe(1);
    expect(t.templateHash).toBe("h");
    expect([...t.placeholders].sort()).toEqual(["a", "b", "c"]);
  });

  it.each(["system", "state", "user"] as const)(
    "returns a registry error for a bad %s section",
    (section) => {
      const sections = { system: "ok", state: "ok", user: "ok", [section]: "{{broken" };
      const r = compileTemplate(makeContract({ sections }));
      expect(r).toEqual({
        ok: false,
        error: { taskId: "t.one", message: "unterminated placeholder at offset 0" },
      });
    },
  );

  it("renders each section into its layer, and the user section as a message", () => {
    const t = compile({ system: "S {{a}}", state: "T {{b}}", user: "U {{a}}" });
    const out = t.render({ a: "1", b: "2" }, encode);
    expect(out.layers).toEqual({ instructions: "S 1", state: "T 2" });
    expect(out.messages).toEqual([{ role: "user", text: "U 1" }]);
  });

  it("renders prefix and stable layers when the contract declares them", () => {
    const out = compile({
      prefix: "P {{a}}",
      system: "S",
      stable: "C {{a}}",
      state: "D",
      user: "U",
    }).render({ a: "1" }, encode);
    expect(out.layers).toEqual({ prefix: "P 1", instructions: "S", stable: "C 1", state: "D" });
  });

  it("omits state and user when the contract has none", () => {
    const out = compile({ system: "only" }).render({}, encode);
    expect(out.layers).toEqual({ instructions: "only" });
    expect(out.messages).toEqual([]);
  });

  it("encodes untrusted values and leaves trusted ones raw", () => {
    const out = compile({ system: "{{t}} {{u}}" }).render(
      { t: "<b>", u: { untrusted: "<i>" } },
      encode,
    );
    expect(out.layers.instructions).toBe("<b> <<<i>>>");
  });

  it("renders missing variables as empty strings", () => {
    expect(compile({ system: "[{{nope}}]" }).render({}, encode).layers.instructions).toBe("[]");
  });

  it("does not re-expand placeholders found inside values", () => {
    const out = compile({ system: "{{a}}" }).render({ a: "{{b}}", b: "X" }, encode);
    expect(out.layers.instructions).toBe("{{b}}");
  });

  it("is deterministic across renders", () => {
    const t = compile({ system: "x {{a}}" });
    expect(t.render({ a: "1" }, encode)).toEqual(t.render({ a: "1" }, encode));
  });
});
