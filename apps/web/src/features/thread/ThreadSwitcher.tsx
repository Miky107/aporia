import type { ReactNode } from "react";

import { Button, VisuallyHidden } from "../../design-system";
import type { MessageKey } from "../../i18n/en";
import { t, UI_LOCALE } from "../../i18n/t";
import type { Thread } from "../session/contracts";
import "./thread-switcher.css";

const MODE_KEYS: Readonly<Record<Thread["mode"], MessageKey>> = {
  learn: "threads.mode.learn",
  practice: "threads.mode.practice",
  studio: "threads.mode.studio",
  research: "threads.mode.research",
  debug: "threads.mode.debug",
};

export interface ThreadSwitcherProps {
  readonly threads: readonly Thread[];
  /** The thread the conversation is showing, or null on a blank start. */
  readonly currentId: string | null;
  /** True when the last load or change failed; the list is shown as it was. */
  readonly failed: boolean;
  readonly onSelect: (thread: Thread) => void;
  readonly onArchive: (thread: Thread) => void;
  readonly onNew: () => void;
}

/** The learner's open threads: switch to one, archive one, or start a blank thread. */
export function ThreadSwitcher(props: ThreadSwitcherProps): ReactNode {
  const { threads, failed } = props;
  return (
    <nav className="thread-switcher" aria-label={t("threads.label")}>
      <div className="thread-switcher__head">
        <p className="thread-switcher__label" aria-hidden="true">
          {t("threads.label")}
        </p>
        <Button variant="primary" className="thread-switcher__new" onClick={props.onNew}>
          {t("threads.new")}
        </Button>
      </div>
      {failed ? (
        <p role="alert" className="thread-switcher__note" data-tone="error">
          {t("threads.error")}
        </p>
      ) : null}
      {!failed && threads.length === 0 ? (
        <p className="thread-switcher__note">{t("threads.empty")}</p>
      ) : null}
      {threads.length > 0 ? (
        <ul className="thread-switcher__list">
          {threads.map((thread) => (
            <ThreadRow
              key={thread.id}
              thread={thread}
              current={thread.id === props.currentId}
              onSelect={props.onSelect}
              onArchive={props.onArchive}
            />
          ))}
        </ul>
      ) : null}
    </nav>
  );
}

interface ThreadRowProps {
  readonly thread: Thread;
  readonly current: boolean;
  readonly onSelect: (thread: Thread) => void;
  readonly onArchive: (thread: Thread) => void;
}

function ThreadRow({ thread, current, onSelect, onArchive }: ThreadRowProps): ReactNode {
  const title = thread.title === "" ? t("threads.untitled") : thread.title;
  return (
    <li className="thread-switcher__item" data-current={current || undefined}>
      <Button
        className="thread-switcher__select"
        aria-current={current}
        onClick={() => {
          onSelect(thread);
        }}
      >
        <span className="thread-switcher__title">{title}</span>
        <VisuallyHidden>{" · "}</VisuallyHidden>
        <span className="thread-switcher__meta">
          {t(MODE_KEYS[thread.mode])} ·{" "}
          <time dateTime={thread.updatedAt}>
            {t("threads.updated", { date: formatDate(thread.updatedAt) })}
          </time>
        </span>
      </Button>
      {current ? <CheckIcon /> : null}
      <Button
        variant="ghost"
        className="thread-switcher__archive"
        aria-label={t("threads.archiveNamed", { title })}
        onClick={() => {
          onArchive(thread);
        }}
      >
        {t("threads.archive")}
      </Button>
    </li>
  );
}

/** Marks the open thread; aria-current already says it, so the icon is hidden. */
function CheckIcon(): ReactNode {
  return (
    <svg
      className="thread-switcher__check"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat(UI_LOCALE, { dateStyle: "medium" }).format(new Date(iso));
}
