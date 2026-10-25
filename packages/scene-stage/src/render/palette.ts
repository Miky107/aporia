import type { CompiledStage, StageContext } from "../types.js";

export function styledContext(stage: CompiledStage, context: StageContext): StageContext {
  if (!stage.spec.palette) return context;
  const roles = Object.fromEntries(
    Object.entries(stage.spec.palette).map(([role, value]) => [
      role,
      typeof value === "string" ? value : value[context.theme.mode ?? "light"],
    ]),
  );
  return { ...context, theme: { ...context.theme, roles: { ...roles, ...context.theme.roles } } };
}
