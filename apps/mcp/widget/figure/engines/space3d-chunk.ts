// Entry of the `space3d` asset chunk (scripts/build-widget.ts builds it as an IIFE with `three` read from the global
// `THREE` the three chunk sets). It publishes the scene-3d engine on a global the shell picks up (chunks.ts).
import { space3dEngine } from "@aporia/scene-3d";

import { SPACE3D_GLOBAL } from "./chunks.js";

(globalThis as Record<string, unknown>)[SPACE3D_GLOBAL] = space3dEngine;
