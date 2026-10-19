-- Extensions and pg schemas. drizzle-kit does not emit CREATE SCHEMA for pgSchema(), so it lives here.
CREATE EXTENSION IF NOT EXISTS vector;--> statement-breakpoint
CREATE SCHEMA IF NOT EXISTS "knowledge";--> statement-breakpoint
CREATE SCHEMA IF NOT EXISTS "learner";--> statement-breakpoint
CREATE SCHEMA IF NOT EXISTS "project";--> statement-breakpoint
CREATE SCHEMA IF NOT EXISTS "interaction";--> statement-breakpoint
CREATE SCHEMA IF NOT EXISTS "security";
