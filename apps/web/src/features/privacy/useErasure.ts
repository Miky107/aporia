import { useCallback, useEffect, useState } from "react";

import type { MessageKey } from "../../i18n/en";
import { cancelErasure, getErasure, PrivacyApiError, requestErasure } from "./api";
import type { Erasure } from "./api";
import { readErasure, writeErasure } from "./privacyStorage";

export type ErasureStatus = Erasure["status"];

export type ErasureView =
  | { readonly kind: "idle" }
  | { readonly kind: "confirm" }
  | { readonly kind: "requesting" }
  | {
      readonly kind: "record";
      readonly id: string;
      readonly status: ErasureStatus;
      readonly graceUntil: string;
    };

export interface ErasureControls {
  readonly view: ErasureView;
  readonly notice: MessageKey | null;
  /** True once the sessions were revoked (right after the request) or a read came back 401. */
  readonly signedOut: boolean;
  readonly cancelling: boolean;
  readonly open: () => void;
  readonly close: () => void;
  readonly confirm: () => void;
  readonly cancel: () => void;
}

function statusOf(error: unknown): number | null {
  return error instanceof PrivacyApiError ? error.status : null;
}

function viewOf(erasure: Erasure): ErasureView {
  writeErasure(
    erasure.status === "pending" ? { id: erasure.id, graceUntil: erasure.graceUntil } : null,
  );
  return { kind: "record", id: erasure.id, status: erasure.status, graceUntil: erasure.graceUntil };
}

function initialView(): ErasureView {
  const stored = readErasure();
  return stored === null ? { kind: "idle" } : { kind: "record", ...stored, status: "pending" };
}

function cancelNotice(status: number | null): MessageKey {
  return status === 409 ? "privacy.erase.tooLate" : "privacy.erase.error";
}

/** Read once on load: the stored record shows at once, then the server's answer replaces it when there is one. */
function useResume(
  view: ErasureView,
  setView: (view: ErasureView) => void,
  setSignedOut: (value: boolean) => void,
): void {
  const resumeId = view.kind === "record" && view.status === "pending" ? view.id : null;
  const [first] = useState(resumeId);
  useEffect(() => {
    if (first === null) {
      return;
    }
    getErasure(first).then(
      (erasure) => {
        setView(viewOf(erasure));
      },
      (error: unknown) => {
        const status = statusOf(error);
        if (status === 401) setSignedOut(true);
        if (status === 404) {
          writeErasure(null);
          setView({ kind: "idle" });
        }
      },
    );
  }, [first, setView, setSignedOut]);
}

/** Account erasure: a strong confirmation, then a pending record with its grace date and a way to cancel. */
export function useErasure(): ErasureControls {
  const [view, setView] = useState<ErasureView>(initialView);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  useResume(view, setView, setSignedOut);

  const open = useCallback(() => {
    setNotice(null);
    setView({ kind: "confirm" });
  }, []);
  const close = useCallback(() => {
    setView({ kind: "idle" });
  }, []);

  const confirm = useCallback(() => {
    setView({ kind: "requesting" });
    requestErasure({ scope: "account" }).then(
      (erasure) => {
        setSignedOut(true);
        setView(viewOf(erasure));
      },
      (error: unknown) => {
        setView({ kind: "idle" });
        setNotice(statusOf(error) === 401 ? "privacy.signedOut" : "privacy.erase.error");
      },
    );
  }, []);

  const cancel = useCallback(() => {
    if (view.kind !== "record") {
      return;
    }
    setCancelling(true);
    setNotice(null);
    cancelErasure(view.id)
      .then(
        (erasure) => {
          setView(viewOf(erasure));
        },
        (error: unknown) => {
          const status = statusOf(error);
          if (status === 401) {
            setSignedOut(true);
          } else {
            setNotice(cancelNotice(status));
          }
        },
      )
      .finally(() => {
        setCancelling(false);
      });
  }, [view]);

  return { view, notice, signedOut, cancelling, open, close, confirm, cancel };
}
