import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createThinkFilter } from "./think-tags.js";

/** Simple reference: scan char by char with explicit state, no buffering tricks. */
function reference(text: string): { visible: string; reasoning: number } {
  let visible = "";
  let reasoning = 0;
  let i = 0;
  let inside = false;
  while (i < text.length) {
    const tag = inside ? "</think>" : "<think>";
    if (text.startsWith(tag, i)) {
      i += tag.length;
      inside = !inside;
    } else {
      if (inside) reasoning += 1;
      else visible += text.charAt(i);
      i += 1;
    }
  }
  return { visible, reasoning };
}

function run(chunks: readonly string[]): { visible: string; reasoning: number } {
  const filter = createThinkFilter();
  let visible = "";
  let reasoning = 0;
  for (const c of chunks) {
    const r = filter.push(c);
    visible += r.visible;
    reasoning += r.reasoningChars;
  }
  const tail = filter.flush();
  return { visible: visible + tail.visible, reasoning: reasoning + tail.reasoningChars };
}

const piece = fc.constantFrom("<think>", "</think>", "<thi", "nk>", "</", "<", "a", "bc", " ", "x<y", "</thin");
const textArb = fc.array(piece, { maxLength: 20 }).map((p) => p.join(""));

function split(text: string, cuts: readonly number[]): string[] {
  const points = [...new Set(cuts.map((c) => c % (text.length + 1)))].sort((a, b) => a - b);
  const out: string[] = [];
  let prev = 0;
  for (const p of [...points, text.length]) {
    out.push(text.slice(prev, p));
    prev = p;
  }
  return out;
}

describe("think filter", () => {
  it("matches the reference for any chunking (property)", () => {
    fc.assert(
      fc.property(textArb, fc.array(fc.nat(100), { maxLength: 8 }), (text, cuts) => {
        expect(run(split(text, cuts))).toEqual(reference(text));
      }),
      { numRuns: 400 },
    );
  });

  it("is chunking-invariant down to single characters (property)", () => {
    fc.assert(
      fc.property(textArb, (text) => {
        expect(run(Array.from({ length: text.length }, (_, i) => text.charAt(i)))).toEqual(run([text]));
      }),
      { numRuns: 200 },
    );
  });

  it("strips a simple think block and counts its characters", () => {
    expect(run(["a<think>reason</think>b"])).toEqual({ visible: "ab", reasoning: 6 });
  });

  it("handles tags split across chunks", () => {
    expect(run(["a<thi", "nk>rea", "son</thi", "nk>b"])).toEqual({ visible: "ab", reasoning: 6 });
  });

  it("holds a partial tag back until it resolves", () => {
    const f = createThinkFilter();
    expect(f.push("hello <thi")).toEqual({ visible: "hello ", reasoningChars: 0 });
    expect(f.push("s")).toEqual({ visible: "<this", reasoningChars: 0 });
  });

  it("treats an unterminated think as reasoning on flush", () => {
    const f = createThinkFilter();
    expect(f.push("<think>abc</thi")).toEqual({ visible: "", reasoningChars: 3 });
    expect(f.flush()).toEqual({ visible: "", reasoningChars: 5 });
  });

  it("flush releases a held partial open tag as visible text", () => {
    const f = createThinkFilter();
    expect(f.push("ok<thi").visible).toBe("ok");
    expect(f.flush()).toEqual({ visible: "<thi", reasoningChars: 0 });
    expect(f.flush()).toEqual({ visible: "", reasoningChars: 0 });
  });
});
