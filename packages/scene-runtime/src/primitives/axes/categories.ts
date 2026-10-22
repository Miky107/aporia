import type { Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";

/** O(p) The axis whose numeric ticks give way to bar category names: x under vertical bars, y beside horizontal ones. */
export function categoryAxes(props: Props, ctx: RenderCtx): ReadonlySet<"x" | "y"> {
  const id = props["id"];
  const bars = ctx.primitives.filter(
    (p) => p["type"] === "bar" && (p["on"] === undefined || p["on"] === id),
  );
  return new Set(bars.map((p) => (p["orient"] === "horizontal" ? "y" : "x")));
}
