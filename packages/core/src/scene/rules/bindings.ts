import { primitiveInfo } from "../catalog.js";
import { drivableParams } from "./params.js";
import { violation, type Rule, type Violation } from "../violation.js";

export const bindingParamIsControl: Rule = {
  id: "binding-param-is-control",
  check(spec) {
    const drivable = drivableParams(spec);
    return (spec.bindings ?? []).flatMap((b, i) =>
      drivable.has(b.param)
        ? []
        : [
            violation(
              "binding-param-is-control",
              `bindings[${String(i)}].param`,
              `'${b.param}' is not a control, interaction or declared param`,
            ),
          ],
    );
  },
};

/** Splits `<primitiveId>.<prop path>` at the first dot. */
export function splitTarget(target: string): { id: string; prop: string } | undefined {
  const dot = target.indexOf(".");
  return dot > 0 && dot < target.length - 1
    ? { id: target.slice(0, dot), prop: target.slice(dot + 1) }
    : undefined;
}

const rootOf = (prop: string): string => prop.split(/[.[]/)[0] ?? prop;

const coveredBy = (prop: string, bindable: string): boolean =>
  prop === bindable || prop.startsWith(`${bindable}.`) || prop.startsWith(`${bindable}[`);

export const bindingTargetExists: Rule = {
  id: "binding-target-exists",
  check(spec, { catalog }) {
    const types = new Map(spec.primitives.map((p) => [p.id, p.type]));
    return (spec.bindings ?? []).flatMap((b, i) =>
      b.to.flatMap((target, j): Violation[] => {
        const path = `bindings[${String(i)}].to[${String(j)}]`;
        const parts = splitTarget(target);
        const type = parts ? types.get(parts.id) : undefined;
        if (!parts)
          return [
            violation("binding-target-exists", path, `'${target}' must be <primitiveId>.<prop>`),
          ];
        if (type === undefined)
          return [violation("binding-target-exists", path, `no primitive with id '${parts.id}'`)];
        const props = primitiveInfo(catalog, type)?.props;
        return !props || Object.hasOwn(props, rootOf(parts.prop))
          ? []
          : [
              violation(
                "binding-target-exists",
                path,
                `'${type}' has no prop '${rootOf(parts.prop)}'`,
              ),
            ];
      }),
    );
  },
};

export const bindingPropBindable: Rule = {
  id: "binding-prop-bindable",
  check(spec, { catalog }) {
    const types = new Map(spec.primitives.map((p) => [p.id, p.type]));
    return (spec.bindings ?? []).flatMap((b, i) =>
      b.to.flatMap((target, j): Violation[] => {
        const parts = splitTarget(target);
        const info = parts ? primitiveInfo(catalog, types.get(parts.id) ?? "") : undefined;
        if (!parts || !info || info.bindable.some((name) => coveredBy(parts.prop, name))) return [];
        return [
          violation(
            "binding-prop-bindable",
            `bindings[${String(i)}].to[${String(j)}]`,
            `'${parts.prop}' is not bindable on ${parts.id} (bindable: ${info.bindable.join(", ")})`,
          ),
        ];
      }),
    );
  },
};
