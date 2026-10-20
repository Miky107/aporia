import { fillDescribe } from "../../a11y/template.js";
import { PRIMITIVES } from "../../catalog/index.js";
import { asString, type Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";
import { resolvePoint } from "../shared/value.js";

export function describePoint(props: Props, _derived: unknown, ctx: RenderCtx): string {
  return fillDescribe(
    PRIMITIVES.point.a11y.describe,
    {
      label: asString(props["label"], String(props["id"])),
      at: resolvePoint(props["at"], ctx),
    },
    ctx.lang,
  );
}
