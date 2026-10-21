import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";

import { Button } from "./Button";
import "./ConfirmPanel.css";

export interface ConfirmPanelProps {
  readonly title: string;
  /** What happens if the person confirms, in plain words. */
  readonly body: ReactNode;
  readonly confirmLabel: string;
  readonly cancelLabel: string;
  /** When set, confirming needs this exact phrase typed first (strong confirmation). */
  readonly phrase?: { readonly label: string; readonly value: string };
  readonly busy?: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/**
 * An inline confirmation that opens in place of the action it guards. Focus starts on the safe choice;
 * Escape cancels. The caller returns focus to the control that opened it.
 */
export function ConfirmPanel(props: ConfirmPanelProps): ReactNode {
  const titleId = useId();
  const phraseId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [typed, setTyped] = useState("");
  useEffect(() => {
    cancelRef.current?.focus();
  }, []);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === "Escape") {
      event.stopPropagation();
      props.onCancel();
    }
  };
  const ready = props.phrase === undefined || typed.trim() === props.phrase.value;
  return (
    <div className="confirm" role="alertdialog" aria-labelledby={titleId} onKeyDown={onKeyDown}>
      <p className="confirm__title" id={titleId}>
        {props.title}
      </p>
      <div className="confirm__body">{props.body}</div>
      {props.phrase === undefined ? null : (
        <div className="confirm__phrase">
          <label htmlFor={phraseId}>{props.phrase.label}</label>
          <input
            id={phraseId}
            value={typed}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => {
              setTyped(event.target.value);
            }}
          />
        </div>
      )}
      <div className="confirm__actions">
        <Button ref={cancelRef} onClick={props.onCancel}>
          {props.cancelLabel}
        </Button>
        <Button
          variant="primary"
          className="confirm__go"
          disabled={!ready || props.busy === true}
          onClick={props.onConfirm}
        >
          {props.confirmLabel}
        </Button>
      </div>
    </div>
  );
}
