import { useRef } from "react";
import type { ReactNode } from "react";

import { PageState } from "../../app/PageFrame";
import { t } from "../../i18n/t";
import type { MaterialView } from "./api/types";
import { MaterialRow } from "./MaterialRow";
import type { Library } from "./useLibrary";

export interface MaterialListProps {
  readonly library: Library;
  readonly remove: (materialId: string) => Promise<void>;
}

function ListBody({
  library,
  onRemove,
}: {
  readonly library: Library;
  readonly onRemove: MaterialRowRemove;
}): ReactNode {
  if (library.load === "loading" && library.items.length === 0) {
    return <PageState kind="loading" message={t("page.loading")} />;
  }
  if (library.load === "error") {
    return <PageState kind="error" message={t("materials.list.error")} onRetry={library.reload} />;
  }
  if (library.items.length === 0) {
    return <p className="library__empty">{t("materials.list.empty")}</p>;
  }
  return (
    <ul className="materials">
      {library.items.map((material) => (
        <MaterialRow
          key={material.id}
          material={material}
          highlight={material.id === library.highlightId}
          onRemove={onRemove}
        />
      ))}
    </ul>
  );
}

type MaterialRowRemove = (material: MaterialView) => Promise<void>;

/** The owner's materials. After a removal, focus lands on the heading so the keyboard is never stranded. */
export function MaterialList({ library, remove }: MaterialListProps): ReactNode {
  const heading = useRef<HTMLHeadingElement>(null);
  const onRemove = async (material: MaterialView): Promise<void> => {
    await remove(material.id);
    library.removed(material);
    heading.current?.focus();
  };
  return (
    <section className="page-section library__list" aria-labelledby="library-list-heading">
      <h2 id="library-list-heading" ref={heading} tabIndex={-1}>
        {t("materials.list.heading")}
      </h2>
      <ListBody library={library} onRemove={onRemove} />
    </section>
  );
}
