import type { SceneSpec } from "@aporia/core";
import { SceneSpecSchema } from "./catalog/index.js";
import { bindPrimitives, numericParams, resolveParams } from "./bindings/index.js";
import { createContext, type ContextInput } from "./context.js";
import { messageOf, NONE, tableProps, text, type Degradation } from "./degrade/index.js";
import { paintPrimitives, type LiveRegion, type Painted } from "./paint.js";
import type { Params } from "./model/index.js";
import type { Derived, RendererMap } from "./primitives/types.js";
import { PRIMITIVE_RENDERERS } from "./registry.js";
import { RenderError, type Props } from "./props/read.js";
import { rootSvg } from "./svg.js";
import { specProblems } from "./validate.js";
import { h, type VNode } from "./vdom/index.js";

export interface RenderOptions {
  /** Control values by param name; missing params default to the control's lower bound. */
  readonly params?: Readonly<Record<string, number>>;
  readonly width?: number;
  readonly height?: number;
  readonly reducedMotion?: boolean;
  /** Replaces or adds renderers by primitive type (tests, experiments). */
  readonly renderers?: RendererMap;
}

export interface RenderResult {
  readonly tree: VNode;
  /** Derived values by primitive id. */
  readonly derived: Readonly<Record<string, Derived>>;
  readonly a11yText: string;
  readonly degradation: Degradation;
  /** Readouts that assistive tech should announce when they change. */
  readonly live: readonly LiveRegion[];
}

interface Settings {
  readonly params: Readonly<Record<string, number>>;
  readonly width: number;
  readonly height: number;
  readonly reducedMotion: boolean;
  readonly renderers: RendererMap;
}

type ModelSpec = SceneSpec["model"];

const DEFAULT_WIDTH = 640;
const DEFAULT_HEIGHT = 400;
const TITLE = "Figura";
const LINE_CHARS = 64;

const settingsOf = (options: RenderOptions): Settings => ({
  params: options.params ?? {},
  width: options.width ?? DEFAULT_WIDTH,
  height: options.height ?? DEFAULT_HEIGHT,
  reducedMotion: options.reducedMotion ?? false,
  renderers: { ...PRIMITIVE_RENDERERS, ...options.renderers },
});

const contextInput = (model: ModelSpec, props: readonly Props[], params: Params, s: Settings): ContextInput => ({
  model,
  props,
  params,
  width: s.width,
  height: s.height,
  reducedMotion: s.reducedMotion,
});

const size = (s: Settings): { width: number; height: number } => ({ width: s.width, height: s.height });

function finish(painted: Painted, settings: Settings, degradation: Degradation, intro = ""): RenderResult {
  const a11yText = `${intro}${painted.sentences.join(". ")}.`.replace(/\.+$/, ".");
  const tree = rootSvg({ ...size(settings), a11yText, title: TITLE, children: painted.nodes });
  return { tree, derived: painted.derived, a11yText, degradation, live: painted.live };
}

function wrap(sentence: string): string[] {
  return sentence.split(" ").reduce<string[]>((lines, word) => {
    const last = lines.at(-1) ?? "";
    return last.length + word.length < LINE_CHARS && lines.length > 0
      ? [...lines.slice(0, -1), `${last} ${word}`.trim()]
      : [...lines, word];
  }, []);
}

/** Last rung: plain text lines; it cannot fail. */
function textRung(raw: unknown, reasons: readonly string[], settings: Settings): RenderResult {
  const a11yText = text(reasons, raw);
  const lines = wrap(a11yText).map((line, i) => h("text", { x: 16, y: 32 + i * 20, "font-size": 14, fill: "#141a21" }, [line]));
  return {
    tree: rootSvg({ ...size(settings), a11yText, title: TITLE, children: lines }),
    derived: {},
    a11yText,
    degradation: { rung: "text", reasons, replaced: [] },
    live: [],
  };
}

/** Rung 3: the sampled model as a table, or text when even that fails. */
function tableRung(model: ModelSpec | undefined, raw: unknown, reasons: readonly string[], settings: Settings): RenderResult {
  try {
    if (!model) throw new RenderError("el spec no tiene un modelo válido");
    const params = numericParams(settings.params);
    const props: readonly Props[] = [tableProps(model, params)];
    const ctx = createContext(contextInput(model, props, params, settings));
    const painted = paintPrimitives(ctx, settings.renderers, undefined);
    return finish(painted, settings, { rung: "table", reasons, replaced: [] }, "Tabla de valores del modelo. ");
  } catch (error) {
    return textRung(raw, [...reasons, messageOf(error)], settings);
  }
}

function paintScene(spec: SceneSpec, settings: Settings): RenderResult {
  const params = resolveParams(spec, settings.params);
  const props = bindPrimitives(spec, params);
  const ctx = createContext(contextInput(spec.model, props, params, settings));
  const painted = paintPrimitives(ctx, settings.renderers, spec.annotations);
  const degradation: Degradation =
    painted.replaced.length === 0
      ? NONE
      : { rung: "primitive", reasons: ["primitive could not be drawn"], replaced: painted.replaced };
  return finish(painted, settings, degradation);
}

function modelOf(raw: unknown): ModelSpec | undefined {
  const model = typeof raw === "object" && raw !== null && "model" in raw ? raw.model : undefined;
  const parsed = SceneSpecSchema.shape.model.safeParse(model);
  return parsed.success ? parsed.data : undefined;
}

/**
 * Renders a SceneSpec to a virtual SVG tree with its alt text and derived values.
 * Never throws: failures walk the ADR-028 ladder (primitive fallback, table, text) and report the rung used.
 */
export function renderScene(input: unknown, options: RenderOptions = {}): RenderResult {
  const settings = settingsOf(options);
  const parsed = SceneSpecSchema.safeParse(input);
  if (!parsed.success) {
    const reasons = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    return tableRung(modelOf(input), input, reasons, settings);
  }
  const spec = parsed.data;
  const problems = specProblems(spec);
  if (problems.length > 0) return tableRung(spec.model, spec, problems, settings);
  try {
    return paintScene(spec, settings);
  } catch (error) {
    return tableRung(spec.model, spec, [messageOf(error)], settings);
  }
}
