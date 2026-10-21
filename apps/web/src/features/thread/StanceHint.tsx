import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";

import { usePresence } from "../../design-system";
import { t } from "../../i18n/t";
import { THREAD_MODES } from "../session/contracts";
import type { ThreadStance } from "./threadTypes";
import { httpStanceApi, useThreadStance } from "./useThreadStance";
import type { StanceApi, StanceChoice } from "./useThreadStance";
import "./stance-hint.css";

const PANEL_ID = "stance-menu";

export interface StanceHintProps {
  readonly api?: StanceApi;
}

/**
 * A quiet line at the head of the conversation: how Aporia is accompanying the thread, and a way to
 * correct it. Nothing shows until there is a reading; the person's choice is marked and stays until
 * they hand it back. Escape or a click outside closes the menu.
 */
export function StanceHint({ api = httpStanceApi }: StanceHintProps): ReactNode {
  const { stance, failed, choose } = useThreadStance(api);
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const close = useCallback((refocus: boolean) => {
    setOpen(false);
    if (refocus) {
      toggle.current?.focus();
    }
  }, []);
  useDismiss(open, wrap, close);
  const presence = usePresence(open);

  if (stance === null || stance.source === "pending") {
    return null;
  }
  const now = t(`threads.stance.now.${stance.mode}`);
  const chosen = stance.source === "person";
  const pick = (mode: StanceChoice): void => {
    close(true);
    void choose(mode);
  };

  return (
    <div className="stance" ref={wrap}>
      <button
        ref={toggle}
        type="button"
        className="stance__toggle"
        aria-label={t(chosen ? "threads.stance.toggleChosen" : "threads.stance.toggle", {
          stance: now,
        })}
        aria-expanded={open}
        aria-controls={PANEL_ID}
        onClick={() => {
          setOpen((value) => !value);
        }}
      >
        <span className="stance__now">{now}</span>
        {chosen ? <span className="stance__chosen">{t("threads.stance.chosen")}</span> : null}
        <span className="stance__change">{t("threads.stance.change")}</span>
      </button>
      {failed ? (
        <span role="status" className="stance__failed">
          {t("threads.stance.failed")}
        </span>
      ) : null}
      {presence.mounted ? (
        <StancePanel stance={stance} leaving={presence.leaving} onPick={pick} />
      ) : null}
    </div>
  );
}

/** The five stances, each with one line on what it changes, and the hand-back when the person chose. */
function StancePanel({
  stance,
  leaving,
  onPick,
}: {
  readonly stance: ThreadStance;
  readonly leaving: boolean;
  readonly onPick: (mode: StanceChoice) => void;
}): ReactNode {
  return (
    <div
      id={PANEL_ID}
      role="group"
      aria-label={t("threads.stance.menu")}
      className="stance__panel"
      data-leaving={leaving ? "" : undefined}
      inert={leaving}
    >
      {THREAD_MODES.map((mode) => (
        <StanceOption
          key={mode}
          label={t(`threads.mode.${mode}`)}
          description={t(`threads.stance.desc.${mode}`)}
          current={mode === stance.mode}
          onPick={() => {
            onPick(mode);
          }}
        />
      ))}
      {stance.source === "person" ? (
        <StanceOption
          auto
          label={t("threads.stance.auto")}
          description={t("threads.stance.desc.auto")}
          current={false}
          onPick={() => {
            onPick("auto");
          }}
        />
      ) : null}
    </div>
  );
}

function StanceOption({
  auto = false,
  label,
  description,
  current,
  onPick,
}: {
  readonly auto?: boolean;
  readonly label: string;
  readonly description: string;
  readonly current: boolean;
  readonly onPick: () => void;
}): ReactNode {
  return (
    <button
      type="button"
      className={auto ? "stance__option stance__option--auto" : "stance__option"}
      aria-pressed={current}
      onClick={onPick}
    >
      <span className="stance__label">{label}</span>
      <span className="stance__desc">{description}</span>
    </button>
  );
}

function useDismiss(
  open: boolean,
  wrap: RefObject<HTMLDivElement | null>,
  close: (refocus: boolean) => void,
): void {
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        close(true);
      }
    };
    const onPointerDown = (event: PointerEvent): void => {
      if (event.target instanceof Node && !wrap.current?.contains(event.target)) {
        close(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, wrap, close]);
}
