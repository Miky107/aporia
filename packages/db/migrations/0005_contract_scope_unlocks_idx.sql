-- Serves the frontier projector's max(unlocks) lookup as a one-row index scan,
-- and pins.history() (moment_id, pinned_at) as an index range scan.
CREATE INDEX "contract_scope_contract_unlocks_idx" ON "knowledge"."contract_scope" USING btree ("contract_id","unlocks" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "moment_pins_moment_id_pinned_at_idx" ON "interaction"."moment_pins" USING btree ("moment_id","pinned_at");
