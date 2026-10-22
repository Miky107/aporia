import { describe, expect, it } from "vitest";
import { evaluateOrThrow, parseOrThrow } from "@aporia/core";
import { createLocale } from "../i18n/locale.js";
import type { Props } from "./read.js";
import { fillText, resolveDynamicProps, resolveToneWhen } from "./dynamic.js";

const params: Record<string, number> = { p: 7.5, g: 200, er: 10.0812, n: 3 };
const evalExpr = (source: string): number => evaluateOrThrow(parseOrThrow(source), { params });
const ctx = { evalExpr, locale: createLocale("es") };

describe("resolveToneWhen", () => {
  it("picks then, else or the primitive's own tone", () => {
    expect(resolveToneWhen({ when: "$n > 2", then: "tension" }, evalExpr, "accent")).toBe(
      "tension",
    );
    expect(
      resolveToneWhen({ when: "$n > 5", then: "tension", else: "muted" }, evalExpr, "accent"),
    ).toBe("muted");
    expect(resolveToneWhen({ when: "$n > 5", then: "tension" }, evalExpr, "accent")).toBe("accent");
    expect(
      resolveToneWhen({ when: "$zz > 1", then: "tension" }, evalExpr, undefined),
    ).toBeUndefined();
  });
});

describe("fillText", () => {
  it("formats numeric slots in the reader's locale and picks text branches", () => {
    expect(fillText("P {{$p | 1}} mW · g {{$g}} nm", ctx)).toBe("P 7,5 mW · g 200 nm");
    expect(fillText("ER {{$er | 2}} dB", ctx)).toBe("ER 10,08 dB");
    expect(fillText("{{$n > 2 && $p < 8 ? 'pasa' : 'falla'}}", ctx)).toBe("pasa");
    expect(fillText("{{$nope}} sin {{", ctx)).toBe("? sin {{");
  });
});

describe("resolveDynamicProps", () => {
  it("returns the same props when nothing is dynamic", () => {
    const props: Props = { type: "point", id: "a", label: "plain", items: [{ text: "x" }] };
    expect(resolveDynamicProps(props, ctx)).toBe(props);
  });

  it("resolves toneWhen into tone and fills nested templates, leaving code alone", () => {
    const props: Props = {
      type: "callouts",
      id: "c",
      tone: "accent",
      toneWhen: { when: "$n > 2", then: "tension" },
      items: [{ label: "n = {{$n}}", sub: "fixed" }],
      code: "{{$n}}",
    };
    const out = resolveDynamicProps(props, ctx);
    expect(out["tone"]).toBe("tension");
    expect(out["toneWhen"]).toBeUndefined();
    expect(out["items"]).toEqual([{ label: "n = 3", sub: "fixed" }]);
    expect(out["code"]).toBe("{{$n}}");
  });
});
