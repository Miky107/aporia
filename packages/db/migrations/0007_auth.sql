-- Opaque-token authentication (ADR-037): identity tables in the auth schema, RLS, definer lookups and grants.
-- The citext extension and the auth schema come first: drizzle-kit emits neither.
CREATE EXTENSION IF NOT EXISTS citext;--> statement-breakpoint
CREATE SCHEMA IF NOT EXISTS "auth";--> statement-breakpoint
CREATE TABLE "auth"."users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" "citext" NOT NULL,
	"verified_at" timestamp with time zone,
	"display_name" text,
	"tenant_id" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "auth"."password_credentials" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"algorithm" text DEFAULT 'argon2id' NOT NULL,
	"params" jsonb NOT NULL,
	"hash" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auth_password_credentials_algorithm_check" CHECK ("auth"."password_credentials"."algorithm" = 'argon2id')
);
--> statement-breakpoint
CREATE TABLE "auth"."oauth_identities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"subject" text NOT NULL,
	"email" "citext" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auth_oauth_identities_provider_subject_unique" UNIQUE("provider","subject"),
	CONSTRAINT "auth_oauth_identities_provider_check" CHECK ("auth"."oauth_identities"."provider" in ('google', 'github'))
);
--> statement-breakpoint
CREATE TABLE "auth"."sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" "bytea" NOT NULL,
	"user_agent_hash" "bytea",
	"ip_hash" "bytea",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	"idle_expires_at" timestamp with time zone NOT NULL,
	"absolute_expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "sessions_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "auth_sessions_token_hash_length" CHECK (octet_length("auth"."sessions"."token_hash") = 32)
);
--> statement-breakpoint
CREATE TABLE "auth"."one_time_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"purpose" text NOT NULL,
	"token_hash" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	CONSTRAINT "one_time_tokens_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "auth_one_time_tokens_purpose_check" CHECK ("auth"."one_time_tokens"."purpose" in ('verify_email', 'reset_password')),
	CONSTRAINT "auth_one_time_tokens_token_hash_length" CHECK (octet_length("auth"."one_time_tokens"."token_hash") = 32)
);
--> statement-breakpoint
CREATE TABLE "auth"."personal_access_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"scopes" text[] NOT NULL,
	"token_hash" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "personal_access_tokens_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "auth_personal_access_tokens_name_length" CHECK (char_length("auth"."personal_access_tokens"."name") between 1 and 80),
	CONSTRAINT "auth_personal_access_tokens_scopes_check" CHECK (cardinality("auth"."personal_access_tokens"."scopes") >= 1 and "auth"."personal_access_tokens"."scopes" <@ array['read', 'write']::text[]),
	CONSTRAINT "auth_personal_access_tokens_token_hash_length" CHECK (octet_length("auth"."personal_access_tokens"."token_hash") = 32)
);
--> statement-breakpoint
ALTER TABLE "auth"."password_credentials" ADD CONSTRAINT "password_credentials_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth"."oauth_identities" ADD CONSTRAINT "oauth_identities_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth"."sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth"."one_time_tokens" ADD CONSTRAINT "one_time_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth"."personal_access_tokens" ADD CONSTRAINT "personal_access_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auth_oauth_identities_user_id_idx" ON "auth"."oauth_identities" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "auth_sessions_user_id_idx" ON "auth"."sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "auth_sessions_user_id_active_idx" ON "auth"."sessions" USING btree ("user_id") WHERE "auth"."sessions"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "auth_one_time_tokens_user_id_idx" ON "auth"."one_time_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "auth_personal_access_tokens_user_id_idx" ON "auth"."personal_access_tokens" USING btree ("user_id");

-- Row-level security. The account is the scope: auth.users by id, every other auth table by user_id (ADR-037 section 8).
SELECT security.apply_rls('auth.users', 'id = security.current_user_id()');--> statement-breakpoint
SELECT security.apply_rls('auth.password_credentials', 'user_id = security.current_user_id()');--> statement-breakpoint
SELECT security.apply_rls('auth.oauth_identities', 'user_id = security.current_user_id()');--> statement-breakpoint
SELECT security.apply_rls('auth.sessions', 'user_id = security.current_user_id()');--> statement-breakpoint
SELECT security.apply_rls('auth.one_time_tokens', 'user_id = security.current_user_id()');--> statement-breakpoint
SELECT security.apply_rls('auth.personal_access_tokens', 'user_id = security.current_user_id()');--> statement-breakpoint

-- SECURITY DEFINER functions for the requests that run before any account is known (sign-in by email or session
-- token, one-time links, OAuth callbacks) and for the two touch writes that carry no account id.
-- They run as the migration owner, so the OWNER MUST BYPASS RLS (superuser or BYPASSRLS): the test and development
-- databases migrate as a superuser. SET row_security = off makes a non-bypassing owner fail loudly instead of
-- silently returning no rows. Each function is executable by aporia_app only.
-- The citext operator is named explicitly: search_path excludes public, and without it the comparison would fall back
-- to case-sensitive text equality through citext's implicit cast.
CREATE OR REPLACE FUNCTION auth.find_account_by_email(p_email citext) RETURNS SETOF auth.users
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = auth, pg_temp SET row_security = off AS $$
  SELECT u.* FROM auth.users AS u WHERE u.email OPERATOR(public.=) p_email
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION auth.find_account_by_oauth_subject(p_provider text, p_subject text) RETURNS SETOF auth.users
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = auth, pg_temp SET row_security = off AS $$
  SELECT u.* FROM auth.users AS u
    JOIN auth.oauth_identities AS o ON o.user_id = u.id
   WHERE o.provider = p_provider AND o.subject = p_subject
$$;--> statement-breakpoint
-- Returns revoked and expired rows as they are: the caller compares revoked_at and the expiries (ADR-037 section 2).
CREATE OR REPLACE FUNCTION auth.resolve_session(p_token_hash bytea) RETURNS SETOF auth.sessions
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = auth, pg_temp SET row_security = off AS $$
  SELECT s.* FROM auth.sessions AS s WHERE s.token_hash = p_token_hash
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION auth.resolve_personal_token(p_token_hash bytea) RETURNS SETOF auth.personal_access_tokens
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = auth, pg_temp SET row_security = off AS $$
  SELECT t.* FROM auth.personal_access_tokens AS t WHERE t.token_hash = p_token_hash
$$;--> statement-breakpoint
-- Atomic single use: the row is marked consumed only if it is unused, unexpired and of the requested purpose.
CREATE OR REPLACE FUNCTION auth.consume_one_time_token(p_token_hash bytea, p_purpose text, p_now timestamptz)
  RETURNS SETOF uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = auth, pg_temp SET row_security = off AS $$
BEGIN
  RETURN QUERY
    UPDATE auth.one_time_tokens AS t
       SET consumed_at = p_now
     WHERE t.token_hash = p_token_hash
       AND t.purpose = p_purpose
       AND t.consumed_at IS NULL
       AND t.expires_at > p_now
    RETURNING t.user_id;
END;
$$;--> statement-breakpoint
-- Batch touch of last_seen_at and the idle expiry. Only active sessions change, and the idle expiry never passes
-- the absolute expiry. Input: [{"session_id", "last_seen_at", "idle_expires_at"}].
CREATE OR REPLACE FUNCTION auth.touch_sessions(p_touches jsonb) RETURNS void
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = auth, pg_temp SET row_security = off AS $$
  UPDATE auth.sessions AS s
     SET last_seen_at = t.last_seen_at,
         idle_expires_at = LEAST(t.idle_expires_at, s.absolute_expires_at)
    FROM jsonb_to_recordset(p_touches) AS t(session_id uuid, last_seen_at timestamptz, idle_expires_at timestamptz)
   WHERE s.id = t.session_id AND s.revoked_at IS NULL
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION auth.touch_personal_token(p_token_id uuid, p_used_at timestamptz) RETURNS void
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = auth, pg_temp SET row_security = off AS $$
  UPDATE auth.personal_access_tokens SET last_used_at = p_used_at
   WHERE id = p_token_id AND revoked_at IS NULL
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION auth.find_account_by_email(citext) FROM PUBLIC;--> statement-breakpoint
REVOKE ALL ON FUNCTION auth.find_account_by_oauth_subject(text, text) FROM PUBLIC;--> statement-breakpoint
REVOKE ALL ON FUNCTION auth.resolve_session(bytea) FROM PUBLIC;--> statement-breakpoint
REVOKE ALL ON FUNCTION auth.resolve_personal_token(bytea) FROM PUBLIC;--> statement-breakpoint
REVOKE ALL ON FUNCTION auth.consume_one_time_token(bytea, text, timestamptz) FROM PUBLIC;--> statement-breakpoint
REVOKE ALL ON FUNCTION auth.touch_sessions(jsonb) FROM PUBLIC;--> statement-breakpoint
REVOKE ALL ON FUNCTION auth.touch_personal_token(uuid, timestamptz) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION auth.find_account_by_email(citext) TO aporia_app;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION auth.find_account_by_oauth_subject(text, text) TO aporia_app;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION auth.resolve_session(bytea) TO aporia_app;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION auth.resolve_personal_token(bytea) TO aporia_app;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION auth.consume_one_time_token(bytea, text, timestamptz) TO aporia_app;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION auth.touch_sessions(jsonb) TO aporia_app;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION auth.touch_personal_token(uuid, timestamptz) TO aporia_app;--> statement-breakpoint

-- Grants: the application role reaches auth through RLS only (no BYPASSRLS, owns nothing).
GRANT USAGE ON SCHEMA auth TO aporia_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA auth TO aporia_app;
