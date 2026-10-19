// TODO(contracts): replace with generated (contracts/schemas/utterance.schema.yaml)
import { z } from "zod";
import { uuidSchema } from "./common.js";

const voiceSchema = z.looseObject({
  audioRef: z.string().optional(),
  sttConfidence: z.number().optional(),
  words: z.array(z.looseObject({})).optional(),
  interrupted: z.boolean().optional(),
});

const gestureSchema = z.looseObject({
  kind: z.enum(["control_change", "stroke"]).optional(),
  param: z.string().optional(),
  value: z.unknown().optional(),
  polyline: z.array(z.tuple([z.number(), z.number()])).optional(),
});

export const utteranceBodySchema = z.strictObject({
  clientSeq: z.int().min(0),
  modality: z.enum(["text", "voice", "gesture"]),
  text: z.string().max(4000).optional(),
  lang: z.string().min(2),
  fromMomentId: uuidSchema.nullable().optional(),
  voice: voiceSchema.optional(),
  gesture: gestureSchema.optional(),
});
