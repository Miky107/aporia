import type { SceneSpec } from "@aporia/core";
import { numericParams } from "../bindings/index.js";
import { createContext } from "../context.js";
import { messageOf, tableProps, text, type Degradation } from "../degrade/index.js";
import { paintPrimitives, type Painted } from "../paint.js";
import { RenderError, type Props } from "../props/read.js";
import { SceneSpecSchema } from "../catalog/index.js";
import { templateOf } from "../i18n/locale.js";
import { rootSvg } from "../svg.js";
import { h } from "../vdom/index.js";
import { TEXT_INK } from "../primitives/shared/tones.js";
import type { RenderResult, Settings } from "./settings.js";

type ModelSpec = SceneSpec["model"];

const LINE_CHARS = 64;

const size = (s: Settings): { width: number; height: number } => ({
  width: s.width,
  height: s.height,
});

/** Root svg, alt text and result for painted nodes. O(nodes). */
export function finish(
  painted: Painted,
  settings: Settings,
  degradation: Degradation,
  intro = "",
): RenderResult {
  const a11yText = `${intro}${painted.sentences.join(". ")}.`.replace(/\.+$/, ".");
  const tree = rootSvg({
    ...size(settings),
    a11yText,
    title: templateOf(settings.locale, "figure.title"),
    lang: settings.locale.tag,
    children: painted.nodes,
  });
  return {
    tree,
    derived: painted.derived,
    a11yText,
    degradation,
    live: painted.live,
    externals: [],
  };
}

function wrap(sentence: string): string[] {
  return sentence.split(" ").reduce<string[]>((lines, word) => {
    const last = lines.at(-1) ?? "";
    return last.length + word.length < LINE_CHARS && lines.length > 0
      ? [...lines.slice(0, -1), `${last} ${word}`.trim()]
      : [...lines, word];
  }, []);
}

/**
 * Last rung: a neutral line for the reader in place of the figure; it cannot fail. The reasons go to
 * `degradation.reasons` only, never to the drawing or the alt text. O(text).
 */
export function textRung(
  raw: unknown,
  reasons: readonly string[],
  settings: Settings,
): RenderResult {
  const a11yText = text(raw, settings.locale);
  const lines = wrap(templateOf(settings.locale, "figure.unavailable")).map((line, i) =>
    h("text", { x: 16, y: 32 + i * 20, "font-size": 14, fill: TEXT_INK }, [line]),
  );
  return {
    tree: rootSvg({
      ...size(settings),
      a11yText,
      title: templateOf(settings.locale, "figure.title"),
      lang: settings.locale.tag,
      children: lines,
    }),
    derived: {},
    a11yText,
    degradation: { rung: "text", reasons, replaced: [] },
    live: [],
    externals: [],
  };
}

/** Rung 3: the sampled model as a table, or text when even that fails. O(samples). */
export function tableRung(
  model: ModelSpec | undefined,
  raw: unknown,
  reasons: readonly string[],
  settings: Settings,
): RenderResult {
  try {
    if (!model) throw new RenderError("the spec has no valid model");
    const params = numericParams(settings.params);
    const props: readonly Props[] = [tableProps(model, params)];
    const ctx = createContext({
      model,
      props,
      params,
      width: settings.width,
      height: settings.height,
      reducedMotion: settings.reducedMotion,
      locale: settings.locale,
    });
    const painted = paintPrimitives(ctx, settings.renderers, undefined);
    return finish(
      painted,
      settings,
      { rung: "table", reasons, replaced: [] },
      `${templateOf(settings.locale, "figure.tableIntro")} `,
    );
  } catch (error) {
    return textRung(raw, [...reasons, messageOf(error)], settings);
  }
}

/** The model of an input that failed validation, when that part alone is valid. */
export function modelOf(raw: unknown): ModelSpec | undefined {
  const model = typeof raw === "object" && raw !== null && "model" in raw ? raw.model : undefined;
  const parsed = SceneSpecSchema.shape.model.safeParse(model);
  return parsed.success ? parsed.data : undefined;
}
