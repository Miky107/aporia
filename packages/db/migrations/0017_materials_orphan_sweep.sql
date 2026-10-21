-- The orphan sweep (ADR-042, open question 9) finds blobs whose material row is gone, across every owner. It runs as the
-- system, not as an owner, so it cannot use the owner-scoped materials reads. This function answers one question: which
-- of these blob keys still belong to a material row. It returns keys only, never row content.
-- The function runs as the migration owner, so the OWNER MUST BYPASS RLS (superuser or BYPASSRLS), as in 0007 and 0010.
-- SET row_security = off makes a non-bypassing owner fail loudly instead of silently seeing no rows. It is executable by
-- aporia_app only.
CREATE OR REPLACE FUNCTION materials.existing_blob_keys(p_keys text[])
RETURNS TABLE(blob_key text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = materials, pg_temp SET row_security = off AS $$
  SELECT d.blob_key
    FROM materials.documents AS d
   WHERE d.blob_key = ANY(p_keys)
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION materials.existing_blob_keys(text[]) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION materials.existing_blob_keys(text[]) TO aporia_app;
