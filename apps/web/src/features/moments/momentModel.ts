import type { SceneSpec } from "../session/contracts";

/** The subset of a Moment the panel needs. Moment objects satisfy it structurally. */
export interface PanelMoment {
  readonly id: string;
  readonly figNumber: number;
  readonly title: string;
  readonly spec: SceneSpec;
  /** Values the learner left on the controls in an earlier visit. */
  readonly userParams?: Readonly<Record<string, number | string | boolean>>;
}

export type NumericParams = Readonly<Record<string, number>>;

/** Control values for the renderer: saved numeric userParams, overridden by this visit's changes. */
export function controlParams(
  saved: PanelMoment["userParams"],
  changed: NumericParams,
): NumericParams {
  const numeric = Object.entries(saved ?? {}).filter(
    (entry): entry is [string, number] => typeof entry[1] === "number",
  );
  return { ...Object.fromEntries(numeric), ...changed };
}

/** Appends a moment once; a repeated id is ignored. */
export function addMoment(
  moments: readonly PanelMoment[],
  moment: PanelMoment,
): readonly PanelMoment[] {
  if (moments.some((existing) => existing.id === moment.id)) {
    return moments;
  }
  return [...moments, moment];
}

export function findMoment(moments: readonly PanelMoment[], id: string): PanelMoment | undefined {
  return moments.find((moment) => moment.id === id);
}

export function latestMoment(moments: readonly PanelMoment[]): PanelMoment | undefined {
  return moments.at(-1);
}

/** The focused moment when one is focused and still known, otherwise the latest one. */
export function selectDisplayedMoment(
  moments: readonly PanelMoment[],
  focusedId: string | null,
): PanelMoment | undefined {
  const focused = focusedId === null ? undefined : findMoment(moments, focusedId);
  return focused ?? latestMoment(moments);
}
