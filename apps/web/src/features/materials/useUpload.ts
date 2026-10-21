import { useCallback, useEffect, useRef, useState } from "react";

import { t } from "../../i18n/t";
import { UploadAbortedError } from "./api/uploadWithProgress";
import type { LibraryApi } from "./libraryApi";
import { MATERIAL_MAX_BYTES, rejectionMessage } from "./materialMessages";
import type { AddOutcome } from "./outcome";

export interface UploadProgress {
  readonly name: string;
  /** 0..1, or null when the browser cannot tell. */
  readonly fraction: number | null;
}

export interface Upload {
  readonly progress: UploadProgress | null;
  readonly start: (file: File) => void;
  readonly cancel: () => void;
}

/** Refuses what the API would refuse anyway, before a byte is sent. */
function precheck(file: File): string | null {
  if (file.size > MATERIAL_MAX_BYTES) {
    return t("materials.reject.tooLarge");
  }
  return file.size === 0 ? t("materials.reject.empty") : null;
}

function failure(error: unknown): AddOutcome {
  return error instanceof UploadAbortedError
    ? { kind: "cancelled" }
    : { kind: "rejected", text: rejectionMessage(error) };
}

/** One upload at a time, with progress and a way to stop it. */
export function useUpload(
  upload: LibraryApi["upload"],
  onOutcome: (outcome: AddOutcome) => void,
): Upload {
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const start = useCallback(
    (file: File): void => {
      const refused = controller.current === null ? precheck(file) : t("materials.add.wait");
      if (refused !== null) {
        onOutcome({ kind: "rejected", text: refused });
        return;
      }
      const current = new AbortController();
      controller.current = current;
      setProgress({ name: file.name, fraction: 0 });
      const onProgress = (fraction: number | null): void => {
        setProgress({ name: file.name, fraction });
      };
      upload(file, { onProgress, signal: current.signal })
        .then((accepted) => {
          onOutcome({
            kind: accepted.created ? "created" : "duplicate",
            material: accepted.material,
          });
        })
        .catch((error: unknown) => {
          onOutcome(failure(error));
        })
        .finally(() => {
          controller.current = null;
          setProgress(null);
        });
    },
    [upload, onOutcome],
  );

  const cancel = useCallback((): void => {
    controller.current?.abort();
  }, []);

  return { progress, start, cancel };
}
