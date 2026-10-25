import { spatialOpacity } from "./pose.js";
import type { SpatialParts, SpatialInput } from "./parts.js";
import type { SpatialCallbacks } from "./types.js";
import type { StageNode } from "../schema.js";
import type { Object3D } from "three";
type Binding = NonNullable<StageNode["manipulate"]>[number];
const hiddenStyle =
  "position:absolute;top:50%;left:50%;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%)";
/** Keyboard fallback stays quiet until focused and exposes the same model gesture. */
export function bindPieceKeys(
  port: { parts: SpatialParts; input: SpatialInput; callbacks: SpatialCallbacks },
  change: (binding: Binding, direction: number) => void,
): () => void {
  const bindings = new Map(
    (port.input.node.manipulate ?? []).map((binding) => [binding.object, binding]),
  );
  const controls = port.parts.graph.entries
    .filter((entry) => entry.node.pick && entry.node.shape !== "group")
    .map((entry) => {
      const binding = bindings.get(entry.node.id),
        label = binding?.label ?? entry.node.label;
      if (!label) throw new Error("pickable pieces require a localized label");
      const button = port.parts.element.ownerDocument.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.setAttribute("aria-label", label);
      button.dataset["stagePiece"] = entry.node.id;
      if (binding) button.dataset["stageParams"] = binding.param;
      button.style.cssText = hiddenStyle;
      button.onfocus = () => {
        port.parts.element.style.outline = "1px solid currentColor";
        port.callbacks.select(`${port.input.node.id}.${entry.node.id}`);
      };
      button.onblur = () => {
        port.parts.element.style.outline = "";
      };
      button.onkeydown = (e) => {
        const direction = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
        if (!direction || !binding) return;
        e.stopImmediatePropagation();
        e.preventDefault();
        change(binding, direction);
      };
      button.onclick = () => {
        port.callbacks.select(`${port.input.node.id}.${entry.node.id}`);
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
