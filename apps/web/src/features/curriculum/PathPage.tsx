import { useMemo } from "react";
import type { ReactNode } from "react";

import { PageFrame, PageState } from "../../app/PageFrame";
import { pageThreadId } from "../../app/routes";
import { t } from "../../i18n/t";
import { formatDate } from "../../lib/format";
import { CompilePanel } from "./CompilePanel";
import { ConceptLinks } from "./ConceptLinks";
import { PathList } from "./PathList";
import { pathConcepts } from "./pathModel";
import type { PathConcept } from "./pathModel";
import { useCompile } from "./useCompile";
import type { CompileControl } from "./useCompile";
import { useConceptLinks } from "./useConceptLinks";
import { useCurriculum } from "./useCurriculum";
import type { CurriculumData } from "./useCurriculum";
import "./path.css";

/** The learning path of one thread: its compiled ideas in order, with coverage, and the connections to decide. */
export function PathPage(): ReactNode {
  const threadId = useMemo(() => pageThreadId(), []);
  return (
    <PageFrame title={t("curriculum.title")} lead={t("curriculum.lead")}>
      {threadId === null ? (
        <PageState kind="empty" message={t("page.noThread")} />
      ) : (
        <PathView threadId={threadId} />
      )}
    </PageFrame>
  );
}

function PathView({ threadId }: { readonly threadId: string }): ReactNode {
  const curriculum = useCurriculum(threadId);
  const compile = useCompile(threadId, { onSucceeded: curriculum.refresh });
  const links = useConceptLinks(threadId);
  const { state } = curriculum;
  const concepts = useMemo<readonly PathConcept[]>(
    () => (state.kind === "ready" ? pathConcepts(state.version, state.coverage) : []),
    [state],
  );

  return (
    <>
      <CurriculumBody curriculum={curriculum} compile={compile} concepts={concepts} />
      <ConceptLinks links={links} concepts={concepts} />
    </>
  );
}

interface CurriculumBodyProps {
  readonly curriculum: CurriculumData;
  readonly compile: CompileControl;
  readonly concepts: readonly PathConcept[];
}

function CurriculumBody({ curriculum, compile, concepts }: CurriculumBodyProps): ReactNode {
  const { state } = curriculum;
  if (state.kind === "loading") {
    return <PageState kind="loading" message={t("curriculum.loading")} />;
  }
  if (state.kind === "error") {
    return (
      <PageState kind="error" message={t("curriculum.loadError")} onRetry={curriculum.reload} />
    );
  }
  if (state.kind === "empty") {
    return (
      <section className="lp-empty" aria-labelledby="lp-empty-title">
        <h2 id="lp-empty-title">{t("curriculum.empty.title")}</h2>
        <p>{t("curriculum.empty.body")}</p>
        <CompilePanel
          state={compile.state}
          startLabel={t("curriculum.compile")}
          onStart={compile.start}
          onCancel={compile.cancel}
        />
      </section>
    );
  }
  return (
    <section className="page-section lp-path" aria-labelledby="lp-path-title">
      <div className="lp-path__head">
        <div>
          <h2 id="lp-path-title">{t("curriculum.path.heading")}</h2>
          <p className="page-section__lead">
            {t("curriculum.path.version", {
              version: state.version.version,
              date: formatDate(state.version.createdAt),
            })}
          </p>
        </div>
        <CompilePanel
          state={compile.state}
          startLabel={t("curriculum.recompile")}
          quiet
          onStart={compile.start}
          onCancel={compile.cancel}
        />
      </div>
      <PathList concepts={concepts} />
    </section>
  );
}
