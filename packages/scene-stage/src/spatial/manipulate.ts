import { intersectParameterDomain } from "@aporia/core";
import { Vector3 } from "three";
import { pickAt } from "@aporia/scene-3d/kernel";
import type { SpatialParts, SpatialInput } from "./parts.js";
import type { SpatialCallbacks } from "./types.js";
import type { StageContext } from "../types.js";
import type { StageNode } from "../schema.js";
import { axisCoordinate, pointerRay, modelAxis, snapParameter } from "./drag-axis.js";
import { bindPieceKeys } from "./piece-controls.js";
type Binding = NonNullable<StageNode["manipulate"]>[number];
interface Port {
  readonly parts: SpatialParts;
  readonly input: SpatialInput;
  readonly callbacks: SpatialCallbacks;
  context(): StageContext;
}
interface Drag {
  pointer: number;
  binding: Binding;
  origin: Vector3;
  axis: Vector3;
  start: number;
  coordinate: number;
  value: number;
}
/** Piece input captures before orbit input; only the explicitly declared axis changes. */
export function bindSpatialManipulation(port: Port): () => void {
  let drag: Drag | undefined;
  const down = (e: PointerEvent): void => {
    if (e.button !== 0 || drag) return;
    const binding = pickedBinding(port, e);
    if (!binding) return;
    drag = startDrag(port, binding, e);
    if (!drag) return;
    const start = drag.start;
    port.callbacks.relinquish(`${port.input.node.id}.${binding.object}`);
    begin(port, binding, start, false);
    port.parts.canvas.setPointerCapture(e.pointerId);
    consume(e);
  };
  const move = (e: PointerEvent): void => {
    if (!drag || drag.pointer !== e.pointerId) return;
    consume(e);
    const t = axisCoordinate(panelRay(port.parts, e), drag.origin, drag.axis);
    if (t === undefined) return;
    drag.value = bounded(port, drag.binding, drag.start + t - drag.coordinate);
    port.callbacks.parameter(drag.binding.param, drag.value, false);
  };
  const up = (e: PointerEvent): void => {
    if (!drag || drag.pointer !== e.pointerId) return;
    consume(e);
    port.callbacks.parameter(drag.binding.param, drag.value, true);
    drag = undefined;
  };
  const keys = bindPieceKeys(port, (binding, direction) => {
    const range = port.context().parameterRanges?.[binding.param] ?? binding,
      step = range.step || (range.max - range.min) / 100,
      value = bounded(port, binding, pieceCoordinate(port, binding) + direction * step);
    port.callbacks.relinquish(`${port.input.node.id}.${binding.object}`);
    begin(port, binding, value, true);
  });
  const listeners = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up };
  for (const [type, fn] of Object.entries(listeners))
    port.parts.canvas.addEventListener(type, fn as EventListener, true);
  return () => {
    for (const [type, fn] of Object.entries(listeners))
      port.parts.canvas.removeEventListener(type, fn as EventListener, true);
    keys();
  };
}
function pickedBinding(port: Port, e: PointerEvent): Binding | undefined {
  const { canvas, camera, graph } = port.parts,
    point = port.parts.panel.ndc({ x: e.clientX, y: e.clientY }, canvas.getBoundingClientRect()),
    id = point && pickAt(point, camera, graph.root);
  return port.input.node.manipulate?.find((b) => b.object === id);
}
function begin(port: Port, b: Binding, value: number, settled: boolean): void {
  const id = `${port.input.node.id}.${b.object}`;
  port.callbacks.parameter(b.param, value, settled, {
    id,
    axis: b.axis,
    position: piecePosition(port, b),
  });
}
function piecePosition(port: Port, b: Binding): readonly number[] {
  const id = `${port.input.node.id}.${b.object}`,
    position = port.context().pose?.[id]?.["position"];
  return Array.isArray(position)
    ? (position as number[])
    : (port.parts.graph.byId.get(b.object)?.node.transform.position ?? [0, 0, 0]);
}
function pieceCoordinate(port: Port, b: Binding): number {
  return Number(piecePosition(port, b)[{ x: 0, y: 1, z: 2 }[b.axis]]);
}
function bounded(port: Port, b: Binding, value: number): number {
  const range = port.context().parameterRanges?.[b.param];
  const domain = range ? intersectParameterDomain(range, b) : b;
  if (domain.min > domain.max) throw new Error(`empty piece parameter range: ${b.param}`);
  return snapParameter(value, domain);
}
function consume(e: Event): void {
  e.stopImmediatePropagation();
  e.preventDefault();
}

function startDrag(port: Port, binding: Binding, e: PointerEvent): Drag | undefined {
  const entry = port.parts.graph.byId.get(binding.object);
  if (!entry) return undefined;
  entry.wrapper.updateWorldMatrix(true, false);
  const origin = new Vector3().setFromMatrixPosition(entry.wrapper.matrixWorld),
    axis = modelAxis(entry.wrapper.matrixWorld, binding.axis),
    coordinate = axisCoordinate(panelRay(port.parts, e), origin, axis);
  if (coordinate === undefined) return undefined;
  const start = bounded(port, binding, pieceCoordinate(port, binding));
  return { pointer: e.pointerId, binding, origin, axis, coordinate, start, value: start };
}

function panelRay(parts: SpatialParts, event: PointerEvent) {
  const point = parts.panel.ndc(
    { x: event.clientX, y: event.clientY },
    parts.canvas.getBoundingClientRect(),
  );
  if (!point) throw new Error("cannot manipulate a singular spatial panel");
  return pointerRay(event, parts.canvas, parts.camera, point);
}
