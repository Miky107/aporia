// Bridges: cross-project links the person confirmed for one concept.
import type { Bridge, ProjectFile } from "./types.js";

/** Records a cross-project link the person confirmed. Idempotent. */
export function confirmBridge(project: ProjectFile, bridge: Bridge): ProjectFile {
  const known = project.bridges.some(
    (b) => b.concept === bridge.concept && b.project === bridge.project,
  );
  return known ? project : { ...project, bridges: [...project.bridges, bridge] };
}
