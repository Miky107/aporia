export const MATERIAL_REJECTION_CODES = [
  "too-large",
  "unsupported-type",
  "empty",
  "url-invalid",
  "url-blocked",
  "fetch-failed",
  "git-url-not-allowed",
  "git-failed",
] as const;

export type MaterialRejectionCode = (typeof MATERIAL_REJECTION_CODES)[number];

/** HTTP status for each rejection. The routes map from here, so the status never drifts from the code. */
export const MATERIAL_REJECTION_STATUS: Readonly<Record<MaterialRejectionCode, number>> = {
  "too-large": 413,
  "unsupported-type": 415,
  empty: 422,
  "url-invalid": 422,
  "url-blocked": 422,
  "fetch-failed": 502,
  "git-url-not-allowed": 422,
  "git-failed": 502,
};

/**
 * A learner-facing refusal. `detail` carries policy violations or limits, never internal hosts or stack traces.
 */
export class MaterialRejected extends Error {
  readonly code: MaterialRejectionCode;
  readonly status: number;
  readonly detail: readonly string[];

  constructor(code: MaterialRejectionCode, message: string, detail: readonly string[] = []) {
    super(message);
    this.name = "MaterialRejected";
    this.code = code;
    this.status = MATERIAL_REJECTION_STATUS[code];
    this.detail = detail;
  }
}
