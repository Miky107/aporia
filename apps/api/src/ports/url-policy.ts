/** Decides whether a learner-supplied provider base URL may be stored and later called (SSRF policy, TL-03). */
export interface UrlPolicy {
  /** Reasons the URL is refused; empty when it is acceptable. */
  violations(url: string): Promise<readonly string[]>;
}
