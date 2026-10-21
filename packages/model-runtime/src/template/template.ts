import { err, ok, type Result } from "../domain/either.js";
import type { PromptContract } from "../domain/contract.js";
import type { Sha256Hex, TaskId } from "../domain/ids.js";
import type { RequestMessage } from "../domain/request.js";

export type TemplateVar = string | { readonly untrusted: string };
export type TemplateVars = Readonly<Record<string, TemplateVar>>;

/** Rendered sections, stable to volatile. `layeredSystem` decides which of them are cache breakpoints. */
export interface PromptLayers {
  readonly prefix?: string;
  readonly instructions: string;
  readonly stable?: string;
  readonly state?: string;
}

export interface RenderedPrompt {
  readonly layers: PromptLayers;
  readonly messages: readonly RequestMessage[];
}

export interface RegistryError {
  readonly taskId: TaskId;
  readonly message: string;
}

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

const SECTION_NAMES = ["prefix", "system", "stable", "state", "user"] as const;
type SectionName = (typeof SECTION_NAMES)[number];
type Compiled = Partial<Record<SectionName, readonly Segment[]>>;

/** Each present section is parsed once; the first malformed one fails the whole template. */
function compileSections(sections: PromptContract["sections"]): Result<Compiled, string> {
  const out: Compiled = {};
  for (const name of SECTION_NAMES) {
    const text = sections[name];
    if (text === undefined) continue;
    const parsed = parseSegments(text);
    if (!parsed.ok) return err(parsed.error);
    out[name] = parsed.value;
  }
  return ok(out);
}

function renderPrompt(sections: Compiled, vars: TemplateVars, encode: Encoder): RenderedPrompt {
  const text = (name: SectionName): string | undefined => {
    const segments = sections[name];
    return segments === undefined ? undefined : renderSegments(segments, vars, encode);
  };
  const prefix = text("prefix");
  const stable = text("stable");
  const state = text("state");
  const user = text("user");
  return {
    layers: {
      ...(prefix === undefined ? {} : { prefix }),
      instructions: text("system") ?? "",
      ...(stable === undefined ? {} : { stable }),
      ...(state === undefined ? {} : { state }),
    },
    messages: user === undefined ? [] : [{ role: "user", text: user }],
  };
}

export function compileTemplate(contract: PromptContract): Result<PromptTemplate, RegistryError> {
  const compiled = compileSections(contract.sections);
  if (!compiled.ok) return err({ taskId: contract.taskId, message: compiled.error });
  const sections = compiled.value;
  const placeholders = new Set(
    SECTION_NAMES.flatMap((name) =>
      (sections[name] ?? []).flatMap((s) => ("slot" in s ? [s.slot] : [])),
    ),
  );
  return ok({
    taskId: contract.taskId,
    promptVersion: contract.promptVersion,
    templateHash: contract.templateHash,
    placeholders,
    render: (vars, encode) => renderPrompt(sections, vars, encode),
  });
}
