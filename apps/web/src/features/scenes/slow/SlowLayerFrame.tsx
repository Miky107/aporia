import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

import { Button } from "../../../design-system";
import { t } from "../../../i18n/t";
import { loadRequest, parseSandboxMessage, updateNotice } from "./rpc";
import type { LoadParams } from "./rpc";
import { sandboxDocument } from "./sandboxDocument";
import { decideView, degradedIn, drawnIn, isBlank } from "./swap";
import type { Drawn } from "./swap";
import "./slow.css";

/** Time the sandboxed code has to start and draw before the fast scene is kept. */
export const LOAD_MS = 4000;
const LOAD_ID = 1;

export type SlowOutcome = { readonly ok: true } | { readonly ok: false; readonly reason: string };

export interface SlowLayerFrameProps {
  /** The generated drawing code; it only ever runs inside the sandboxed frame. */
  readonly code: string;
  readonly load: Omit<LoadParams, "params">;
  readonly params: Readonly<Record<string, number>>;
  /** Called once: the slow figure loaded (swapped in or offered as an alternate view), or why the fast scene stays (the caller reports the gap). */
  readonly onSettled: (outcome: SlowOutcome) => void;
  /** The fast scene: shown until the slow figure has validated itself, and kept when it fails. */
  readonly children: ReactNode;
}

/** `shown`: the slow figure replaced the fast scene. `offered`: it loaded but the fast scene stays, the learner may switch. */
type Phase = "pending" | "shown" | "offered" | "failed";

interface Settled {
  readonly outcome: SlowOutcome;
  readonly phase: Phase;
}

/**
 * What a figure that answered `load` becomes: a failure when it painted nothing; otherwise it replaces the fast scene
 * only when that one is degraded or the slow figure is strictly richer, and is offered as an alternate view when not.
 */
function settledBy(drawn: Drawn | undefined, fast: Element | null): Settled {
  if (drawn !== undefined && isBlank(drawn))
    return { outcome: { ok: false, reason: "the slow figure drew nothing" }, phase: "failed" };
  const view =
    fast === null
      ? "offer"
      : decideView({ fast: drawnIn(fast), fastDegraded: degradedIn(fast), slow: drawn });
  return { outcome: { ok: true }, phase: view === "slow" ? "shown" : "offered" };
}

const failure = (reason: string): Settled => ({ outcome: { ok: false, reason }, phase: "failed" });

interface Refs {
  readonly frame: { readonly current: HTMLIFrameElement | null };
  /** The fast scene's wrapper, measured when the slow figure answers. */
  readonly fast: { readonly current: HTMLElement | null };
}

/** Hooks the frame's messages: only JSON-RPC from this frame's own window counts; anything else is ignored. */
function useSandbox({ frame, fast }: Refs, props: SlowLayerFrameProps): Phase {
  const { load, params, onSettled } = props;
  const [phase, setPhase] = useState<Phase>("pending");
  const latest = useRef({ load, params, onSettled });
  latest.current = { load, params, onSettled };
  const settled = useRef(false);
  const failed = useRef(false);

  useEffect(() => {
    /** A swap is reported once; a failure is final and reported once, even after a swap (the fast scene comes back). */
    const settle = ({ outcome, phase: next }: Settled): void => {
      if (failed.current || (outcome.ok && settled.current)) return;
      settled.current = true;
      failed.current = !outcome.ok;
      setPhase(next);
      latest.current.onSettled(outcome);
    };
    const onMessage = (event: MessageEvent): void => {
      const win = frame.current?.contentWindow;
      if (!win || event.source !== win) return;
      const message = parseSandboxMessage(event.data);
      if (!message) return;
      if (message.kind === "ready")
        win.postMessage(
          loadRequest(LOAD_ID, { ...latest.current.load, params: latest.current.params }),
          "*",
        );
      else if (message.kind === "error") settle(failure(message.message));
      else if (message.id === LOAD_ID) settle(settledBy(message.drawn, fast.current));
    };
    const timer = window.setTimeout(() => {
      if (!settled.current) settle(failure("the slow figure did not draw in time"));
    }, LOAD_MS);
    window.addEventListener("message", onMessage);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
    };
  }, [frame, fast]);

  useEffect(() => {
    if (phase === "shown" || phase === "offered")
      frame.current?.contentWindow?.postMessage(updateNotice(params), "*");
  }, [phase, params, frame]);
  return phase;
}

/**
 * The slow layer (ADR-029): generated drawing code in an opaque-origin frame (`sandbox="allow-scripts"`, no network by
 * CSP), driven by JSON-RPC over postMessage. The fast scene stays on screen until the code has loaded and answered;
 * a failure, a timeout or a later runtime error keeps or restores the fast scene. A slow figure that loaded replaces
 * the fast scene only when that is degraded or the slow one is strictly richer (see swap.ts); otherwise it waits in
 * the frame and the learner can switch to it as an alternate view. The learner never sees the code.
 */
export function SlowLayerFrame(props: SlowLayerFrameProps): ReactNode {
  const frame = useRef<HTMLIFrameElement>(null);
  const fast = useRef<HTMLDivElement>(null);
  const srcDoc = useMemo(() => sandboxDocument(props.code), [props.code]);
  const phase = useSandbox({ frame, fast }, props);
  const [alternate, setAlternate] = useState(false);
  const view = phase === "shown" || (phase === "offered" && alternate) ? "slow" : "fast";
  return (
    <div className="slow-layer" data-phase={phase} data-view={view}>
      <div className="slow-layer__fast" ref={fast} hidden={view === "slow"}>
        {props.children}
      </div>
      {phase === "failed" ? null : (
        <iframe
          ref={frame}
          className="slow-layer__frame"
          title=""
          aria-hidden={view !== "slow"}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          srcDoc={srcDoc}
          width={props.load.width}
          height={props.load.height}
        />
      )}
      {phase === "offered" ? (
        <Button
          className="slow-layer__toggle"
          aria-pressed={alternate}
          onClick={() => {
            setAlternate((on) => !on);
          }}
        >
          {t("figure.view.alternate")}
        </Button>
      ) : null}
    </div>
  );
}
