// TODO(contracts): replace with generated
import { z } from "zod";

export const uuidSchema = z.uuid();
export const isoDateTimeSchema = z.iso.datetime();

export const sessionParamsSchema = z.object({ sessionId: uuidSchema });
export const threadParamsSchema = z.object({ threadId: uuidSchema });
export const momentParamsSchema = z.object({ sessionId: uuidSchema, momentId: uuidSchema });
