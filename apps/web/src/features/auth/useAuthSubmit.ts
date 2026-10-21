import type { SyntheticEvent } from "react";
import { useState } from "react";

export interface AuthSubmit {
  readonly busy: boolean;
  /** The last failure as thrown, so a page can both word it and branch on its problem code. Null after success. */
  readonly failure: unknown;
  readonly onSubmit: (event: SyntheticEvent<HTMLFormElement>) => void;
}

/**
 * The submit lifecycle every auth form shares: prevent the native post, mark busy, clear the last failure, run the
 * action, keep what it threw. The page decides what success means inside `action`.
 */
export function useAuthSubmit(action: () => Promise<void>): AuthSubmit {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);

  const run = async (): Promise<void> => {
    setBusy(true);
    setFailure(null);
    try {
      await action();
    } catch (error) {
      setFailure(error ?? new Error("failed"));
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (event: SyntheticEvent<HTMLFormElement>): void => {
    event.preventDefault();
    void run();
  };

  return { busy, failure, onSubmit };
}
