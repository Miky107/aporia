import { CHECK_LIMITS, paramSamples } from "@aporia/core";
import type { CheckableModel } from "@aporia/core";
import { SandboxLayerSchema } from "@aporia/core/generated";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { requestJson, sendRequest } from "../../session/api";
import type { FetchLike } from "../../session/api";
import { THEME_NAMES } from "./sandboxSdk";
import type { SandboxTheme } from "./sandboxSdk";
import { SlowLayerFrame } from "./SlowLayerFrame";
import type { SlowOutcome } from "./SlowLayerFrame";

const sandboxPath = (ref: string): string => `/sandboxes/${encodeURIComponent(ref)}`;

/** GET /sandboxes/{ref}: the slow layer's code, checked before it was stored; undefined when it cannot be read. */
export async function fetchSlowCode(
  ref: string,
  fetchImpl?: FetchLike,
): Promise<string | undefined> {
  try {
    const layer = await requestJson(
      { method: "GET", path: sandboxPath(ref), okStatuses: [200] },
      SandboxLayerSchema,
      fetchImpl,
    );
    return layer.code;
  } catch {
    return undefined;
  }
}

/** POST /sandboxes/{ref}/gap once the frame gave up: the fast scene stays and the catalog learns what it lacked. */
export async function reportSlowGap(
  ref: string,
  reason: string,
  fetchImpl?: FetchLike,
): Promise<void> {
  const body = { reason: reason.trim().slice(0, 300) || "the slow figure failed" };
  await sendRequest(
    { method: "POST", path: `${sandboxPath(ref)}/gap`, body, okStatuses: [204] },
    fetchImpl,
  ).catch(() => undefined);
}

/** O(1) The app's colour tokens as the sandbox reads them (`ink`, `accent`...); the frame cannot see the app's CSS. */
export function themeOf(element: Element | null): SandboxTheme {
  const style = element ? window.getComputedStyle(element) : undefined;
  const read = (name: string): string =>
    style?.getPropertyValue(`--color-${name}`).trim() || "currentColor";
  return Object.fromEntries(THEME_NAMES.map((name) => [name, read(name)])) as SandboxTheme;
}

/**
 * O(P + D) Every declared param at its init (a constant as written), overlaid with the values the learner set, then
 * every derived value computed from them: the code reads numbers by name and never has to evaluate an expression.
 */
export function slowParams(
  model: unknown,
  set: Readonly<Record<string, number>>,
): Readonly<Record<string, number>> {
  const declared =
    model !== null && typeof model === "object" ? (model as CheckableModel) : undefined;
  const params = { ...(declared?.params ?? {}), ...set };
  return {
    ...paramSamples(
      { ...declared, kind: declared?.kind ?? "custom", params, checks: [] },
      undefined,
      CHECK_LIMITS,
    ),
    ...set,
  };
}

export interface SlowLayerProps {
  /** The moment's sandbox; absent when the catalog drew the whole figure. */
  readonly sandboxRef: string | undefined;
  readonly model: unknown;
  readonly params: Readonly<Record<string, number>>;
  readonly width: number;
  readonly height: number;
  readonly reducedMotion: boolean;
  /** The element whose colour tokens the slow figure uses. */
  readonly themeFrom: { readonly current: Element | null };
  /** The fast scene, shown until the slow figure has loaded and kept whenever it fails. */
  readonly children: ReactNode;
}

/**
 * The slow layer over the fast scene: reads the sandboxed code for the moment and hands it to the frame. Until the code
 * arrives, and whenever it cannot be read or fails, the learner sees the fast scene; the code itself is never shown.
 */
export function SlowLayer({
  sandboxRef,
  model,
  params,
  width,
  height,
  reducedMotion,
  themeFrom,
  children,
}: SlowLayerProps): ReactNode {
  const [code, setCode] = useState<{ readonly ref: string; readonly code: string } | undefined>(
    undefined,
  );
  useEffect(() => {
    if (sandboxRef === undefined) return undefined;
    let alive = true;
    void fetchSlowCode(sandboxRef).then((found) => {
      if (alive && found !== undefined) setCode({ ref: sandboxRef, code: found });
    });
    return () => {
      alive = false;
    };
  }, [sandboxRef]);
  const onSettled = useCallback(
    (outcome: SlowOutcome) => {
      if (!outcome.ok && sandboxRef !== undefined) void reportSlowGap(sandboxRef, outcome.reason);
    },
    [sandboxRef],
  );
  const values = useMemo(() => slowParams(model, params), [model, params]);
  if (sandboxRef === undefined || code?.ref !== sandboxRef || width <= 0) return children;
  const load = { model, width, height, reducedMotion, theme: themeOf(themeFrom.current) };
  return (
    <SlowLayerFrame code={code.code} load={load} params={values} onSettled={onSettled}>
      {children}
    </SlowLayerFrame>
  );
}
