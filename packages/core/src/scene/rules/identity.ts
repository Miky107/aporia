import { primitiveInfo } from "../catalog.js";
import { indexed, violation, type Rule } from "../violation.js";

export const uniqueIds: Rule = {
  id: "unique-ids",
  check(spec) {
    const seen = new Set<string>();
    return indexed(spec).flatMap(({ p, path }) => {
      const duplicate = seen.has(p.id);
      seen.add(p.id);
      return duplicate ? [violation("unique-ids", `${path}.id`, `duplicate id '${p.id}'`)] : [];
    });
  },
};

export const knownPrimitiveType: Rule = {
  id: "known-primitive-type",
  check: (spec, { catalog }) =>
    indexed(spec).flatMap(({ p, path }) =>
      primitiveInfo(catalog, p.type)
        ? []
        : [violation("known-primitive-type", `${path}.type`, `'${p.type}' is not in the catalog`)],
    ),
};
