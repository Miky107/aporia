import { asString, type Props } from "../../props/read.js";
import { polylineOf } from "./polyline.js";

/**
 * O(points) A prediction that cannot be drawn becomes a tension highlight on what it was compared with (the primitive
 * of `compareTo`), over the stretch of x the drawing covered; `highlight` needs at least one of the two.
 */
export function toHighlight(props: Props): Props {
  const owner = asString(props["compareTo"], "").split(".")[0] ?? "";
  const xs = polylineOf(props["polyline"]).map((p) => p.x);
  return {
    on: props["on"],
    tone: "tension",
    ...(owner === "" ? {} : { target: owner }),
    ...(xs.length > 1 ? { interval: [Math.min(...xs), Math.max(...xs)] } : {}),
  };
}
