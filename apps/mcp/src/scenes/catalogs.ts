// The one place the server collects the view's own English strings: scene-runtime's runtime messages, scene-3d's (a
// mirror in shared/scene-3d-messages.ts, since the engine's root barrel loads three.js) and the widgets' own strings.
// The model supplies translations as project data; the view uses them for the person's locale, with these
// English strings as the fallback for missing entries. Authored scene content follows the person's language too.
import { MESSAGES as RUNTIME_MESSAGES } from "@aporia/scene-runtime";
import { MESSAGES as APP_MESSAGES } from "../shared/messages.js";
import { SCENE_3D_MESSAGES } from "../shared/scene-3d-messages.js";

/** English templates by key. Keys do not collide across catalogs, except that a key two catalogs share has one text; a test checks both. */
export const ENGLISH_CATALOG: Readonly<Record<string, string>> = Object.freeze({
  ...RUNTIME_MESSAGES,
  ...SCENE_3D_MESSAGES,
  ...APP_MESSAGES,
});
