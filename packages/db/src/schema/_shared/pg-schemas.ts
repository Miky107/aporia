import { pgSchema } from "drizzle-orm/pg-core";

// One PostgreSQL schema per bounded context (ADR-007, SPEC-14).
export const knowledge = pgSchema("knowledge");
export const learner = pgSchema("learner");
export const project = pgSchema("project");
export const interaction = pgSchema("interaction");
export const security = pgSchema("security");
export const ai = pgSchema("ai");
export const graph = pgSchema("graph");
