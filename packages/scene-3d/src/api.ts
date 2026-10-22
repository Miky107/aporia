import type { CameraPose, CameraCue } from "./camera/framing.js";
import type { Space3dProps } from "@aporia/core/generated";

export type { Space3dProps };
export type { CameraPose, CameraCue } from "./camera/framing.js";

/** Numbers the scene's expressions read: params by name plus the model's derived values. */
export type Scope = Readonly<Record<string, number>>;

/** How the engine writes its own words: locale plus optional translations of its English catalog. */
export interface Text {
  readonly locale: string;
  readonly messages?: Readonly<Record<string, string>>;
}

export interface Space3dOptions {
  /** Optional controls in normal flow below the canvas; hosts may provide their own. */
  readonly navigation?: boolean;
  readonly onView?: (pose: CameraPose) => void;
  readonly drags?: readonly {
    readonly target: string;
    readonly param: string;
    readonly min: number;
    readonly max: number;
    readonly step: number;
  }[];
  readonly onParamInput?: (param: string, value: number) => void;
  readonly onParamSettle?: (param: string, value: number) => void;
  readonly scope: Scope;
  readonly reducedMotion: boolean;
  readonly text: Text;
  /** Called when the reader picks an object (click, tap or keyboard); `null` clears the selection. */
  readonly onSelect?: (objectId: string | null) => void;
}

/** A live 3D view mounted in a host element; every method is safe to call after `dispose`. */
export interface Space3dHandle {
  reset?(): void;
  frame?(cue: CameraCue, animate?: boolean): void;
  select?(ids: readonly string[]): void;
  highlight?(ids: readonly string[]): void;
  snapshot?(): CameraPose;
  setVisible?(visible: boolean): void;
  /** Re-evaluates only the objects whose expressions read a changed name. */
  update(scope: Scope): void;
  /** Highlights the given object ids (empty clears) and eases the camera toward them. */
  focus(objectIds: readonly string[]): void;
  resize(width: number, height: number): void;
  /** Plain-language description of what is visible now, in the mount locale. */
  describe(): string;
  dispose(): void;
}

export interface Space3dTable {
  readonly columns: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

export interface Space3dEngine {
  /** True when WebGL2 is available; otherwise hosts use the iso SVG, then the table. */
  supported(): boolean;
  mount(host: HTMLElement, props: Space3dProps, options: Space3dOptions): Space3dHandle;
  /** Static isometric SVG (no WebGL), sized `width` × `height`. */
  toIsoSvg(props: Space3dProps, scope: Scope, width: number, height: number): string;
  /** Last-resort fallback: one row per object with its resolved placement. */
  toTable(props: Space3dProps, scope: Scope, text: Text): Space3dTable;
}
