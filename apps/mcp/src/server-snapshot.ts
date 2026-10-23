import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createPlaybooks, packageRoot, type Playbooks } from "./guide/playbooks.js";
import { runtimeIdentity, type RuntimeIdentity } from "./guide/runtime.js";
import { loadLibrary, type LibraryScene } from "./scenes/library.js";
import { snapshotWidget, type WidgetSnapshot } from "./ui/index.js";

export interface ServerSnapshot {
  readonly runtime: RuntimeIdentity;
  readonly playbooks: Playbooks;
  readonly library: ReadonlyMap<string, LibraryScene>;
  readonly widget: WidgetSnapshot;
}

/** Capture one build before accepting requests; HTTP requests share its immutable data. */
export function createServerSnapshot(): ServerSnapshot {
  const root = packageRoot(fileURLToPath(import.meta.url));
  return {
    runtime: runtimeIdentity(root),
    playbooks: createPlaybooks(root),
    library: loadLibrary(root),
    widget: snapshotWidget({ widgetDir: `${join(root, "dist", "widget")}/` }),
  };
}
