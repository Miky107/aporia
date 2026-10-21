import { useEffect, useRef } from "react";
import type { ReactNode, RefObject } from "react";

import { Button } from "../../design-system";
import type { MessageKey } from "../../i18n/en";
import { t } from "../../i18n/t";
import type { CompileState } from "./useCompile";

export interface CompilePanelProps {
  readonly state: CompileState;
  /** The label of the button that starts a compile: "Compile a path" or "Compile again". */
  readonly startLabel: string;
  readonly onStart: () => void;
  readonly onCancel: () => void;
  /** A ghost start button, for a path that already exists. */
  readonly quiet?: boolean;
}

/** Starts a compile, shows its progress in a polite live region, cancels it, and says how it ended. */
export function CompilePanel({
  state,
  startLabel,
  onStart,
  onCancel,
  quiet = false,
}: CompilePanelProps): ReactNode {
  const panel = useRef<HTMLDivElement>(null);
  useKeepFocus(panel, state.kind);
  const busy = state.kind === "running" || state.kind === "cancelling";

  return (
    <div className="lp-compile" ref={panel} data-kind={state.kind}>
      <p className="lp-compile__status" role="status" aria-live="polite">
        {statusText(state)}
      </p>
      {busy ? <CompileProgress state={state} onCancel={onCancel} /> : null}
      {busy ? null : (
        <Button
          variant={quiet ? "ghost" : "primary"}
          onClick={onStart}
          disabled={state.kind === "starting"}
          aria-busy={state.kind === "starting"}
        >
          {retryable(state) ? t("curriculum.job.retry") : startLabel}
        </Button>
      )}
    </div>
  );
}

function CompileProgress({
  state,
  onCancel,
}: {
  readonly state: CompileState;
  readonly onCancel: () => void;
}): ReactNode {
  const percent = progressPercent(state);
  return (
    <div className="lp-compile__row">
      <div
        className="lp-bar"
        role="progressbar"
        aria-label={t("curriculum.job.progressLabel")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent ?? undefined}
        data-indeterminate={percent === null}
      >
        <span
          className="lp-bar__fill"
          style={percent === null ? undefined : { width: `${String(percent)}%` }}
        />
      </div>
      <Button onClick={onCancel} disabled={state.kind === "cancelling"}>
        {state.kind === "cancelling" ? t("curriculum.job.cancelling") : t("curriculum.job.cancel")}
      </Button>
    </div>
  );
}

const STATUS: Partial<Record<CompileState["kind"], MessageKey>> = {
  startError: "curriculum.job.startError",
  cancelling: "curriculum.job.cancelling",
  succeeded: "curriculum.job.done",
  failed: "curriculum.job.failed",
  cancelled: "curriculum.job.cancelled",
};

/** The sentence the live region carries for each phase; idle says nothing. */
export function statusText(state: CompileState): string {
  if (state.kind === "starting") {
    return t("curriculum.job.queued");
  }
  if (state.kind === "running") {
    const percent = progressPercent(state);
    if (percent !== null) {
      return t("curriculum.job.progress", { percent });
    }
    return state.job.status === "queued" ? t("curriculum.job.queued") : t("curriculum.job.running");
  }
  const key = STATUS[state.kind];
  return key === undefined ? "" : t(key);
}

function progressPercent(state: CompileState): number | null {
  if (state.kind !== "running" && state.kind !== "cancelling") {
    return null;
  }
  const { progress } = state.job;
  return progress === null ? null : Math.round(Math.min(1, Math.max(0, progress)) * 100);
}

function retryable(state: CompileState): boolean {
  return state.kind === "failed" || state.kind === "startError";
}

/** When the focused button disappears with a phase change, focus moves to the panel's button instead of the page. */
function useKeepFocus(panel: RefObject<HTMLDivElement | null>, kind: CompileState["kind"]): void {
  const previous = useRef(kind);
  useEffect(() => {
    if (previous.current === kind) {
      return;
    }
    previous.current = kind;
    const active = document.activeElement;
    const lost = active === null || active === document.body;
    if (lost) {
      panel.current?.querySelector<HTMLButtonElement>("button:not([disabled])")?.focus();
    }
  }, [panel, kind]);
}
