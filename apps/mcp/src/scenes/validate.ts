// The display gate the server applies before saving or showing a figure (docs/SCENES.md §7). Generic: it delegates to
// scene-runtime's displayProblems, which covers every primitive the runtime knows, and adds JSON paths for repair.
import { displayProblems } from "@aporia/scene-runtime";
import { pathOf } from "./json-path.js";

export interface SpecProblem {
  readonly code: string;
  readonly message: string;
  readonly path?: string;
}

/** Specs larger than this are refused before rendering (illustrations, code and sandboxes have their own limits). */
export const MAX_SPEC_BYTES = 200_000;

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** Every reason the spec must not be shown, each with the path it refers to when one can be found. */
export function validateSpec(spec: unknown): SpecProblem[] {
  if (!isObject(spec))
    return [
      { code: "invalid_spec", message: "the spec must be an object (a SceneSpec)", path: "$" },
    ];
  const size = JSON.stringify(spec).length;
  if (size > MAX_SPEC_BYTES)
    return [
      {
        code: "too_large",
        message: `the spec is ${String(size)} bytes; the maximum is ${String(MAX_SPEC_BYTES)}`,
        path: "$",
      },
    ];
  return displayProblems(spec).map((p) => {
    const path = pathOf(spec, p.message);
    return path === undefined
      ? { code: p.code, message: p.message }
      : { code: p.code, message: p.message, path };
  });
}

const lineOf = (p: SpecProblem): string => {
  if (p.path === undefined) return `- ${p.message} [${p.code}]`;
  const message = p.message.startsWith(`${p.path}: `)
    ? p.message.slice(p.path.length + 2)
    : p.message;
  return `- ${p.path}: ${message} [${p.code}]`;
};

/** The repair text the model reads: one line per problem, path first. */
export const problemsText = (problems: readonly SpecProblem[]): string =>
  problems.map(lineOf).join("\n");
