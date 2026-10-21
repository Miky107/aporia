import type { ReactNode } from "react";

import { PageFrame, PageState } from "../../app/PageFrame";
import { APP_ROUTES, pageThreadId } from "../../app/routes";
import { Button } from "../../design-system";
import { t } from "../../i18n/t";
import { readCurrentThreadId } from "../thread/threadPersistence";
import { LangPicker } from "./LangPicker";
import {
  ExplanationsSection,
  FiguresSection,
  PendingSection,
  PinnedSection,
  ReviewSection,
  SummarySection,
} from "./NotebookSections";
import { httpNotebookApi } from "./notebookApi";
import type { NotebookApi } from "./notebookApi";
import { ThreadSearch } from "./ThreadSearch";
import { useNotebook } from "./useNotebook";
import type { NotebookController, NotebookData, RestoreStatus } from "./useNotebook";
import "./notebook.css";

function ArchivedBanner({
  status,
  onRestore,
}: {
  readonly status: RestoreStatus;
  readonly onRestore: () => void;
}): ReactNode {
  return (
    <div className="notebook__archived" role="note">
      <p className="notebook__archived-title">{t("notebook.archived.title")}</p>
      <p>{t("notebook.archived.body")}</p>
      <Button disabled={status === "restoring"} onClick={onRestore}>
        {status === "restoring" ? t("notebook.archived.restoring") : t("notebook.archived.restore")}
      </Button>
      <p aria-live="polite">{status === "failed" ? t("notebook.archived.restoreFailed") : ""}</p>
    </div>
  );
}

/**
 * The conversation opens the last current thread and cannot be pointed at another one by URL, so figure links are
 * only offered when this thread is that one.
 */
function conversationHref(threadId: string): string | null {
  try {
    return readCurrentThreadId(window.localStorage) === threadId ? APP_ROUTES.home : null;
  } catch {
    return null;
  }
}

function NotebookBody({
  data,
  controller,
}: {
  readonly data: NotebookData;
  readonly controller: NotebookController;
}): ReactNode {
  const { archived, langStatus, loadingMore, setLang, loadMore } = controller;
  return (
    <>
      {archived ? (
        <ArchivedBanner status={controller.restoreStatus} onRestore={controller.restore} />
      ) : null}
      <LangPicker
        lang={data.thread.lang ?? null}
        status={langStatus}
        archived={archived}
        onChange={setLang}
      />
      <SummarySection summary={data.notebook.summary} />
      <PinnedSection
        items={data.notebook.discovered}
        conversationHref={conversationHref(data.thread.id)}
      />
      <ExplanationsSection
        items={data.explanations}
        hasMore={data.explanationsCursor !== null}
        busy={loadingMore === "explanations"}
        onMore={() => {
          loadMore("explanations");
        }}
      />
      <PendingSection items={data.notebook.pending} />
      <ReviewSection items={data.notebook.toReview} />
      <FiguresSection
        moments={data.moments}
        hasMore={data.momentsCursor !== null}
        busy={loadingMore === "moments"}
        onMore={() => {
          loadMore("moments");
        }}
      />
    </>
  );
}

function ThreadNotebook({
  api,
  threadId,
}: {
  readonly api: NotebookApi;
  readonly threadId: string;
}): ReactNode {
  const controller = useNotebook(api, threadId);
  const { load } = controller;
  const lead =
    load.kind === "ready"
      ? t("notebook.thread", { title: load.data.thread.title })
      : t("notebook.lead");
  return (
    <PageFrame title={t("notebook.title")} lead={lead}>
      <ThreadSearch search={api.searchThreads} />
      {load.kind === "loading" ? <PageState kind="loading" message={t("page.loading")} /> : null}
      {load.kind === "error" ? (
        <PageState kind="error" message={t("page.error")} onRetry={controller.retry} />
      ) : null}
      {load.kind === "ready" ? <NotebookBody data={load.data} controller={controller} /> : null}
    </PageFrame>
  );
}

export interface NotebookPageProps {
  readonly api?: NotebookApi;
  /** Defaults to `?thread=` or the last current thread. */
  readonly threadId?: string | null;
}

/** The notebook of one thread: its summary, pinned figures, the learner's own words, open questions and reviews. */
export function NotebookPage({
  api = httpNotebookApi,
  threadId = pageThreadId(),
}: NotebookPageProps): ReactNode {
  if (threadId === null) {
    return (
      <PageFrame title={t("notebook.title")} lead={t("notebook.lead")}>
        <ThreadSearch search={api.searchThreads} />
        <PageState kind="empty" message={t("page.noThread")} />
      </PageFrame>
    );
  }
  return <ThreadNotebook api={api} threadId={threadId} />;
}
