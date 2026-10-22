// scene-runtime's synchronous API (validation, rendering, readouts) only sees the primitive renderers that are loaded.
// Every tool that validates or renders awaits this once; the first call loads the whole catalog.
import { loadAllRenderers } from "@aporia/scene-runtime";

let loading: Promise<void> | undefined;

/** Resolves at once after the first call. */
export const ensureRenderers = (): Promise<void> => (loading ??= loadAllRenderers());
