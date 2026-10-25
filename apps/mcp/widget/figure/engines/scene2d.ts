// The 2D adapter: a thin layer over scene-runtime's live instance that paints its SVG into the DOM once and then applies
// only the patches each update returns. Every type comes from the runtime; this file adds the DOM and nothing else.
import {
  createSceneInstance,
  preloadRenderers,
  type RenderOptions,
  type SceneInstance,
} from "@aporia/scene-runtime";
import type { Localization } from "../../../src/shared/types.js";
import { isRecord, listAt, str } from "../../shared/read.js";
import { applyDomPatch, toDom } from "./svg-dom.js";

type Numbers = Readonly<Record<string, number>>;

export interface Scene2dOptions {
  readonly localization: Localization;
  /** Layout size in CSS pixels: the runtime lays text and ticks out for the size it is shown at. */
  readonly width: number;
  readonly height: number;
  readonly reducedMotion: boolean;
  readonly params?: Numbers;
  readonly revealed?: readonly string[];
}

/** A painted scene. `instance` changes only on `resize`, which lays the scene out again. */
export interface Scene2d {
  adopt?(host: Element): void;
  readonly instance: SceneInstance;
  /** The painted `<svg>` (replaced only when a patch replaces the root). */
  readonly root: Node;
  setParams(partial: Numbers): void;
  reveal(stages: readonly string[]): void;
  resize(width: number, height: number): void;
  dispose(): void;
}

/** Distinct primitive types of a spec, to preload their renderers. O(primitives). */
export function primitiveTypes(spec: unknown): string[] {
  const types = listAt(spec, "primitives").flatMap((p) => {
    const type = isRecord(p) ? str(p["type"]) : undefined;
    return type === undefined ? [] : [type];
  });
  return [...new Set(types)];
}

/** Loads the renderers a spec needs; the instance is created after, so it never degrades for a missing chunk. */
export const loadScene2d = (spec: unknown): Promise<void> => preloadRenderers(primitiveTypes(spec));

/**
 * The runtime's options for these settings: the person's locale and translations go to the runtime's catalog, and a
 * staged figure masks its derived values until the prediction is revealed. O(1).
 */
export function renderOptions(o: Scene2dOptions): RenderOptions {
  return {
    locale: o.localization.locale,
    ...(o.localization.messages ? { messages: o.localization.messages } : {}),
    width: o.width,
    height: o.height,
    reducedMotion: o.reducedMotion,
    ...(o.params ? { params: o.params } : {}),
    ...(o.revealed ? { revealed: o.revealed, maskDerived: true } : {}),
  };
}

/**
 * Paints `spec` into `host` (renderers must be loaded, see `loadScene2d`). Updates cost what the runtime's patch
 * costs: O(affected nodes). A resize rebuilds the instance with the current params and stages, O(primitives + samples).
 */
export function paintScene2d(host: Element, spec: unknown, options: Scene2dOptions): Scene2d {
  let destination = host;
  let settings = options;
  let instance = createSceneInstance(spec, renderOptions(settings));
  let root: Node = toDom(instance.tree, host.ownerDocument);
  host.replaceChildren(root);
  const apply = (ops: Parameters<typeof applyDomPatch>[1]): void => {
    root = applyDomPatch(root, ops);
  };
  return {
    adopt: (next) => {
      destination = next;
      destination.replaceChildren(root);
    },
    get instance() {
      return instance;
    },
    get root() {
      return root;
    },
    setParams: (partial) => {
      apply(instance.setParams(partial));
    },
    reveal: (stages) => {
      settings = { ...settings, revealed: stages };
      apply(instance.reveal(stages));
    },
    resize: (width, height) => {
      if (width === settings.width && height === settings.height) return;
      settings = { ...settings, width, height, params: instance.params };
      instance.dispose();
      instance = createSceneInstance(spec, renderOptions(settings));
      root = toDom(instance.tree, host.ownerDocument);
      destination.replaceChildren(root);
    },
    dispose: () => {
      instance.dispose();
    },
  };
}
