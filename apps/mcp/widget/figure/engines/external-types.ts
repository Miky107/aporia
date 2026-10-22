import type { CameraCue } from "@aporia/scene-3d";
type Scope = Readonly<Record<string, number>>;
export interface Mounted {
  select?(ids: readonly string[]): void;
  present?(id: string | undefined, animate: boolean): void;
  frame?(cue: CameraCue, animate: boolean): void;
  highlight?(ids: readonly string[]): void;
  visibility?(visible: boolean): void;
  reset?(): void;
  update(scope: Scope): void;
  reveal(): void;
  retheme(): void;
  focus(ids: readonly string[]): void;
  resize(width: number, height: number): void;
  dispose(): void;
}
