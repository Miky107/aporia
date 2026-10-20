import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { JsonValue } from "../domain/json.js";
import { createIncrementalJson, parsePattern, type ClosedValue } from "./incremental-json.js";

function feed(patterns: readonly string[], fragments: readonly string[]): { out: ClosedValue[]; broken: boolean } {
  const parser = createIncrementalJson(patterns);
  const out = fragments.flatMap((f) => [...parser.push(f)]);
  return { out, broken: parser.broken };
}

function splitAt(text: string, cuts: readonly number[]): string[] {
  const points = [...new Set(cuts.map((c) => c % (text.length + 1)))].sort((a, b) => a - b);
  const parts: string[] = [];
  let prev = 0;
  for (const p of [...points, text.length]) {
    parts.push(text.slice(prev, p));
    prev = p;
  }
  return parts;
}

const chars = (text: string): string[] => Array.from({ length: text.length }, (_, i) => text.charAt(i));
const escapeKey = (k: string): string => `/${k.split("~").join("~0").split("/").join("~1")}`;
const asMap = (out: readonly ClosedValue[]): Map<string, JsonValue> => new Map(out.map((c) => [c.pointer, c.value]));

function expectedChildren(root: JsonValue): Map<string, JsonValue> {
  if (Array.isArray(root)) return new Map((root as JsonValue[]).map((v, i) => [`/${String(i)}`, v]));
  const obj = root as Record<string, JsonValue>;
  return new Map(Object.keys(obj).map((k) => [escapeKey(k), obj[k] as JsonValue]));
}

const containerArb = fc.oneof(
  fc.array(fc.jsonValue(), { maxLength: 6 }),
  fc.dictionary(fc.string({ maxLength: 6 }), fc.jsonValue(), { maxKeys: 6 }),
);
const toText = (v: unknown, pretty: boolean): string => JSON.stringify(v, null, pretty ? 2 : undefined);
const parsed = (text: string): JsonValue => JSON.parse(text) as JsonValue;

describe("parsePattern", () => {
  it("handles root, wildcard and escaped segments", () => {
    expect(parsePattern("")).toEqual([]);
    expect(parsePattern("/a/*")).toEqual(["a", "*"]);
    expect(parsePattern("/a~1b/c~0d")).toEqual(["a/b", "c~d"]);
  });
});

describe("incremental json vs JSON.parse (property)", () => {
  it("emits every direct child of a random container for any fragmentation", () => {
    fc.assert(
      fc.property(containerArb, fc.boolean(), fc.array(fc.nat(2000), { maxLength: 12 }), (value, pretty, cuts) => {
        const text = toText(value, pretty);
        const truth = parsed(text);
        const { out, broken } = feed(["/*"], splitAt(text, cuts));
        expect(broken).toBe(false);
        expect(out).toHaveLength(expectedChildren(truth).size);
        expect(asMap(out)).toEqual(expectedChildren(truth));
      }),
      { numRuns: 200 },
    );
  });

  it("is identical under 1-character fragments", () => {
    fc.assert(
      fc.property(containerArb, fc.boolean(), (value, pretty) => {
        const text = toText(value, pretty);
        const whole = feed(["/*"], [text]);
        const single = feed(["/*"], chars(text));
        expect(single.broken).toBe(false);
        expect(single.out).toEqual(whole.out);
        expect(asMap(single.out)).toEqual(expectedChildren(parsed(text)));
      }),
      { numRuns: 200 },
    );
  });

  it("captures the whole root value under the root pattern", () => {
    fc.assert(
      fc.property(containerArb, fc.array(fc.nat(2000), { maxLength: 8 }), (value, cuts) => {
        const text = toText(value, false);
        const { out } = feed([""], splitAt(text, cuts));
        expect(out).toEqual([{ pointer: "", value: parsed(text) }]);
      }),
      { numRuns: 100 },
    );
  });

  it("captures grandchildren with nested wildcards", () => {
    const arb = fc.array(fc.array(fc.jsonValue(), { maxLength: 4 }), { maxLength: 4 });
    fc.assert(
      fc.property(arb, fc.array(fc.nat(500), { maxLength: 6 }), (value, cuts) => {
        const text = toText(value, false);
        const truth = parsed(text) as JsonValue[][];
        const expected = new Map(truth.flatMap((row, i) => row.map((v, j): [string, JsonValue] => [`/${String(i)}/${String(j)}`, v])));
        const { out } = feed(["/*/*"], splitAt(text, cuts));
        expect(asMap(out)).toEqual(expected);
        expect(out).toHaveLength(expected.size);
      }),
      { numRuns: 100 },
    );
  });
});

describe("incremental json behaviour", () => {
  it("emits a child only once it has closed, not before", () => {
    const parser = createIncrementalJson(["/items/*"]);
    expect(parser.push('{"items":[{"a":1')).toEqual([]);
    expect(parser.push("},{")).toEqual([{ pointer: "/items/0", value: { a: 1 } }]);
    expect(parser.push('"b":2}]}')).toEqual([{ pointer: "/items/1", value: { b: 2 } }]);
  });

  it("escapes pointer segments for keys containing ~ and /", () => {
    const { out } = feed(["/*"], ['{"a/b":1,"c~d":2,"e\\"f":3}']);
    expect(out.map((c) => c.pointer)).toEqual(["/a~1b", "/c~0d", '/e"f']);
  });

  it("matches literal pattern segments only", () => {
    const { out } = feed(["/keep/*"], ['{"drop":[1],"keep":[2,3]}']);
    expect(out).toEqual([
      { pointer: "/keep/0", value: 2 },
      { pointer: "/keep/1", value: 3 },
    ]);
  });

  it("decodes escaped keys when matching literal segments", () => {
    const { out } = feed(["/ab/*"], ['{"a\\u0062":[7]}']);
    expect(out).toEqual([{ pointer: "/ab/0", value: 7 }]);
  });

  it("skips prose before the first container", () => {
    const { out, broken } = feed(["/*"], ['Sure! here you go: [1,"two"]']);
    expect(broken).toBe(false);
    expect(out.map((c) => c.value)).toEqual([1, "two"]);
  });

  it("ignores trailing content after the root closes", () => {
    const { out, broken } = feed(["/*"], ["[1] and then [2] trailing"]);
    expect(broken).toBe(false);
    expect(out).toEqual([{ pointer: "/0", value: 1 }]);
  });

  it.each([
    ['{"a" 1}', "missing colon"],
    ["{a:1}", "unquoted key"],
    ["[1 2]", "missing comma"],
    ["[}", "mismatched close"],
    ["{]", "mismatched close object"],
    ["[@]", "bad scalar start"],
    ['{"a":1 "b":2}', "missing comma in object"],
  ])("flags %s as broken (%s)", (text) => {
    expect(feed(["/*"], [text]).broken).toBe(true);
  });

  it("stays broken and silent once broken", () => {
    const parser = createIncrementalJson(["/*"]);
    parser.push("[@");
    expect(parser.push("1,2]")).toEqual([]);
    expect(parser.broken).toBe(true);
  });

  it("does not emit a scalar subtree that fails to parse", () => {
    const { out, broken } = feed(["/*"], ["[tru,1]"]);
    expect(broken).toBe(false);
    expect(out).toEqual([{ pointer: "/1", value: 1 }]);
  });

});

describe("incremental json edge cases", () => {
  it("handles empty containers and whitespace", () => {
    expect(feed(["/*"], [" [ ] "]).out).toEqual([]);
    expect(feed(["/*"], [" { } "]).out).toEqual([]);
    expect(feed(["/*"], ["[ [ ] , { } ]"]).out.map((c) => c.value)).toEqual([[], {}]);
  });

  it("handles escapes and braces inside strings across fragment boundaries", () => {
    const text = '["a\\"}]b","\\\\",{"k":"]}"}]';
    const { out } = feed(["/*"], chars(text));
    expect(out.map((c) => c.value)).toEqual(['a"}]b', "\\", { k: "]}" }]);
  });

  it("emits nothing when no pattern is configured", () => {
    expect(feed([], ['{"a":[1,2]}']).out).toEqual([]);
  });

  it("emits numbers terminated by the container close", () => {
    expect(feed(["/*"], ["[-1.5e3,0]"]).out.map((c) => c.value)).toEqual([-1500, 0]);
  });

  it("returns a fresh result array per push", () => {
    const parser = createIncrementalJson(["/*"]);
    const first = parser.push("[1,");
    const second = parser.push("2]");
    expect(first).toEqual([{ pointer: "/0", value: 1 }]);
    expect(second).toEqual([{ pointer: "/1", value: 2 }]);
  });
});

describe("incremental json linear work", () => {
  const arrayText = (n: number): string => `[${Array.from({ length: n }, (_, i) => `{"k":${String(i)},"s":"v${String(i)}"}`).join(",")}]`;

  const timeMs = (text: string): number => {
    const parser = createIncrementalJson(["/*"]);
    const t0 = performance.now();
    for (const ch of text) parser.push(ch);
    return performance.now() - t0;
  };

  /**
   * An absolute bound rather than a small/large ratio: ratios of two timings are unstable when the
   * suite runs in parallel under turbo. Linear parsing measures about 1 microsecond per item (~35 ms
   * here); a quadratic re-scan of the buffer would cost minutes, so a 10 s bound is still decisive
   * even when the whole monorepo test suite runs in parallel under turbo.
   */
  it("parses 32k items fed 1 char at a time in linear time", () => {
    const text = arrayText(32_000);
    timeMs(arrayText(1_000)); // warm-up
    expect(timeMs(text)).toBeLessThan(10_000);
  });

  it("examines each byte once for one huge captured value fed 1 char at a time", () => {
    const text = `[${JSON.stringify("x".repeat(200_000))}]`;
    const parser = createIncrementalJson(["/*"]);
    const emitted: ClosedValue[] = [];
    const t0 = performance.now();
    for (const ch of text) emitted.push(...parser.push(ch));
    expect(performance.now() - t0).toBeLessThan(5_000);
    expect(emitted).toHaveLength(1);
    expect((emitted[0]?.value as string).length).toBe(200_000);
  });

  it("emits the same results when the same stream is chunked at 1 vs 64 chars", () => {
    const text = arrayText(500);
    const chunks = text.match(/[\s\S]{1,64}/g) ?? [];
    expect(feed(["/*"], chunks).out).toEqual(feed(["/*"], chars(text)).out);
  });
});
