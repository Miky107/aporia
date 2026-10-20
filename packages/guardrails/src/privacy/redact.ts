// IN-12 / PR-02: one-pass PII redaction. The same guard protects provider payloads and traces.
import type { GuardrailsConfig } from "../config/schema.js";
import { defineGuard, lift } from "../define.js";
import { redactPii, type PiiKind } from "../match/pii-scanner.js";
import { flag, pass } from "../results.js";
import { sample, type MetricSample } from "../metrics.js";
import type { Guard } from "../types.js";
import type { TurnInput } from "../input/turn-input.js";

type Counts = Readonly<Partial<Record<PiiKind, number>>>;

function redactionMetrics(counts: Counts): MetricSample[] {
  return Object.entries(counts).map(([kind, n]) => sample("pii_redaction_count", n, { kind }));
}

export const redactGuard = (id: string, cfg: GuardrailsConfig): Guard<string> => {
  const kinds: ReadonlySet<PiiKind> = new Set(cfg.privacy.redact);
  return defineGuard(id, (text) => {
    const r = redactPii(text, kinds);
    const kindsHit = Object.keys(r.counts);
    if (kindsHit.length === 0) return pass(text);
    return flag(r.text, { reasons: kindsHit.map((k) => `pii:${k}`), metrics: redactionMetrics(r.counts) });
  });
};

/** IN-12: redaction of the student's utterance before anything leaves the process. */
export const turnRedactGuard = (cfg: GuardrailsConfig): Guard<TurnInput> =>
  lift(redactGuard("IN-12", cfg), (t) => t.text, (t, text) => (text === t.text ? t : t.withText(text)));

/** PR-02: redaction of any outgoing payload / trace string. */
export const traceRedactGuard = (cfg: GuardrailsConfig): Guard<string> => redactGuard("PR-02", cfg);
