import { useStore } from "zustand";
import type { StoreApi } from "zustand/vanilla";
import { createStore } from "zustand/vanilla";

import { ApiError } from "../session/api/http";
import { clearAllThreads } from "../thread/threadPersistence";
import { currentUser, login, logout } from "./authApi";
import type { AuthLoginRequest, AuthUser } from "./authApi";

/** Busy answers (429, 503) are retried this many times before the check gives up. */
const BUSY_RETRIES = 2;
const MAX_WAIT_MS = 5000;

/** How long to wait before asking again, or null when the failure is final (401, network, anything else). */
function busyWaitMs(error: unknown, attempt: number): number | null {
  if (!(error instanceof ApiError) || (error.status !== 429 && error.status !== 503)) {
    return null;
  }
  if (attempt >= BUSY_RETRIES) {
    return null;
  }
  const seconds = error.retryAfterSeconds ?? attempt + 1;
  return Math.min(seconds * 1000, MAX_WAIT_MS);
}

/**
 * Who is signed in. A rate-limited or briefly unavailable API is asked again, so several tabs or a quick reload do
 * not show a signed-in learner the sign-in page; every other failure is final.
 */
async function checkSession(): Promise<AuthUser> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await currentUser();
    } catch (error) {
      const wait = busyWaitMs(error, attempt);
      if (wait === null) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
}

/** `unknown` until the first session check finishes; the gate shows nothing protected until then. */
export type AuthStatus = "unknown" | "signedOut" | "signedIn";

export interface AuthState {
  readonly status: AuthStatus;
  readonly user: AuthUser | null;
  /** Asks the API who is signed in, retrying busy answers. Any final failure ends in signed out (fails closed). */
  readonly refresh: () => Promise<void>;
  /** Signs in. Rejects with the API error and leaves the state as it was, so the form can explain it. */
  readonly signIn: (input: AuthLoginRequest) => Promise<void>;
  /** Ends the session. The local state becomes signed out even when the API call fails. */
  readonly signOut: () => Promise<void>;
}

export const authStore: StoreApi<AuthState> = createStore<AuthState>()((set) => ({
  status: "unknown",
  user: null,
  refresh: async () => {
    try {
      const user = await checkSession();
      set({ status: "signedIn", user });
    } catch {
      set({ status: "signedOut", user: null });
    }
  },
  signIn: async (input) => {
    const user = await login(input);
    set({ status: "signedIn", user });
  },
  signOut: async () => {
    try {
      await logout();
    } catch {
      // The local session ends regardless: a failed call must not leave the learner looking signed in.
    }
    clearAllThreads(window.localStorage);
    set({ status: "signedOut", user: null });
  },
}));

/** The shared auth state. Components read it through this hook so every consumer sees one session. */
export function useAuth(): AuthState {
  return useStore(authStore);
}
