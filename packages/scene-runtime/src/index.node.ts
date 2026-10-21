// Node entry (tests, SSR, evals, and the workspace packages that call the synchronous API). Every renderer is loaded
// before this module finishes evaluating, so renderScene and createSceneInstance see the whole catalog. The default
// entry, used by the browser, keeps renderers in lazy chunks.
import { loadAllRenderers } from "./renderers.js";

export * from "./index.js";

await loadAllRenderers();
