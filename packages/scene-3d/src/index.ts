import type { Space3dEngine } from "./api.js";
import { toIsoSvg } from "./fallback/iso-svg.js";
import { toTable } from "./fallback/table.js";
import { mount } from "./mount.js";
import { webgl2Supported } from "./render/webgl.js";

export { MESSAGES } from "./a11y/messages.js";
export type {
  CameraCue,
  CameraPose,
  Scope,
  Space3dEngine,
  Space3dHandle,
  Space3dOptions,
  Space3dProps,
  Space3dTable,
  Text,
} from "./api.js";

/** The 3D engine: a WebGL mount, a static isometric SVG, and the table fallback. */
export const space3dEngine: Space3dEngine = {
  supported: webgl2Supported,
  mount,
  toIsoSvg,
  toTable,
};
