import type { FigureViewState } from "../../../src/shared/types.js";
import type { CameraCue } from "@aporia/scene-3d";
type Scope = Readonly<Record<string, number>>;
export interface Mounted {
  readonly hasSpatial?: boolean;
  prepareHandoff?(prior: Mounted): { commit(): void; activate(): void } | undefined;
  readonly prepared?: Promise<void>;
  restore?(view: FigureViewState): void;
  select?(ids: readonly string[]): void;
  present?(id: string | undefined, animate: boolean): void;
  preparePresentation?(id: string | undefined, animate: boolean): () => void;
  frame?(cue: CameraCue, animate: boolean): void;
  highlight?(ids: readonly string[]): void;
  visibility?(visible: boolean): void;
  reset?(): void;
  update(scope: Scope): void;
  input?(scope: Scope, names?: readonly string[]): void;
  reveal(): void;
  retheme(): void;
  focus(ids: readonly string[]): void;
  resize(width: number, height: number): void;
  dispose(): void;
}
