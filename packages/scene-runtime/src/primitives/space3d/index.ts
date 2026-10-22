import { message } from "../../a11y/template.js";
import type { Props } from "../../props/read.js";
import { externalPlaceholder } from "../shared/external.js";
import type { Derived, PrimitiveDef, RenderCtx } from "../types.js";
import { flattenObjects } from "./degrade.js";

/** O(objects) Objects of the space, group children included. */
export const countObjects = (objects: unknown): number => flattenObjects(objects).length;

const deriveSpace3d = (props: Props): Derived => ({ objects: countObjects(props["objects"]) });

const describeSpace3d = (props: Props, derived: Derived, ctx: RenderCtx): string =>
  message("describe.space3d", { ...props, derived }, ctx.locale);

/** A 3D space: the runtime reserves its box and the host mounts the 3D engine there. */
export const space3d: PrimitiveDef = {
  phase: 2,
  render: (props, ctx) => externalPlaceholder("space3d", props, ctx),
  derive: deriveSpace3d,
  describe: describeSpace3d,
};
