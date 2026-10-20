import type { z } from "zod";
import { err, ok, type Result } from "../domain/either.js";

function stripFence(text: string): string {
  if (!text.startsWith("```")) return text;
  const firstNewline = text.indexOf("\n");
  const end = text.lastIndexOf("```");
  return firstNewline < 0 || end <= firstNewline ? text : text.slice(firstNewline + 1, end).trim();
}

function braceSlice(text: string): string {
  const starts = [text.indexOf("{"), text.indexOf("[")].filter((n) => n >= 0);
  const start = Math.min(...starts);
  const end = Math.max(text.lastIndexOf("}"), text.lastIndexOf("]"));
  return starts.length > 0 && end > start ? text.slice(start, end + 1) : text;
}

function tryParse(text: string): Result<unknown, string> {
  try {
    return ok(JSON.parse(text));
  } catch (e) {
    return err(e instanceof Error ? e.message : "invalid JSON");
  }
}

/** One `JSON.parse` of the whole buffer; tolerates code fences and prose around the object. */
export function parseLenientJson(text: string): Result<unknown, string> {
  const trimmed = text.trim();
  const direct = tryParse(trimmed);
  if (direct.ok) return direct;
  return tryParse(braceSlice(stripFence(trimmed)));
}

export function formatIssues(error: z.ZodError, maxIssues: number): readonly string[] {
  return error.issues.slice(0, maxIssues).map((issue) => {
    const path = issue.path.map(String).join(".");
    return `${path === "" ? "(root)" : path}: ${issue.message}`;
  });
}

/** Always validates against the task's Zod schema, even when the provider enforced one natively. */
export function validateOutput<O>(schema: z.ZodType<O>, text: string, maxIssues: number): Result<O, readonly string[]> {
  const parsed = parseLenientJson(text);
  if (!parsed.ok) return err([`(root): not valid JSON (${parsed.error})`]);
  const checked = schema.safeParse(parsed.value);
  return checked.success ? ok(checked.data) : err(formatIssues(checked.error, maxIssues));
}
