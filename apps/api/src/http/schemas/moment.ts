// TODO(contracts): replace with generated (openapi.yaml /moments focus and pin)
import { z } from "zod";

export const pinMomentBodySchema = z
  .object({ name: z.string().max(60).optional() })
  .default({});
