import { snapParameter, intersectParameterDomain } from "@aporia/core";
import type { StageNode } from "../schema.js";
import type { CompiledStage, StageContext, Matrix2 } from "../types.js";
import { resolveStage } from "../resolve/index.js";
import { inverse, multiply, poseMatrix } from "../geometry/affine.js";
interface Port {
  readonly root: Element;
  readonly stage: CompiledStage;
  readonly context: () => StageContext;
  readonly relinquish: (id: string, properties: readonly string[]) => void;
  readonly select: (id: string) => void;
  readonly parameter: (name: string, value: number, settled: boolean) => void;
}
function nodeAt(port: Port, event: Event): StageNode | undefined {
  const element = (event.target as Element | null)?.closest("[data-stage-node]");
  return port.stage.byId.get(element?.getAttribute("data-stage-node") ?? "");
}
function clamp(
  node: StageNode,
  value: number,
  domain?: { min: number; max: number; step: number },
): number {
  const d = domain ?? node.drag;
  if (!d) return value;
  return snapParameter(value, node.drag ? intersectParameterDomain(d, node.drag) : d);
}

interface Drag {
  node: StageNode;
  x: number;
  y: number;
  params: Readonly<Record<string, number>>;
  pointer: number;
  inverse: Matrix2 | undefined;
  moved: boolean;
}
class Gestures {
  private drag: Drag | undefined;
  private suppressClick = false;
  constructor(private readonly port: Port) {}
  down(event: PointerEvent): void {
    const node = nodeAt(this.port, event);
    if (!node?.drag || event.button !== 0) return;
    const matrix = gestureInverse(this.port, node, event);
    const params = gestureParams(this.port, node);
    this.port.relinquish(node.id, []);
    this.drag = {
      node,
      x: event.clientX,
      y: event.clientY,
      params,
      pointer: event.pointerId,
      inverse: matrix,
      moved: false,
    };
    const root = this.port.root as SVGSVGElement;
    if (typeof root.setPointerCapture === "function") root.setPointerCapture(event.pointerId);
    event.preventDefault();
  }
  move(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.pointer !== event.pointerId) return;
    const dx = event.clientX - drag.x,
      dy = event.clientY - drag.y,
      m = drag.inverse;
    drag.moved ||= Math.hypot(dx, dy) > 3;
    const delta = m ? { x: m[0] * dx + m[2] * dy, y: m[1] * dx + m[3] * dy } : { x: dx, y: dy };
    for (const axis of ["x", "y"] as const) {
      const name = drag.node.drag?.[axis];
      if (name)
        this.port.parameter(
          name,
          clamp(
            drag.node,
            (drag.params[name] ?? 0) + delta[axis],
            this.port.context().parameterRanges?.[name],
          ),
          false,
        );
    }
    this.port.relinquish(drag.node.id, axes(drag.node));
  }
  up(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.pointer !== event.pointerId) return;
    for (const name of [drag.node.drag?.x, drag.node.drag?.y])
      if (name) this.port.parameter(name, this.port.context().params[name] ?? 0, true);
    this.suppressClick = drag.moved;
    this.drag = undefined;
  }
  click(event: Event): void {
    if (this.suppressClick) {
      this.suppressClick = false;
      return;
    }
    const node = nodeAt(this.port, event);
    if (node?.selectable) this.port.select(node.id);
  }
}
/** A gesture changes translation in the parent's units, independent of the mark's own scale/rotation. */
function gestureInverse(port: Port, node: StageNode, event: PointerEvent): Matrix2 | undefined {
  const element = (event.target as Element).closest<SVGGraphicsElement>("[data-stage-node]");
  if (!element || typeof element.getScreenCTM !== "function") return undefined;
  const screen = element.getScreenCTM();
  if (!screen) return undefined;
  const resolved = resolveStage(port.stage, port.context()).find((n) => n.source.id === node.id);
  const own = poseMatrix(resolved?.props ?? {}),
    inv = inverse(own);
  if (!inv) return undefined;
  const m = multiply([screen.a, screen.b, screen.c, screen.d, screen.e, screen.f], inv);
  return inverse(m);
}
export function bindGestures(port: Port): () => void {
  const gestures = new Gestures(port);
  const listeners: Record<string, EventListener> = {
    pointerdown: (e) => {
      gestures.down(e as PointerEvent);
    },
    pointermove: (e) => {
      gestures.move(e as PointerEvent);
    },
    pointerup: (e) => {
      gestures.up(e as PointerEvent);
    },
    pointercancel: (e) => {
      gestures.up(e as PointerEvent);
    },
    click: (e) => {
      gestures.click(e);
    },
    keydown: (e) => {
      keyGesture(port, e as KeyboardEvent);
    },
  };
  for (const [type, fn] of Object.entries(listeners)) port.root.addEventListener(type, fn);
  return () => {
    for (const [type, fn] of Object.entries(listeners)) port.root.removeEventListener(type, fn);
  };
}
function keyGesture(port: Port, event: KeyboardEvent): void {
  const node = nodeAt(port, event);
  if (!node) return;
  if (node.selectable && (event.key === "Enter" || event.key === " ")) {
    port.select(node.id);
    event.preventDefault();
    return;
  }
  keyParameter(port, node, event);
}
function keyParameter(port: Port, node: StageNode, event: KeyboardEvent): void {
  const direction: Readonly<Record<string, readonly ["x" | "y", number]>> = {
    ArrowLeft: ["x", -1],
    ArrowRight: ["x", 1],
    ArrowUp: ["y", -1],
    ArrowDown: ["y", 1],
  };
  const change = direction[event.key];
  if (!change || !node.drag) return;
  const name = node.drag[change[0]];
  if (!name) return;
  const params = gestureParams(port, node);
  port.parameter(
    name,
    clamp(
      node,
      (params[name] ?? 0) +
        change[1] *
          keyStep(
            port,
            name,
            node.drag.step || Math.max(1e-9, (node.drag.max - node.drag.min) / 100),
          ),
      port.context().parameterRanges?.[name],
    ),
    true,
  );
  port.relinquish(node.id, axes(node));
  event.preventDefault();
}

function axes(node: StageNode): readonly ("x" | "y")[] {
  return (["x", "y"] as const).filter((axis) => node.drag?.[axis]);
}
function gestureParams(port: Port, node: StageNode): Readonly<Record<string, number>> {
  const resolved = resolveStage(port.stage, port.context()).find((n) => n.source.id === node.id);
  const params = { ...port.context().params };
  for (const axis of axes(node)) {
    const name = node.drag?.[axis],
      value = Number(resolved?.props[axis]);
    if (name && Number.isFinite(value)) params[name] = value;
  }
  return params;
}

function keyStep(port: Port, name: string, fallback: number): number {
  const domain = port.context().parameterRanges?.[name];
  return domain ? domain.step || Math.max(1e-9, (domain.max - domain.min) / 100) : fallback;
}
