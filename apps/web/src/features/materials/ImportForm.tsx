import { useId, useState } from "react";
import type { SyntheticEvent, ReactNode } from "react";

import { Button, TextField } from "../../design-system";
import { t } from "../../i18n/t";
import type { MaterialAccepted } from "./api/types";
import type { LibraryApi } from "./libraryApi";
import { rejectionMessage } from "./materialMessages";
import type { AddOutcome } from "./outcome";

export interface ImportFormProps {
  readonly importUrl: LibraryApi["importUrl"];
  readonly importGit: LibraryApi["importGit"];
  readonly onOutcome: (outcome: AddOutcome) => void;
}

type Source = "url" | "git";
type Field = readonly [string, (value: string) => void];

function SourceFields(props: {
  readonly id: string;
  readonly source: Source;
  readonly onSource: (source: Source) => void;
}): ReactNode {
  const option = (value: Source, label: string): ReactNode => (
    <label className="import__source">
      <input
        type="radio"
        name={`${props.id}-source`}
        value={value}
        checked={props.source === value}
        onChange={() => {
          props.onSource(value);
        }}
      />
      <span>{label}</span>
    </label>
  );
  return (
    <fieldset className="import__sources">
      <legend>{t("materials.import.kind")}</legend>
      {option("url", t("materials.import.kindUrl"))}
      {option("git", t("materials.import.kindGit"))}
    </fieldset>
  );
}

function AddressFields(props: {
  readonly id: string;
  readonly source: Source;
  readonly url: Field;
  readonly gitRef: Field;
}): ReactNode {
  const [url, setUrl] = props.url;
  const [ref, setRef] = props.gitRef;
  return (
    <>
      <TextField
        id={`${props.id}-url`}
        label={props.source === "url" ? t("materials.import.url") : t("materials.import.gitUrl")}
        hideLabel={false}
        type="url"
        inputMode="url"
        autoComplete="off"
        spellCheck={false}
        required
        placeholder="https://"
        value={url}
        onChange={(event) => {
          setUrl(event.target.value);
        }}
      />
      {props.source === "git" ? (
        <TextField
          id={`${props.id}-ref`}
          label={t("materials.import.ref")}
          hideLabel={false}
          autoComplete="off"
          spellCheck={false}
          value={ref}
          onChange={(event) => {
            setRef(event.target.value);
          }}
        />
      ) : null}
    </>
  );
}

/** Import a public web page, or a git repository at an optional branch, tag or commit. */
export function ImportForm({ importUrl, importGit, onOutcome }: ImportFormProps): ReactNode {
  const id = useId();
  const [source, setSource] = useState<Source>("url");
  const [url, setUrl] = useState("");
  const [ref, setRef] = useState("");
  const [busy, setBusy] = useState(false);

  const send = (): Promise<MaterialAccepted> => {
    const address = url.trim();
    if (source === "url") {
      return importUrl(address);
    }
    const at = ref.trim();
    return importGit(at === "" ? { url: address } : { url: address, ref: at });
  };
  const onSubmit = (event: SyntheticEvent): void => {
    event.preventDefault();
    if (busy || url.trim() === "") {
      return;
    }
    setBusy(true);
    send()
      .then((accepted) => {
        setUrl("");
        setRef("");
        onOutcome({
          kind: accepted.created ? "created" : "duplicate",
          material: accepted.material,
        });
      })
      .catch((error: unknown) => {
        onOutcome({ kind: "rejected", text: rejectionMessage(error) });
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <form className="import" onSubmit={onSubmit} aria-busy={busy}>
      <SourceFields id={id} source={source} onSource={setSource} />
      <AddressFields id={id} source={source} url={[url, setUrl]} gitRef={[ref, setRef]} />
      <Button type="submit" variant="primary" disabled={busy}>
        {busy ? t("materials.import.busy") : t("materials.import.submit")}
      </Button>
    </form>
  );
}
