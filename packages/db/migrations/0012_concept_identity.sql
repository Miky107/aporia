CREATE TABLE "graph"."concept_links" (
	"id" uuid PRIMARY KEY NOT NULL,
	"learner_id" uuid NOT NULL,
	"node_a_id" uuid NOT NULL,
	"node_b_id" uuid NOT NULL,
	"relation" text NOT NULL,
	"mapping" text,
	"status" text NOT NULL,
	"score" real,
	"origin" text NOT NULL,
	"suggested_event_id" text NOT NULL,
	"decided_event_id" text,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone,
	CONSTRAINT "graph_concept_links_pair_relation_unique" UNIQUE("learner_id","node_a_id","node_b_id","relation"),
	CONSTRAINT "graph_concept_links_relation_check" CHECK (relation in ('same_concept', 'prerequisite', 'analogy', 'contrasts_with')),
	CONSTRAINT "graph_concept_links_status_check" CHECK (status in ('suggested', 'confirmed', 'rejected')),
	CONSTRAINT "graph_concept_links_origin_check" CHECK (origin in ('system', 'joint')),
	CONSTRAINT "graph_concept_links_distinct_nodes_check" CHECK (node_a_id <> node_b_id),
	CONSTRAINT "graph_concept_links_symmetric_order_check" CHECK (relation not in ('same_concept', 'contrasts_with') or node_a_id < node_b_id),
	CONSTRAINT "graph_concept_links_analogy_mapping_check" CHECK (relation <> 'analogy' or (mapping is not null and btrim(mapping) <> '')),
	CONSTRAINT "graph_concept_links_score_check" CHECK ((score is null or (score >= -1 and score <= 1)) and (origin <> 'joint' or score is null))
);
--> statement-breakpoint
ALTER TABLE "graph"."nodes" ADD COLUMN "canonical_key" text;--> statement-breakpoint
ALTER TABLE "graph"."nodes" ADD COLUMN "embedding_model" text;--> statement-breakpoint
ALTER TABLE "graph"."nodes" ADD COLUMN "embedding_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "graph"."concept_links" ADD CONSTRAINT "concept_links_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "learner"."learners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graph"."concept_links" ADD CONSTRAINT "concept_links_suggested_event_id_events_id_fk" FOREIGN KEY ("suggested_event_id") REFERENCES "interaction"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graph"."concept_links" ADD CONSTRAINT "concept_links_decided_event_id_events_id_fk" FOREIGN KEY ("decided_event_id") REFERENCES "interaction"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graph"."concept_links" ADD CONSTRAINT "graph_concept_links_node_a_fk" FOREIGN KEY ("learner_id","node_a_id") REFERENCES "graph"."nodes"("learner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "graph"."concept_links" ADD CONSTRAINT "graph_concept_links_node_b_fk" FOREIGN KEY ("learner_id","node_b_id") REFERENCES "graph"."nodes"("learner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "graph_concept_links_learner_status_idx" ON "graph"."concept_links" USING btree ("learner_id","status","recorded_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "graph_concept_links_learner_node_b_idx" ON "graph"."concept_links" USING btree ("learner_id","node_b_id");--> statement-breakpoint
CREATE INDEX "graph_concept_links_suggested_event_id_idx" ON "graph"."concept_links" USING btree ("suggested_event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "graph_nodes_learner_concept_key_unique" ON "graph"."nodes" USING btree ("learner_id","canonical_key") WHERE kind = 'concept';--> statement-breakpoint
SELECT security.apply_rls('graph.concept_links', 'learner_id = security.current_learner_id()');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON graph.concept_links TO aporia_app;
