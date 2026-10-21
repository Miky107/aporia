import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";

import { usePresence } from "../design-system";
import { ChevronIcon } from "../design-system/icons";
import type { Thread } from "../features/session/contracts";
import { ThreadSwitcher } from "../features/thread/ThreadSwitcher";
import { useThreadList } from "../features/thread/useThreadList";
import { t } from "../i18n/t";
import { ThreadNav } from "./ThreadNav";

const PANEL_ID = "thread-switcher";

export interface ThreadMenuProps {
  readonly title: string;
  /** Review prompts due now, shown beside the review link; null when unknown. */
  readonly reviewDue?: number | null;
}

/**
 * The conversation title doubles as the way to other threads: it opens the list right under itself,
 * so "where am I" and "where else can I go" live in one place. Escape or a click outside closes it.
 */
export function ThreadMenu({ title, reviewDue = null }: ThreadMenuProps): ReactNode {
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

  return (
    <div className="top__threads" ref={wrap}>
      <button
        ref={toggle}
        type="button"
        className="top__thread"
        data-testid="thread-switcher-toggle"
        aria-label={t("threads.toggle", { title })}
        aria-expanded={open}
        aria-controls={PANEL_ID}
        onClick={() => {
          setOpen((value) => !value);
        }}
      >
        <span className="top__thread-title">{title}</span>
        <ChevronIcon />
      </button>
      {presence.mounted ? (
        <ThreadPanel
          reviewDue={reviewDue}
          leaving={presence.leaving}
          onDone={() => {
            close(true);
          }}
        />
      ) : null}
    </div>
  );
}

/** Mounted only while open (and leaving), so the list is fetched fresh each time it is shown. */
function ThreadPanel({
  reviewDue,
  leaving,
  onDone,
}: {
  readonly reviewDue: number | null;
  readonly leaving: boolean;
  readonly onDone: () => void;
}): ReactNode {
  const list = useThreadList();
  const select = (thread: Thread): void => {
    if (thread.id !== list.currentId) {
      list.select(thread);
    }
    onDone();
  };
  const startNew = (): void => {
    list.startNew();
    onDone();
  };
  return (
    <div
      id={PANEL_ID}
      className="top__panel"
      data-leaving={leaving ? "" : undefined}
      inert={leaving}
    >
      <ThreadSwitcher
        threads={list.threads}
        currentId={list.currentId}
        failed={list.failed}
        onSelect={select}
        onArchive={list.archive}
        onNew={startNew}
      />
      <ThreadNav threadId={list.currentId} reviewDue={reviewDue} />
    </div>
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
