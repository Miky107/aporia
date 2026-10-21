import { useCallback, useState } from "react";
import type { ReactNode } from "react";

import { PageFrame } from "../../app/PageFrame";
import { VisuallyHidden } from "../../design-system";
import { t } from "../../i18n/t";
import { ImportForm } from "./ImportForm";
import { LIBRARY_API } from "./libraryApi";
import type { LibraryApi } from "./libraryApi";
import { MaterialList } from "./MaterialList";
import { MaterialSearch } from "./MaterialSearch";
import { outcomeText } from "./outcome";
import type { AddOutcome } from "./outcome";
import { UploadZone } from "./UploadZone";
import { useLibrary } from "./useLibrary";
import { useUpload } from "./useUpload";
import "./library.css";

export interface LibraryPageProps {
  /** Test seam; the real API by default. */
  readonly api?: LibraryApi;
}

function OutcomeLine({ outcome }: { readonly outcome: AddOutcome | null }): ReactNode {
  const tone = outcome === null ? undefined : outcome.kind === "rejected" ? "error" : "calm";
  return (
    <p className="library__note library__outcome" data-tone={tone} role="status">
      {outcome === null ? null : outcomeText(outcome)}
    </p>
  );
}

/** The learner's study materials: add by file or link, watch them be read, search them, remove them. */
export function LibraryPage({ api = LIBRARY_API }: LibraryPageProps): ReactNode {
  const library = useLibrary(api);
  const { accept } = library;
  const [outcome, setOutcome] = useState<AddOutcome | null>(null);
  const onOutcome = useCallback(
    (next: AddOutcome): void => {
      setOutcome(next);
      if (next.kind === "created" || next.kind === "duplicate") {
        accept({ created: next.kind === "created", material: next.material });
      }
    },
    [accept],
  );
  const upload = useUpload(api.upload, onOutcome);
  const hasReady = library.items.some((item) => item.status === "ready");

  return (
    <PageFrame title={t("materials.title")} lead={t("materials.lead")} width="wide">
      <section className="page-section library__add" aria-labelledby="library-add-heading">
        <h2 id="library-add-heading">{t("materials.add.heading")}</h2>
        <div className="library__add-grid">
          <UploadZone progress={upload.progress} onFile={upload.start} onCancel={upload.cancel} />
          <div className="library__import">
            <h3>{t("materials.import.heading")}</h3>
            <ImportForm importUrl={api.importUrl} importGit={api.importGit} onOutcome={onOutcome} />
          </div>
        </div>
        <OutcomeLine outcome={outcome} />
      </section>
      <MaterialList library={library} remove={api.remove} />
      {hasReady ? <MaterialSearch search={api.search} /> : null}
      <VisuallyHidden live="polite">{library.notice}</VisuallyHidden>
    </PageFrame>
  );
}
