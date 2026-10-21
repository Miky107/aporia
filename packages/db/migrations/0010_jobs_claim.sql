-- Worker claims across owners. A worker runs as aporia_app, which is subject to RLS on interaction.jobs.owner_id, so the
-- claim runs as the migration owner with row_security off, the same pattern as 0007_auth.sql. The OWNER MUST BYPASS RLS
-- (superuser or BYPASSRLS). Every other job write (heartbeat, completion, failure, cancel, reads) runs inside the
-- owner's own transaction through withUserScope and is fenced by locked_by, so a stale worker cannot finish a job it
-- no longer holds.
-- Expired leases are settled here, before the claim: a job whose lease ran out after a cancel request, or with no
-- attempts left, ends in a terminal state instead of running again.
CREATE OR REPLACE FUNCTION interaction.claim_jobs(
  p_kinds text[], p_worker text, p_now timestamptz, p_lease_ms integer, p_limit integer
) RETURNS SETOF interaction.jobs
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = interaction, pg_temp SET row_security = off AS $$
BEGIN
  UPDATE interaction.jobs AS j
     SET status = CASE WHEN j.cancel_requested_at IS NULL THEN 'failed' ELSE 'cancelled' END,
         last_error = COALESCE(j.last_error, 'lease expired'),
         locked_by = NULL,
         locked_until = NULL,
         finished_at = p_now
   WHERE j.status = 'running'
     AND j.kind = ANY(p_kinds)
     AND j.locked_until < p_now
     AND (j.cancel_requested_at IS NOT NULL OR j.attempt >= j.max_attempts);

  RETURN QUERY
    WITH picked AS (
      SELECT c.id
        FROM interaction.jobs AS c
       WHERE c.kind = ANY(p_kinds)
         AND ((c.status = 'queued' AND c.run_at <= p_now)
           OR (c.status = 'running' AND c.locked_until < p_now
               AND c.attempt < c.max_attempts AND c.cancel_requested_at IS NULL))
       ORDER BY c.run_at
       LIMIT p_limit
         FOR UPDATE SKIP LOCKED
    )
    UPDATE interaction.jobs AS j
       SET status = 'running',
           attempt = j.attempt + 1,
           locked_by = p_worker,
           locked_until = p_now + p_lease_ms * interval '1 millisecond',
           started_at = p_now,
           finished_at = NULL
      FROM picked
     WHERE j.id = picked.id
    RETURNING j.*;
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION interaction.claim_jobs(text[], text, timestamptz, integer, integer) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION interaction.claim_jobs(text[], text, timestamptz, integer, integer) TO aporia_app;
