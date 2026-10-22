import { describe, expect, it } from "vitest";
import { fillTemplate, templateSlots, templateSources } from "./text-template.js";

describe("text templates", () => {
  it("finds numeric slots with optional digits, leaving `||` alone", () => {
    const slots = templateSlots("P {{$p | 1}} mW · {{ $a || $b }}");
    expect(slots.map((s) => [s.source, s.digits])).toEqual([
      ["$p", 1],
      ["$a || $b", undefined],
    ]);
  });

  it("reads quoted branches as text and exposes their conditions", () => {
    expect(templateSources("{{$ok > 0 ? 'passes' : 'fails'}} at {{$t * 2}}")).toEqual([
      "$ok > 0",
      "$t * 2",
    ]);
  });

  it("fills every slot and keeps plain braces and `$` in the output", () => {
    const out = fillTemplate("E{b} = {{$e}} ({{$e | 2}})", (s) => `$${String(s.digits ?? 0)}`);
    expect(out).toBe("E{b} = $0 ($2)");
    expect(fillTemplate("no slots", () => "x")).toBe("no slots");
  });
});
