-- Phase 2.2 C1 / S15 — password recovery tokens (additive; does not alter S00–S14)
-- Authority: ADR-034 staged SQL. Apply only to approved disposable databases.
\set ON_ERROR_STOP on

CREATE TABLE public.password_recovery_tokens (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  user_id         UUID NOT NULL,
  token_hash      CHAR(64) NOT NULL,
  expires_at      TIMESTAMPTZ NOT NULL,
  consumed_at     TIMESTAMPTZ,
  superseded_at   TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (token_hash),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, user_id)
    REFERENCES public.users (organization_id, id)
);
CREATE INDEX idx_password_recovery_tokens_user_outstanding
  ON public.password_recovery_tokens (organization_id, user_id)
  WHERE consumed_at IS NULL AND superseded_at IS NULL;
CREATE INDEX idx_password_recovery_tokens_expires
  ON public.password_recovery_tokens (expires_at)
  WHERE consumed_at IS NULL AND superseded_at IS NULL;
ALTER TABLE public.password_recovery_tokens OWNER TO dcmp_migrator;

ALTER TABLE public.password_recovery_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.password_recovery_tokens FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS app_password_recovery_tokens_p ON public.password_recovery_tokens;
DROP POLICY IF EXISTS app_password_recovery_tokens_r ON public.password_recovery_tokens;
CREATE POLICY app_password_recovery_tokens_p ON public.password_recovery_tokens
  AS PERMISSIVE FOR ALL TO dcmp_app USING (true) WITH CHECK (true);
CREATE POLICY app_password_recovery_tokens_r ON public.password_recovery_tokens
  AS RESTRICTIVE FOR ALL TO dcmp_app
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE ON public.password_recovery_tokens TO dcmp_app;

-- Unauthenticated hash lookup + atomic consume/reset (NOBYPASSRLS dcmp_app cannot see cross-tenant rows)
GRANT SELECT, INSERT, UPDATE ON public.password_recovery_tokens TO dcmp_sec_definer;
GRANT SELECT, UPDATE (password_hash) ON public.users TO dcmp_sec_definer;
GRANT SELECT, UPDATE ON public.user_sessions TO dcmp_sec_definer;
GRANT SELECT, UPDATE ON public.user_session_tokens TO dcmp_sec_definer;

DROP POLICY IF EXISTS sec_definer_password_recovery_sel ON public.password_recovery_tokens;
CREATE POLICY sec_definer_password_recovery_sel ON public.password_recovery_tokens
  AS PERMISSIVE FOR SELECT TO dcmp_sec_definer USING (true);
DROP POLICY IF EXISTS sec_definer_password_recovery_ins ON public.password_recovery_tokens;
CREATE POLICY sec_definer_password_recovery_ins ON public.password_recovery_tokens
  AS PERMISSIVE FOR INSERT TO dcmp_sec_definer WITH CHECK (true);
DROP POLICY IF EXISTS sec_definer_password_recovery_upd ON public.password_recovery_tokens;
CREATE POLICY sec_definer_password_recovery_upd ON public.password_recovery_tokens
  AS PERMISSIVE FOR UPDATE TO dcmp_sec_definer USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS sec_definer_users_password_upd ON public.users;
CREATE POLICY sec_definer_users_password_upd ON public.users
  AS PERMISSIVE FOR UPDATE TO dcmp_sec_definer USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS sec_definer_sessions_revoke_upd ON public.user_sessions;
CREATE POLICY sec_definer_sessions_revoke_upd ON public.user_sessions
  AS PERMISSIVE FOR UPDATE TO dcmp_sec_definer USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS sec_definer_sessions_revoke_sel ON public.user_sessions;
CREATE POLICY sec_definer_sessions_revoke_sel ON public.user_sessions
  AS PERMISSIVE FOR SELECT TO dcmp_sec_definer USING (true);
DROP POLICY IF EXISTS sec_definer_tokens_revoke_upd ON public.user_session_tokens;
CREATE POLICY sec_definer_tokens_revoke_upd ON public.user_session_tokens
  AS PERMISSIVE FOR UPDATE TO dcmp_sec_definer USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION dcmp_security.create_password_recovery_token(
  p_organization_id UUID,
  p_user_id UUID,
  p_token_hash TEXT,
  p_expires_at TIMESTAMPTZ
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_id UUID;
  v_hash TEXT;
BEGIN
  v_hash := lower(trim(p_token_hash));
  IF v_hash IS NULL OR length(v_hash) <> 64 OR v_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'invalid_token_hash';
  END IF;
  IF p_expires_at <= clock_timestamp() THEN
    RAISE EXCEPTION 'invalid_expiry';
  END IF;

  UPDATE public.password_recovery_tokens
     SET superseded_at = clock_timestamp()
   WHERE organization_id = p_organization_id
     AND user_id = p_user_id
     AND consumed_at IS NULL
     AND superseded_at IS NULL;

  INSERT INTO public.password_recovery_tokens (
    organization_id, user_id, token_hash, expires_at
  ) VALUES (
    p_organization_id, p_user_id, v_hash, p_expires_at
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;
ALTER FUNCTION dcmp_security.create_password_recovery_token(UUID, UUID, TEXT, TIMESTAMPTZ)
  OWNER TO dcmp_sec_definer;
REVOKE ALL ON FUNCTION dcmp_security.create_password_recovery_token(UUID, UUID, TEXT, TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION dcmp_security.create_password_recovery_token(UUID, UUID, TEXT, TIMESTAMPTZ) TO dcmp_app;

-- Atomically consume recovery token, set password, revoke sessions/tokens for the user.
-- Returns: 'OK' | 'INVALID' | 'EXPIRED' | 'CONSUMED' | 'SUPERSEDED'
CREATE OR REPLACE FUNCTION dcmp_security.consume_password_recovery_and_reset(
  p_token_hash TEXT,
  p_new_password_hash TEXT
) RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_row public.password_recovery_tokens%ROWTYPE;
  v_sid UUID;
  v_hash TEXT;
  v_updated INT;
BEGIN
  v_hash := lower(trim(p_token_hash));
  IF v_hash IS NULL OR length(v_hash) <> 64 OR v_hash !~ '^[0-9a-f]{64}$' THEN
    RETURN 'INVALID';
  END IF;
  IF p_new_password_hash IS NULL OR length(p_new_password_hash) < 10 THEN
    RETURN 'INVALID';
  END IF;

  SELECT * INTO v_row
    FROM public.password_recovery_tokens
   WHERE token_hash = v_hash
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN 'INVALID';
  END IF;
  IF v_row.consumed_at IS NOT NULL THEN
    RETURN 'CONSUMED';
  END IF;
  IF v_row.superseded_at IS NOT NULL THEN
    RETURN 'SUPERSEDED';
  END IF;
  IF v_row.expires_at <= clock_timestamp() THEN
    RETURN 'EXPIRED';
  END IF;

  UPDATE public.users
     SET password_hash = p_new_password_hash
   WHERE organization_id = v_row.organization_id
     AND id = v_row.user_id
     AND deleted_at IS NULL;
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  IF v_updated <> 1 THEN
    RETURN 'INVALID';
  END IF;

  UPDATE public.password_recovery_tokens
     SET consumed_at = clock_timestamp()
   WHERE id = v_row.id
     AND consumed_at IS NULL;

  UPDATE public.password_recovery_tokens
     SET superseded_at = clock_timestamp()
   WHERE organization_id = v_row.organization_id
     AND user_id = v_row.user_id
     AND id <> v_row.id
     AND consumed_at IS NULL
     AND superseded_at IS NULL;

  FOR v_sid IN
    SELECT id FROM public.user_sessions
     WHERE organization_id = v_row.organization_id
       AND user_id = v_row.user_id
       AND is_active = true
  LOOP
    UPDATE public.user_sessions
       SET is_active = false, revoked_at = clock_timestamp()
     WHERE organization_id = v_row.organization_id AND id = v_sid;
    UPDATE public.user_session_tokens
       SET revoked_at = coalesce(revoked_at, clock_timestamp())
     WHERE organization_id = v_row.organization_id
       AND session_id = v_sid
       AND revoked_at IS NULL;
    PERFORM public.invalidate_refresh_idempotency(v_row.organization_id, v_sid);
  END LOOP;

  RETURN 'OK';
END;
$$;
ALTER FUNCTION dcmp_security.consume_password_recovery_and_reset(TEXT, TEXT)
  OWNER TO dcmp_sec_definer;
REVOKE ALL ON FUNCTION dcmp_security.consume_password_recovery_and_reset(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION dcmp_security.consume_password_recovery_and_reset(TEXT, TEXT) TO dcmp_app;
