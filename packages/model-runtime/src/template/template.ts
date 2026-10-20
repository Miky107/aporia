import { err, ok, type Result } from "../domain/either.js";
import type { PromptContract } from "../domain/contract.js";
import type { Sha256Hex, TaskId } from "../domain/ids.js";
import type { RequestMessage, SystemBlock } from "../domain/request.js";

export type TemplateVar = string | { readonly untrusted: string };
export type TemplateVars = Readonly<Record<string, TemplateVar>>;

export interface RenderedPrompt {
  readonly system: readonly SystemBlock[];
  readonly messages: readonly RequestMessage[];
}

export interface RegistryError { readonly taskId: TaskId; readonly message: string }

export interface PromptTemplate {
  readonly taskId: TaskId;
  readonly promptVersion: number;
  readonly templateHash: Sha256Hex;
  readonly placeholders: ReadonlySet<string>;
  /** O(output size): segments are compiled once. */
  render(vars: TemplateVars, encodeUntrusted: (text: string) => string): RenderedPrompt;
}

type Segment = { readonly lit: string } | { readonly slot: string };

/** Linear scanner for `{{name}}` slots (no regex, no backtracking). */
export function parseSegments(text: string): Result<readonly Segment[], string> {
  const segments: Segment[] = [];
  let pos = 0;
  while (pos < text.length) {
    const open = text.indexOf("{{", pos);
    if (open < 0) break;
    const close = text.indexOf("}}", open + 2);
    if (close < 0) return err(`unterminated placeholder at offset ${String(open)}`);
    const name = text.slice(open + 2, close).trim();
    if (name === "") return err(`empty placeholder at offset ${String(open)}`);
    if (open > pos) segments.push({ lit: text.slice(pos, open) });
    segments.push({ slot: name });
    pos = close + 2;
  }
  if (pos < text.length) segments.push({ lit: text.slice(pos) });
  return ok(segments);
}

type Encoder = (text: string) => string;

function renderSegments(segments: readonly Segment[], vars: TemplateVars, encode: Encoder): string {
  const parts = segments.map((s) => {
    if ("lit" in s) return s.lit;
    const v = vars[s.slot];
    if (v === undefined) return "";
    return typeof v === "string" ? v : encode(v.untrusted);
  });
  return parts.join("");
}

interface Compiled { readonly system: readonly Segment[]; readonly state?: readonly Segment[]; readonly user?: readonly Segment[] }

function compileSections(contract: PromptContract): Result<Compiled, string> {
  const { system, state, user } = contract.sections;
  const parsed = [parseSegments(system), state === undefined ? undefined : parseSegments(state), user === undefined ? undefined : parseSegments(user)];
  for (const p of parsed) if (p && !p.ok) return err(p.error);
  const value = (i: number): readonly Segment[] | undefined => {
    const p = parsed[i];
    return p?.ok ? p.value : undefined;
  };
  const [sys, st, us] = [value(0) ?? [], value(1), value(2)];
  return ok({ system: sys, ...(st ? { state: st } : {}), ...(us ? { user: us } : {}) });
}

export function compileTemplate(contract: PromptContract): Result<PromptTemplate, RegistryError> {
  const compiled = compileSections(contract);
  if (!compiled.ok) return err({ taskId: contract.taskId, message: compiled.error });
  const { system, state, user } = compiled.value;
  const placeholders = new Set([system, state ?? [], user ?? []].flatMap((segs) => segs.flatMap((s) => ("slot" in s ? [s.slot] : []))));
  return ok({
    taskId: contract.taskId,
    promptVersion: contract.promptVersion,
    templateHash: contract.templateHash,
    placeholders,
    render: (vars, encode) => ({
      system: [
        { text: renderSegments(system, vars, encode), cache: true },
        ...(state ? [{ text: renderSegments(state, vars, encode), cache: false }] : []),
      ],
      messages: user ? [{ role: "user", text: renderSegments(user, vars, encode) }] : [],
    }),
  });
}
