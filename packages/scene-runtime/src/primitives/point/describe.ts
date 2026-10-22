import { message } from "../../a11y/template.js";
import { asString, type Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";
import { spokenPoint } from "../shared/value.js";

export function describePoint(props: Props, _derived: unknown, ctx: RenderCtx): string {
  return message(
    "describe.point",
    {
      label: asString(props["label"], String(props["id"])),
      at: spokenPoint(props["at"], ctx),
    },
    ctx.locale,
  );
}
