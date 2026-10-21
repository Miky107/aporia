import { useRef, useState } from "react";
import type { DragEvent, ReactNode } from "react";

import { Button, VisuallyHidden } from "../../design-system";
import { t } from "../../i18n/t";
import type { UploadProgress } from "./useUpload";

export interface UploadZoneProps {
  readonly progress: UploadProgress | null;
  readonly onFile: (file: File) => void;
  readonly onCancel: () => void;
}

function hasFiles(event: DragEvent): boolean {
  return Array.from(event.dataTransfer.types).includes("Files");
}

function ProgressView({
  progress,
  onCancel,
}: {
  readonly progress: UploadProgress;
  readonly onCancel: () => void;
}): ReactNode {
  const percent = progress.fraction === null ? null : Math.round(progress.fraction * 100);
  const label =
    percent === null
      ? t("materials.add.uploadingNoSize", { name: progress.name })
      : t("materials.add.uploading", { name: progress.name, percent });
  return (
    <div className="upload__progress">
      {/* The percentage would be noisy read aloud; the start of the upload is announced once instead. */}
      <p className="upload__progress-label" aria-hidden="true">
        {label}
      </p>
      <VisuallyHidden live="polite">
        {t("materials.add.uploadingNoSize", { name: progress.name })}
      </VisuallyHidden>
      <progress
        className="upload__bar"
        max={100}
        value={percent ?? undefined}
        aria-label={t("materials.add.uploadingNoSize", { name: progress.name })}
      />
      <Button onClick={onCancel}>{t("materials.add.cancel")}</Button>
    </div>
  );
}

function DropPrompt({
  over,
  onPick,
}: {
  readonly over: boolean;
  readonly onPick: () => void;
}): ReactNode {
  return (
    <>
      <p className="upload__drop">{over ? t("materials.add.dropping") : t("materials.add.drop")}</p>
      <p className="upload__or" aria-hidden="true">
        {t("materials.add.or")}
      </p>
      <Button variant="primary" onClick={onPick}>
        {t("materials.add.pick")}
      </Button>
      <p className="upload__hint">{t("materials.add.hint")}</p>
    </>
  );
}

/** A drop target with a real button inside, so the keyboard and the pointer reach the same picker. */
export function UploadZone({ progress, onFile, onCancel }: UploadZoneProps): ReactNode {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const take = (files: FileList | null): void => {
    const file = files?.[0];
    if (file !== undefined) {
      onFile(file);
    }
  };
  const onDragOver = (event: DragEvent<HTMLDivElement>): void => {
    if (hasFiles(event)) {
      event.preventDefault();
      setOver(true);
    }
  };
  const onDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setOver(false);
    take(event.dataTransfer.files);
  };
  return (
    <div
      className="upload"
      data-over={over}
      data-busy={progress !== null}
      onDragOver={onDragOver}
      onDragLeave={() => {
        setOver(false);
      }}
      onDrop={onDrop}
    >
      {progress === null ? (
        <DropPrompt over={over} onPick={() => input.current?.click()} />
      ) : (
        <ProgressView progress={progress} onCancel={onCancel} />
      )}
      <input
        ref={input}
        className="upload__input"
        type="file"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="material-file"
        onChange={(event) => {
          take(event.target.files);
          event.target.value = "";
        }}
      />
    </div>
  );
}
