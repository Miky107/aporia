import { targetExists } from "@aporia/scene-runtime";
import type { FigureViewState } from "./types.js";
const object = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const params = (spec: unknown) => object(object(object(spec)["model"])["params"]);
export const readerOwned = (spec: unknown, key: string): boolean =>
  object(params(spec)[key])["owner"] !== "agent";
export const sameQuestion = (a: unknown, b: unknown): boolean =>
  JSON.stringify(object(a)["question"] ?? null) === JSON.stringify(object(b)["question"] ?? null);
export const compatibleParam = (a: unknown, b: unknown, key: string): boolean =>
  Object.hasOwn(params(b), key) &&
  JSON.stringify(params(a)[key]) === JSON.stringify(params(b)[key]);
export function compatibleReference(base: unknown, spec: unknown, ref: string): boolean {
  if (!targetExists(base, ref) || !targetExists(spec, ref)) return false;
  const id = ref.split(".")[0] ?? ref,
    previous = primitive(base, id),
    next = primitive(spec, id);
  if (previous["type"] !== next["type"]) return false;
  return next["type"] !== "sandbox" || ref === id || previous["code"] === next["code"];
}
/** Both saved versions and open widgets retain only compatible identities. */
export function compatibleView(
  view: FigureViewState,
  base: unknown,
  spec: unknown,
): FigureViewState {
  if (!sameQuestion(base, spec)) return {};
  return {
    ...(view.parameters
      ? {
          parameters: view.parameters.filter(
            (name) => compatibleParam(base, spec, name) && readerOwned(spec, name),
          ),
        }
      : {}),
    ...(view.selection
      ? { selection: view.selection.filter((ref) => compatibleReference(base, spec, ref)) }
      : {}),
    ...(view.cameras
      ? {
          cameras: Object.fromEntries(
            Object.entries(view.cameras).filter(([id]) => compatibleCamera(base, spec, id)),
          ),
        }
      : {}),
  };
}
function primitive(spec: unknown, id: string): Record<string, unknown> {
  const items = object(spec)["primitives"];
  return object(Array.isArray(items) ? items.find((p) => object(p)["id"] === id) : undefined);
}
function compatibleCamera(base: unknown, spec: unknown, ref: string): boolean {
  if (!compatibleReference(base, spec, ref)) return false;
  const [id = "", kind, view = "main"] = ref.split("."),
    previous = primitive(base, id),
    next = primitive(spec, id);
  if (next["type"] === "sandbox") return previous["code"] === next["code"];
  return kind !== "_camera" || cameraMode(previous, view) === cameraMode(next, view);
}
function cameraMode(primitive: Record<string, unknown>, id: string): unknown {
  const composition = object(primitive["composition"]),
    views = composition["viewports"];
  const view: unknown = Array.isArray(views)
    ? views.find((v) => object(v)["id"] === id)
    : undefined;
  if (view) return object(view)["mode"] ?? "2d";
  const nodes = composition["nodes"];
  return Array.isArray(nodes) && nodes.some((n) => object(n)["kind"] === "space3d") ? "3d" : "2d";
}
