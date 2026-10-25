import { spatialOpacity } from "./pose.js";
import type { SpatialParts, SpatialInput } from "./parts.js";
import type { SpatialCallbacks } from "./types.js";
import type { StageNode } from "../schema.js";
import type { Object3D } from "three";
type Binding = NonNullable<StageNode["manipulate"]>[number];
const hiddenStyle =
  "position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%)";
/** Keyboard fallback stays quiet until focused and exposes the same model gesture. */
export function bindPieceKeys(
  port: { parts: SpatialParts; input: SpatialInput; callbacks: SpatialCallbacks },
  change: (binding: Binding, direction: number) => void,
): () => void {
  const controls = (port.input.node.manipulate ?? []).map((binding) => {
    const button = port.parts.element.ownerDocument.createElement("button");
    button.type = "button";
    button.textContent = binding.label;
    button.setAttribute("aria-label", binding.label);
    button.dataset["stagePiece"] = binding.object;
    button.style.cssText = hiddenStyle;
    button.onfocus = () => {
      port.parts.element.style.outline = "1px solid currentColor";
      port.callbacks.select(`${port.input.node.id}.${binding.object}`);
    };
    button.onblur = () => {
      port.parts.element.style.outline = "";
    };
    button.onkeydown = (e) => {
      const direction = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
      if (!direction) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      change(binding, direction);
    };
    port.parts.element.append(button);
    return button;
  });
  return () => {
    controls.forEach((b) => {
      b.remove();
    });
  };
}
export function updatePieceKeys(parts: SpatialParts): void {
  for (const button of Array.from(
    parts.element.querySelectorAll<HTMLButtonElement>("[data-stage-piece]"),
  )) {
    const entry = parts.graph.byId.get(button.dataset["stagePiece"] ?? "");
    button.hidden = !entry || !ancestorsVisible(entry.wrapper) || spatialOpacity(entry) <= 0;
    button.disabled = button.hidden;
    if (button.hidden && button.ownerDocument.activeElement === button)
      parts.element.focus({ preventScroll: true });
  }
}
function ancestorsVisible(object: Object3D): boolean {
  let current: Object3D | null = object;
  while (current) {
    if (!current.visible) return false;
    current = current.parent;
  }
  return true;
}
