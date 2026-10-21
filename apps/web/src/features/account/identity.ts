import type { AuthUser } from "../auth/authApi";

/** How the account is named in the interface: the display name when set, else the address. */
export function accountName(user: AuthUser | null): string {
  const name = user?.displayName?.trim();
  return name !== undefined && name !== "" ? name : (user?.email ?? "");
}

/** One letter for the avatar. Falls back to a neutral mark when there is no account yet. */
export function accountInitial(user: AuthUser | null): string {
  const first = accountName(user).charAt(0);
  return first === "" ? "·" : first.toLocaleUpperCase();
}
