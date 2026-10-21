import { useCallback, useEffect, useRef, useState } from "react";

import { listConsents, PrivacyApiError, updateConsent } from "./api";
import type { ConsentState } from "./api";

export type ConsentPurpose = ConsentState["purpose"];

/** Every purpose the contract knows, in the order the page shows them. */
export const CONSENT_PURPOSES: readonly ConsentPurpose[] = [
  "trace_content",
  "training_eval_use",
  "product_email",
  "voice_audio_retention",
];

export type ConsentsView =
  | { readonly kind: "loading" }
  | { readonly kind: "error"; readonly signedOut: boolean }
  | {
      readonly kind: "ready";
      readonly states: Readonly<Partial<Record<ConsentPurpose, ConsentState>>>;
      /** The policy version the server asks for now; every change names it, whatever the earlier choice named. */
      readonly policyVersion: number;
    };

export interface ConsentsControls {
  readonly view: ConsentsView;
  readonly saving: ConsentPurpose | null;
  readonly failed: ConsentPurpose | null;
  readonly reload: () => void;
  readonly toggle: (purpose: ConsentPurpose) => void;
}

function byPurpose(states: readonly ConsentState[]): Partial<Record<ConsentPurpose, ConsentState>> {
  const map: Partial<Record<ConsentPurpose, ConsentState>> = {};
  for (const state of states) {
    map[state.purpose] = state;
  }
  return map;
}

/** Consent per purpose. A purpose with no recorded choice reads as off. Each change waits for the server. */
export function useConsents(): ConsentsControls {
  const [view, setView] = useState<ConsentsView>({ kind: "loading" });
  const [saving, setSaving] = useState<ConsentPurpose | null>(null);
  const [failed, setFailed] = useState<ConsentPurpose | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;

  const reload = useCallback(() => {
    setView({ kind: "loading" });
    listConsents().then(
      (list) => {
        setView({
          kind: "ready",
          states: byPurpose(list.items),
          policyVersion: list.policyVersion,
        });
      },
      (error: unknown) => {
        setView({
          kind: "error",
          signedOut: error instanceof PrivacyApiError && error.status === 401,
        });
      },
    );
  }, []);

  const toggle = useCallback((purpose: ConsentPurpose) => {
    const current = viewRef.current;
    if (current.kind !== "ready") {
      return;
    }
    const known = current.states[purpose];
    setSaving(purpose);
    setFailed(null);
    updateConsent({
      purpose,
      granted: !(known?.granted ?? false),
      policyVersion: current.policyVersion,
    })
      .then(
        (state) => {
          setView((latest) =>
            latest.kind === "ready"
              ? { ...latest, states: { ...latest.states, [purpose]: state } }
              : latest,
          );
        },
        () => {
          setFailed(purpose);
        },
      )
      .finally(() => {
        setSaving(null);
      });
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return { view, saving, failed, reload, toggle };
}
