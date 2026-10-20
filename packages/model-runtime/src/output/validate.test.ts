import { describe, expect, it } from "vitest";
import { z } from "zod";
import { formatIssues, parseLenientJson, validateOutput } from "./validate.js";

const schema = z.object({ a: z.number(), b: z.string().optional() });

describe("parseLenientJson", () => {
  it("parses plain JSON", () => {
    expect(parseLenientJson('  {"a":1} ')).toEqual({ ok: true, value: { a: 1 } });
  });

  it("strips code fences, with or without a language tag", () => {
    expect(parseLenientJson('```json\n{"a":1}\n```')).toEqual({ ok: true, value: { a: 1 } });
    expect(parseLenientJson('```\n[1,2]\n```')).toEqual({ ok: true, value: [1, 2] });
  });

  it("extracts an object surrounded by prose", () => {
    expect(parseLenientJson('Here it is: {"a":2} hope that helps')).toEqual({ ok: true, value: { a: 2 } });
  });

  it("extracts an array surrounded by prose", () => {
    expect(parseLenientJson("result [1,2,3] done")).toEqual({ ok: true, value: [1, 2, 3] });
  });

  it("fails on text without any JSON", () => {
    const r = parseLenientJson("no json here");
    expect(r.ok).toBe(false);
  });

  it("fails on an unterminated fence and truncated JSON", () => {
    expect(parseLenientJson('```json\n{"a":1').ok).toBe(false);
    expect(parseLenientJson('{"a":').ok).toBe(false);
  });

  it("falls back to the raw text when the fence has no newline", () => {
    expect(parseLenientJson("```{}```").ok).toBe(true);
  });
});

describe("formatIssues", () => {
  it("renders paths, using (root) for the empty path", () => {
    const r = z.object({ a: z.object({ c: z.number() }) }).safeParse({ a: { c: "x" } });
    const rootErr = z.string().safeParse(1);
    expect(r.success).toBe(false);
    if (!r.success) expect(formatIssues(r.error, 10)[0]).toMatch(/^a\.c: /);
    if (!rootErr.success) expect(formatIssues(rootErr.error, 10)[0]).toMatch(/^\(root\): /);
  });

  it("caps the number of issues", () => {
    const r = z.object({ a: z.number(), b: z.number(), c: z.number() }).safeParse({});
    if (!r.success) {
      expect(formatIssues(r.error, 2)).toHaveLength(2);
      expect(formatIssues(r.error, 0)).toEqual([]);
    }
  });
});

describe("validateOutput", () => {
  it("returns the parsed, schema-checked data", () => {
    expect(validateOutput(schema, '```json\n{"a":1}\n```', 5)).toEqual({ ok: true, value: { a: 1 } });
  });

  it("reports unparsable input as a root issue", () => {
    const r = validateOutput(schema, "nope", 5);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error[0]).toMatch(/^\(root\): not valid JSON/);
  });

  it("reports schema violations and never echoes the rejected value", () => {
    const r = validateOutput(schema, '{"a":"SECRET"}', 5);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error[0]).toMatch(/^a: /);
      expect(r.error.join("\n")).not.toContain("SECRET");
    }
  });
});
