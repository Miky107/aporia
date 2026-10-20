import type { Catalog, PrimitiveInfo } from "@aporia/core";
import { catalog as base } from "../catalog/index.js";

/**
 * Primitives R-11 §5.1 uses that `contracts/schemas/primitives/` does not carry yet, in the shape of the composition rules.
 * TODO(R-11 §7): delete when the contracts agent adds citation-strip.yaml and causal-link.yaml.
 */
const LOCAL: Readonly<Record<string, PrimitiveInfo>> = {
  "citation-strip": { family: "structure", frames: ["self"], bindable: ["selected"], props: { of: {}, selected: {} } },
  "causal-link": { family: "structure", frames: ["self"], bindable: ["selected"], props: { nodes: {}, links: {}, selected: {} } },
};

/** The generated catalog plus the local entries; the contract wins when it already defines a type. */
export const extendedCatalog: Catalog = { ...base, primitives: { ...LOCAL, ...base.primitives } };
