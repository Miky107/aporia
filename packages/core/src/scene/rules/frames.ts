import type { Catalog } from "../catalog.js";
import { familyOf, primitiveInfo } from "../catalog.js";
import { indexed, violation, type Rule } from "../violation.js";

const selfFramed = (catalog: Catalog, type: string): boolean =>
  primitiveInfo(catalog, type)?.frames.includes("self") ?? false;

export const oneFrame: Rule = {
  id: "one-frame",
  check(spec, { catalog }) {
    if (!catalog.rules.oneFrameUnlessSelfFramed) return [];
    const frames = indexed(spec).filter(({ p }) => familyOf(catalog, p.type) === "frame");
    return frames.length > 1
      ? [
          violation(
            "one-frame",
            "primitives",
            `${String(frames.length)} frames (${frames.map(({ p }) => p.id).join(", ")}), at most 1`,
          ),
        ]
      : [];
  },
};

export const markNeedsFrame: Rule = {
  id: "mark-needs-frame",
  check(spec, { catalog }) {
    if (!catalog.rules.everyMarkNeedsFrame) return [];
    return indexed(spec).flatMap(({ p, path }) =>
      familyOf(catalog, p.type) === "mark" &&
      !selfFramed(catalog, p.type) &&
      typeof p["on"] !== "string"
        ? [
            violation(
              "mark-needs-frame",
              `${path}.on`,
              `mark '${p.id}' must declare \`on: <frameId>\``,
            ),
          ]
        : [],
    );
  },
};

export const onReferencesFrame: Rule = {
  id: "on-references-frame",
  check(spec, { catalog }) {
    const frameIds = new Set(
      spec.primitives.filter((p) => familyOf(catalog, p.type) === "frame").map((p) => p.id),
    );
    return indexed(spec).flatMap(({ p, path }) => {
      const on = p["on"];
      return typeof on === "string" && !frameIds.has(on)
        ? [violation("on-references-frame", `${path}.on`, `'${on}' is not a frame in this scene`)]
        : [];
    });
  },
};

/** A mark may only sit in the frame types its contract lists (`frame: axes|number-line`). */
export const frameCompatible: Rule = {
  id: "frame-compatible",
  check(spec, { catalog }) {
    const byId = new Map(spec.primitives.map((p) => [p.id, p.type]));
    return indexed(spec).flatMap(({ p, path }) => {
      const on = p["on"];
      const frameType = typeof on === "string" ? byId.get(on) : undefined;
      const accepted = primitiveInfo(catalog, p.type)?.frames ?? [];
      const free = accepted.includes("any") || accepted.includes("self");
      return frameType === undefined || free || accepted.includes(frameType)
        ? []
        : [
            violation(
              "frame-compatible",
              `${path}.on`,
              `'${p.type}' cannot sit in a '${frameType}' (accepts ${accepted.join(", ")})`,
            ),
          ];
    });
  },
};
