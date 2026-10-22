import { RenderError, type Props } from "../../props/read.js";
import { gridNamed, type GridGeometry } from "../grid/geometry.js";
import type { RenderCtx } from "../types.js";

/**
 * O(primitives) The grid frame that `props.on` names, as drawn (its sides may come from params, its titles and ticks
 * take room, its rows may count from the bottom), so the shaded cells land on its outlines. Throws unless `on` names a
 * grid.
 */
export function gridSizeOf(props: Props, ctx: RenderCtx): GridGeometry {
  const grid = gridNamed(props["on"], ctx);
  if (grid === undefined)
    throw new RenderError("matrix-heat needs a grid frame: on must name a grid");
  return grid;
}
