export type Json = Record<string, unknown>;
export interface IdeaCase {
  id: string;
  title: string;
  source: string;
  representation: string;
  spec: Json;
  after?: Record<string, number>;
  states?: Record<string, Record<string, number>>;
}
export const question = (text: string): Json => ({ text, expects: { kind: "choice_free" } });
export const model = (params: Json = {}): Json => ({ kind: "custom", params, checks: [] });
export const param = (init: number, min: number, max: number, step = 0.01): Json => ({
  init,
  range: [min, max],
  step,
});
export const slider = (sets: string, label: string): Json => ({ kind: "slider", sets, label });
export const axes = (x: number[], y: number[], xlabel: string, ylabel: string): Json => ({
  type: "axes",
  id: "ax",
  x: { range: x, label: xlabel },
  y: { range: y, label: ylabel },
});
export const readout = (id: string, label: string, value: string, corner = "top-right"): Json => ({
  type: "label-readout",
  id,
  label,
  value,
  corner,
  revealAfter: "prediction",
});
export function graph(
  id: string,
  labels: string[],
  links?: [number, number][],
  staged = true,
): Json {
  return {
    type: "graph-nodes",
    id,
    layout: "layered",
    ...(staged ? { step: "$stage" } : {}),
    nodes: labels.map((label, i) => ({
      id: `n${String(i)}`,
      label,
      ...(staged ? { stage: i } : {}),
    })),
    edges: (links ?? labels.slice(1).map((_, i) => [i, i + 1] as [number, number])).map(
      ([a, b]) => ({ from: `n${String(a)}`, to: `n${String(b)}`, directed: true }),
    ),
  };
}
export function processCase(
  meta: Pick<IdeaCase, "id" | "title" | "source">,
  labels: string[],
  links?: [number, number][],
): IdeaCase {
  return {
    ...meta,
    representation: "structure",
    spec: {
      model: model(),
      primitives: [graph("flow", labels, links, false)],
      question: question("¿Qué conexión revisarías primero y por qué?"),
    },
  };
}
export const object = (id: string, shape: string, material: string, props: Json): Json => ({
  id,
  shape,
  material,
  ...props,
});
export function spatial(
  meta: Pick<IdeaCase, "id" | "title" | "source">,
  objects: Json[],
  options: { parameter: string; init: number; max: number; capture: string; label: string },
): IdeaCase {
  const { parameter, init, max, capture } = options;
  return {
    ...meta,
    representation: "space",
    after: { [parameter]: max },
    spec: {
      model: model({ [parameter]: param(init, 0, max) }),
      primitives: [
        {
          type: "space3d",
          id: "world",
          pick: true,
          caption: "Modelo esquemático ilustrativo",
          camera: { orbit: true, fov: 40 },
          objects,
        },
      ],
      interaction: [
        {
          kind: "drag",
          sets: parameter,
          capture: `world.${capture}`,
          label: options.label,
        },
      ],
      question: question("¿Qué cambiará al desplazar la pieza resaltada?"),
    },
  };
}
