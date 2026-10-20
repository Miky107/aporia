/** The privacy class a tenancy routes under: `cloud` admits cloud-hosted models, `local_only` admits none. */
export type PrivacyClass = "cloud" | "local_only";

/** A profile whose contract admits any cloud-hosted privacy (`cloud` or `zdr`) runs as `cloud`; otherwise `local_only`. */
export function privacyForProfile(allowPrivacy: readonly string[]): PrivacyClass {
  return allowPrivacy.some((privacy) => privacy === "cloud" || privacy === "zdr") ? "cloud" : "local_only";
}
