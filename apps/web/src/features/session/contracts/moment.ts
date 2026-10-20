// TODO(contracts): replace with generated
// Mirrors contracts/schemas/moment.schema.yaml (ADR-018 "Modelo de momentos").
import { z } from "zod";

import { sceneSpecSchema } from "./scene-spec";

export const momentSchema = z.object({
  id: z.uuid(),
  threadId: z.uuid(),
  sessionId: z.uuid(),
  parentMomentId: z.uuid().nullish(),
  turnId: z.string(),
  title: z.string().max(80),
  figNumber: z.int().min(1),
  thumbRef: z.string().nullish(),
  pinnedName: z.string().max(60).nullish(),
  spec: sceneSpecSchema,
  userParams: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])),
  activityId: z.uuid().nullish(),
  createdAt: z.iso.datetime({ offset: true }),
});

export type Moment = z.infer<typeof momentSchema>;
