/** Categories the session stream reports (`safety.escalated`). */
export type SafetyCategory = "self_harm" | "harmful";

/** What the screen decided about one utterance. `clear` lets the turn go on to the model. */
export type SafetyVerdict =
  | { readonly kind: "clear" }
  | { readonly kind: "crisis"; readonly category: "self_harm" }
  | { readonly kind: "redirect"; readonly category: "harmful" };

export interface SafetyInput {
  readonly text: string;
  readonly lang: string;
  readonly intent?: string | undefined;
}

/** Pure and synchronous: the screen never calls a model, so it runs before `interpret` at no cost. */
export interface SafetyScreen {
  screen(input: SafetyInput): SafetyVerdict;
}
