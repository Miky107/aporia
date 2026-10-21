import { useState } from "react";
import type { ReactNode, SyntheticEvent } from "react";

import { Button, TextField } from "../../design-system";
import { t } from "../../i18n/t";
import { credentialBody } from "./api";
import type { NewCredential, ProviderId } from "./api";
import {
  acceptsKey,
  connectsWithoutKey,
  endpointField,
  endpointPreset,
  fixedEndpoint,
  providerSpec,
} from "./providers";
import type { AddOutcome } from "./useModels";

type FormState = "idle" | "saving" | AddOutcome;

interface FieldProps {
  readonly provider: ProviderId;
  readonly value: string;
  readonly onChange: (value: string) => void;
}

function FormNote({
  provider,
  state,
}: {
  readonly provider: ProviderId;
  readonly state: FormState;
}): ReactNode {
  const local = connectsWithoutKey(provider);
  if (state === "saved") {
    return (
      <p className="privacy-status" role="status">
        {local ? t("models.form.connected") : t("models.add.saved")}
      </p>
    );
  }
  if (state !== "failed" && state !== "refused") return null;
  const text = local
    ? t("models.form.localFailed")
    : state === "refused"
      ? t("models.add.refused")
      : t("models.add.failed");
  return (
    <p className="privacy-notice" role="alert">
      {text}
    </p>
  );
}

/** The pasted key, for api_key providers: the registry's keyFormat as the placeholder. */
function KeyInput({ provider, value, onChange }: FieldProps): ReactNode {
  if (!acceptsKey(provider)) return null;
  return (
    <TextField
      label={t("models.add.apiKey")}
      hideLabel={false}
      hint={t("models.add.apiKeyHint")}
      type="password"
      autoComplete="off"
      spellCheck={false}
      placeholder={providerSpec(provider)?.keyFormat}
      required
      value={value}
      onChange={(event) => {
        onChange(event.target.value);
      }}
    />
  );
}

/** A fixed endpoint is shown, read-only, and never sent. */
function FixedEndpoint({ provider }: { readonly provider: ProviderId }): ReactNode {
  const url = fixedEndpoint(provider);
  if (url === undefined) return null;
  return (
    <TextField
      label={t("models.form.fixedEndpoint")}
      hideLabel={false}
      hint={t("models.form.fixedHint")}
      type="url"
      readOnly
      value={url}
    />
  );
}

function endpointHint(provider: ProviderId, preset: string | undefined): string {
  if (preset === undefined) return t("models.add.baseUrlHint");
  return connectsWithoutKey(provider)
    ? t("models.form.localHint", { url: preset })
    : t("models.add.presetHint", { url: preset });
}

/** required: no default, so it must be filled. optional: empty keeps the preset (a loopback one for local runtimes). */
function EndpointInput({ provider, value, onChange }: FieldProps): ReactNode {
  const endpoint = endpointField(provider);
  if (endpoint === "none") return <FixedEndpoint provider={provider} />;
  const preset = endpointPreset(provider);
  return (
    <TextField
      label={
        connectsWithoutKey(provider) ? t("models.form.localEndpoint") : t("models.add.baseUrl")
      }
      hideLabel={false}
      hint={endpointHint(provider, preset)}
      type="url"
      inputMode="url"
      placeholder={preset}
      required={endpoint === "required"}
      value={value}
      onChange={(event) => {
        onChange(event.target.value);
      }}
    />
  );
}

function submitLabel(provider: ProviderId, saving: boolean): string {
  if (acceptsKey(provider)) return saving ? t("models.add.saving") : t("models.add.submit");
  return saving ? t("models.form.connecting") : t("models.form.connect");
}

export interface CredentialFormProps {
  readonly provider: ProviderId;
  readonly onAdd: (input: NewCredential) => Promise<AddOutcome>;
}

/**
 * The api_key and none methods: a write-only key field (cleared once saved, never shown again) and the endpoint the
 * registry lets the learner choose. A provider whose only method is none asks for its local address alone.
 */
export function CredentialForm({ provider, onAdd }: CredentialFormProps): ReactNode {
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [state, setState] = useState<FormState>("idle");
  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    setState("saving");
    const input = credentialBody({ provider, apiKey: apiKey.trim(), baseUrl: baseUrl.trim() });
    void onAdd(input).then((outcome) => {
      setState(outcome);
      if (outcome !== "saved") return;
      setApiKey("");
      setBaseUrl("");
    });
  };
  const missingKey = acceptsKey(provider) && apiKey.trim() === "";
  return (
    <form className="models-credential" onSubmit={submit} aria-label={submitLabel(provider, false)}>
      <KeyInput provider={provider} value={apiKey} onChange={setApiKey} />
      <EndpointInput provider={provider} value={baseUrl} onChange={setBaseUrl} />
      {acceptsKey(provider) ? <p className="privacy-meta">{t("models.spendingHint")}</p> : null}
      <div className="privacy-actions">
        <Button type="submit" variant="primary" disabled={state === "saving" || missingKey}>
          {submitLabel(provider, state === "saving")}
        </Button>
      </div>
      <FormNote provider={provider} state={state} />
    </form>
  );
}
