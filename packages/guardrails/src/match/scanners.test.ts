import { describe, expect, it } from "vitest";
import { ibanValid, luhnValid, nationalIdValid } from "./checksums.js";
import { extractFirstObject } from "./json-extract.js";
import { detectLang } from "./lang-detect.js";
import { candidatesOf, createNumberScanner } from "./numbers.js";
import { redactPii, scanPii, type PiiKind } from "./pii-scanner.js";

const ALL = new Set<PiiKind>(["email", "phone", "national_id", "iban", "card", "url_query"]);

describe("checksums", () => {
  it("validates Luhn, DNI/NIE and IBAN", () => {
    expect(luhnValid("4111111111111111")).toBe(true);
    expect(luhnValid("4111111111111112")).toBe(false);
    expect(nationalIdValid("12345678Z")).toBe(true);
    expect(nationalIdValid("12345678A")).toBe(false);
    expect(nationalIdValid("X1234567L")).toBe(true);
    expect(ibanValid("ES9121000418450200051332")).toBe(true);
    expect(ibanValid("ES9121000418450200051333")).toBe(false);
  });
});

describe("PII scanner", () => {
  it.each([
    ["write to ana.perez@mail.com now", "email"],
    ["my id is 12345678Z.", "national_id"],
    ["call 612 345 678", "phone"],
    ["+34 612345678", "phone"],
    ["card 4111 1111 1111 1111", "card"],
    ["iban ES91 2100 0418 4502 0005 1332", "iban"],
    ["look at https://x.es/p?token=abc123", "url_query"],
  ])("detects %s", (text, kind) => {
    expect(scanPii(text, ALL).map((s) => s.kind)).toContain(kind);
  });

  it("leaves ordinary numbers and prose alone", () => {
    expect(scanPii("n = 12345, the sum of 1 to 100 is 5050 and 2024-10-19", ALL)).toEqual([]);
  });

  it("redacts and counts per kind", () => {
    const r = redactPii("a@b.co and 12345678Z", ALL);
    expect(r.text).not.toMatch(/a@b\.co|12345678Z/);
    expect(r.counts).toEqual({ email: 1, national_id: 1 });
  });

  it("honours the kind filter", () => {
    expect(scanPii("a@b.co", new Set<PiiKind>(["phone"]))).toEqual([]);
  });
});

describe("detectLang", () => {
  it("separates Spanish, English and unknown", () => {
    expect(detectLang("creo que la suma baja porque el término es más pequeño").lang).toBe("es");
    expect(detectLang("can you answer in English please, I don't get it").lang).toBe("en");
    expect(detectLang("n = 3").lang).toBe("unknown");
  });
});

describe("number scanner", () => {
  const read = (chunks: string[]): number[][] => {
    const out: number[][] = [];
    const s = createNumberScanner();
    for (const c of chunks) s.feed(c, (v) => out.push([...v]));
    s.end((v) => out.push([...v]));
    return out;
  };

  it("reads decimals, thousands and percentages, also split across chunks", () => {
    expect(candidatesOf("1.234", false)).toEqual(expect.arrayContaining([1.234, 1234]));
    expect(read(["is 0,", "33 and 7"]).map((c) => c[0])).toEqual([0.33, 7]);
    expect(read(["it is 33 % ok"])[0]).toContain(0.33);
    expect(read(["it is 33 times"])[0]).not.toContain(0.33);
  });

  it("caps pathological tokens", () => {
    expect(read(["9".repeat(5000)])).toEqual([]);
  });
});

describe("extractFirstObject", () => {
  it("finds the first balanced object, ignoring braces in strings", () => {
    const r = extractFirstObject('Sure: {"a": "}{", "b": {"c": 1}} and {"d":2}');
    expect(r && JSON.parse(r.json)).toEqual({ a: "}{", b: { c: 1 } });
  });

  it("returns undefined for unbalanced input", () => {
    expect(extractFirstObject('{"a": 1')).toBeUndefined();
    expect(extractFirstObject("no json")).toBeUndefined();
  });
});
