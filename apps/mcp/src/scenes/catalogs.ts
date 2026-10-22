// The one place the server collects the English UI catalogs: scene-runtime's runtime messages, scene-3d's (a mirror in
// shared/scene-3d-messages.ts, since the engine's root barrel loads three.js) and the widgets' own strings. aporia_begin
// hands this merged catalog to the model for translation, and the translations come back keyed the same way
// (Localization.messages).
import { MESSAGES as RUNTIME_MESSAGES } from "@aporia/scene-runtime";
import { MESSAGES as APP_MESSAGES } from "../shared/messages.js";
import { SCENE_3D_MESSAGES } from "../shared/scene-3d-messages.js";

/** English templates by key. Keys do not collide across catalogs, except that a key two catalogs share has one text; a test checks both. */
export const ENGLISH_CATALOG: Readonly<Record<string, string>> = Object.freeze({
  ...RUNTIME_MESSAGES,
  ...SCENE_3D_MESSAGES,
  ...APP_MESSAGES,
});
