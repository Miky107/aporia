import type { MotionFrame, MotionValue, MotionPlan } from "@aporia/scene-runtime/motion";
import type { StageNode, StageSpec } from "./schema.js";
import type { Subpath } from "./geometry/paths.js";
import type { VNode } from "@aporia/scene-runtime";

export type ProjectionAnchor = "origin" | "center" | "top" | "bottom" | "left" | "right";
export interface Point {
  readonly x: number;
  readonly y: number;
  readonly z?: number;
  readonly opacity?: number;
}
export interface Bounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export type Matrix2 = readonly [number, number, number, number, number, number];
export interface StageTheme {
  readonly mode?: "light" | "dark";
  readonly ink: string;
  readonly muted: string;
  readonly accent: string;
  readonly tension: string;
  readonly background: string;
  readonly roles?: Readonly<Record<string, string>>;
}
export interface MathGraphic {
  readonly svg: string;
  readonly tree: VNode;
  readonly width: number;
  readonly height: number;
  readonly parts: readonly string[];
  readonly partBounds: Readonly<Record<string, Bounds>>;
  readonly partSpaces: Readonly<Record<string, Matrix2>>;
  readonly partAncestors?: Readonly<Record<string, readonly string[]>>;
  readonly ink?: readonly { readonly bounds: Bounds; readonly parts: readonly string[] }[];
}
export interface StagePrepared {
  readonly drawings?: Readonly<Record<string, StageDrawing>>;
  readonly graphics?: Readonly<Record<string, MathGraphic>>;
  readonly math: Readonly<Record<string, MathGraphic>>;
  readonly primitives: Readonly<Record<string, VNode>>;
}
export interface StageDrawing {
  readonly render: (context: StageContext) => VNode;
}
export interface StageContext {
  readonly project?: (
    space: string,
    object: string | undefined,
    point: readonly number[],
    anchor?: ProjectionAnchor,
  ) => Point | undefined;
  readonly namespace?: string;
  readonly width: number;
  readonly height: number;
  readonly locale: string;
  readonly messages?: Readonly<Record<string, string>>;
  readonly theme: StageTheme;
  readonly params: Readonly<Record<string, number>>;
  readonly parameterRanges?: Readonly<
    Record<string, { readonly min: number; readonly max: number; readonly step: number }>
  >;
  readonly pose?: MotionFrame;
  readonly time?: number;
  readonly prepared?: StagePrepared;
  readonly assets?: Readonly<Record<string, string>>;
  readonly selection?: readonly string[];
  readonly highlight?: readonly string[];
  readonly cameras?: Readonly<
    Record<string, { readonly center: readonly [number, number]; readonly scale: number }>
  >;
  readonly measureText?: (text: string, size: number) => number;
  readonly measureTextBounds?: (text: string, size: number) => Bounds;
}
export interface ResolvedNode {
  readonly projection?: Point | undefined;
  readonly source: StageNode;
  readonly props: Readonly<Record<string, MotionValue>>;
  readonly transform: Matrix2;
  readonly bounds: Bounds;
  readonly points: readonly Point[];
  readonly paths: readonly Subpath[];
  readonly children: readonly ResolvedNode[];
}
export interface CompiledStage {
  readonly spec: StageSpec;
  readonly order: readonly StageNode[];
  readonly byId: ReadonlyMap<string, StageNode>;
  readonly children: ReadonlyMap<string, readonly StageNode[]>;
  readonly bindings: StageSpec["bindings"];
  readonly evaluate: (
    source: string,
    params: Readonly<Record<string, number>>,
    locals?: Readonly<Record<string, number>>,
  ) => number;
}
export interface StageTransition {
  readonly from: string;
  readonly to: string;
  readonly clips: MotionPlan;
}
