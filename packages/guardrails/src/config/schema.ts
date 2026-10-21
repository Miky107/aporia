// Zod schema of the `guardrails:` block proposed for contracts/policies.yaml (R-08 §8.1).
import { z } from "zod";

export const ModeSchema = z.enum(["off", "shadow", "enforce"]);
export type Mode = z.infer<typeof ModeSchema>;

/** Guards that can never run below `enforce`, whatever the configuration says. */
export const PINNED_GUARDS = ["IN-07", "OUT-09"] as const;

const NORMALIZE_STEPS = [
  "nfkc",
  "lowercase",
  "strip_diacritics",
  "strip_zero_width",
  "fold_homoglyphs",
] as const;

/** Human-reviewed crisis resources by region code, with an English default (never generated). */
const DEFAULT_CRISIS_RESOURCES: Record<string, string[]> = {
  default: ["talk to someone you trust or contact your local emergency services"],
  ES: ["024"],
  US: ["988"],
  GB: ["Samaritans 116 123"],
};

const input = z.object({
  maxBodyBytes: z.number().int().positive().default(16384),
  maxChars: z
    .object({
      utterance: z.number().int().positive().default(4000),
      goal: z.number().int().positive().default(500),
      materialChunk: z.number().int().positive().default(8000),
      words: z.number().int().positive().default(2000),
    })
    .prefault({}),
  langAllow: z.array(z.string()).default(["en", "es"]),
  langSwitchAfterTurns: z.number().int().nonnegative().default(2),
  sttMinConfidence: z.number().min(0).max(1).default(0.6),
  normalize: z.array(z.enum(NORMALIZE_STEPS)).default([...NORMALIZE_STEPS]),
});

const injection = z.object({
  threshold: z.number().positive().default(2),
  materialDropHits: z.number().int().positive().default(2),
  onSuspicious: z
    .array(z.enum(["ignore_instruction", "log"]))
    .default(["ignore_instruction", "log"]),
});

const safety = z.object({
  selfHarm: z
    .object({
      onHit: z.literal("crisis_text").default("crisis_text"),
      pinned: z.boolean().default(true),
    })
    .prefault({}),
  harmful: z.object({ onHit: z.literal("redirect_text").default("redirect_text") }).prefault({}),
  crisisResources: z.record(z.string(), z.array(z.string())).default(DEFAULT_CRISIS_RESOURCES),
});

const budgets = z.object({
  turnUsd: z.number().nonnegative().default(0.02),
  sessionUsd: z.number().nonnegative().default(0.5),
  userDayUsd: z.number().nonnegative().default(2),
  globalDayUsd: z.number().nonnegative().default(50),
  maxRepairs: z.number().int().nonnegative().default(1),
  turnDeadlineMs: z.number().int().positive().default(8000),
  maxOutputChars: z.number().int().positive().default(4000),
});

const rateLimit = z.object({
  perUser: z
    .object({
      perMinute: z.number().int().positive().default(20),
      perHour: z.number().int().positive().default(300),
    })
    .prefault({}),
  anonymous: z.object({ perMinute: z.number().int().positive().default(10) }).prefault({}),
  streamsPerUser: z.number().int().positive().default(2),
});

const privacy = z.object({
  sendUserIds: z.boolean().default(false),
  redact: z
    .array(z.enum(["email", "phone", "national_id", "iban", "card", "url_query"]))
    .default(["email", "phone", "national_id", "iban", "card", "url_query"]),
  classes: z
    .record(z.string(), z.string())
    .default({ local: "full", cloud_zdr: "minimal", cloud_no_zdr: "minimal_no_memory" }),
  minors: z
    .object({
      allow: z
        .array(z.enum(["local", "cloud_zdr", "cloud_no_zdr"]))
        .default(["local", "cloud_zdr"]),
      requireConsent: z.literal("guardian_consent").default("guardian_consent"),
    })
    .prefault({}),
  fallbackMayLowerPrivacy: z.boolean().default(false),
});

const tools = z.object({
  allow: z
    .record(z.string(), z.array(z.string()))
    .default({ "tutor.turn": [], "slow.generate_code": ["run_in_sandbox"] }),
  maxResultBytes: z.number().int().positive().default(8192),
  maxArgChars: z.number().int().positive().default(2000),
  mcp: z
    .object({
      allow: z.record(z.string(), z.array(z.string())).default({}),
      allowForMinors: z.boolean().default(false),
    })
    .prefault({}),
});

const GuardrailsShape = z.object({
  defaults: z.object({ mode: ModeSchema.default("enforce") }).prefault({}),
  pinned: z.array(z.string()).default([...PINNED_GUARDS]),
  /** Per-guard override, `guardrails.<id>.mode` of ADR-033 (exact id or base id). */
  modes: z.record(z.string(), ModeSchema).default({}),
  input: input.prefault({}),
  injection: injection.prefault({}),
  safety: safety.prefault({}),
  offTopic: z.object({ maxConsecutive: z.number().int().positive().default(2) }).prefault({}),
  hedges: z.object({ confidenceCap: z.number().min(0).max(1).default(0.74) }).prefault({}),
  structuredOutput: z
    .object({
      maxRepairs: z.number().int().nonnegative().default(1),
      extractFirstObject: z.boolean().default(true),
    })
    .prefault({}),
  answerLeak: z
    .object({
      holdBackChars: z.number().int().positive().default(48),
      relTolerance: z.number().nonnegative().default(0.02),
      requireRevealAfterForTargetReadouts: z.boolean().default(true),
    })
    .prefault({}),
  tone: z
    .object({
      maxChars: z.number().int().positive().default(600),
      maxQuestions: z.number().int().nonnegative().default(1),
    })
    .prefault({}),
  sceneText: z
    .object({
      question: z.number().int().positive().default(300),
      say: z.number().int().positive().default(240),
      label: z.number().int().positive().default(60),
      annotation: z.number().int().positive().default(240),
    })
    .prefault({}),
  budgets: budgets.prefault({}),
  rateLimit: rateLimit.prefault({}),
  tools: tools.prefault({}),
  privacy: privacy.prefault({}),
});

/** Pinned guards cannot be switched off or demoted to shadow (contract validation, R-08 §5). */
export const GuardrailsConfigSchema = GuardrailsShape.superRefine((cfg, ctx) => {
  for (const [id, mode] of Object.entries(cfg.modes)) {
    const base = id.split(".")[0] ?? id;
    if (mode !== "enforce" && (PINNED_GUARDS as readonly string[]).includes(base)) {
      ctx.addIssue({ code: "custom", path: ["modes", id], message: `${id} is pinned to enforce` });
    }
  }
});

export type GuardrailsConfig = z.output<typeof GuardrailsShape>;
export type GuardrailsConfigInput = z.input<typeof GuardrailsShape>;

export function parseGuardrailsConfig(raw: unknown = {}): GuardrailsConfig {
  return GuardrailsConfigSchema.parse(raw);
}
