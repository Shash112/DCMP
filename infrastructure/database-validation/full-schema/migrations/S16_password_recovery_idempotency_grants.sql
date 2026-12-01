-- Phase 2.2 C1.1 follow-up (PROPOSED — not applied without PO authorization)
-- Least-privilege grants so dcmp_security.consume_password_recovery_and_reset
-- can call public.invalidate_refresh_idempotency as SECURITY DEFINER
-- (owner dcmp_sec_definer / NOBYPASSRLS).
--
-- Authority: doc/PHASE_2_2_MILESTONE_C1_1_S16_SECURITY_REVIEW.md (REQUIRES REVISION → column grants)
-- Does not alter S00–S15 file contents. Does not expand dcmp_app / dcmp_migrator privileges.
\set ON_ERROR_STOP on

-- Minimum ACL for invalidate_refresh_idempotency running as dcmp_sec_definer:
-- SELECT only columns used in WHERE; UPDATE only invalidated_at (immutable trigger already enforces).
GRANT SELECT (organization_id, session_id, invalidated_at)
  ON public.refresh_idempotency_records TO dcmp_sec_definer;
GRANT UPDATE (invalidated_at)
  ON public.refresh_idempotency_records TO dcmp_sec_definer;

-- FORCE RLS: allow NOLOGIN definer role to pass RLS for these operations only.
DROP POLICY IF EXISTS sec_definer_refresh_idem_sel ON public.refresh_idempotency_records;
CREATE POLICY sec_definer_refresh_idem_sel ON public.refresh_idempotency_records
  AS PERMISSIVE FOR SELECT TO dcmp_sec_definer
  USING (true);

DROP POLICY IF EXISTS sec_definer_refresh_idem_upd ON public.refresh_idempotency_records;
CREATE POLICY sec_definer_refresh_idem_upd ON public.refresh_idempotency_records
  AS PERMISSIVE FOR UPDATE TO dcmp_sec_definer
  USING (true) WITH CHECK (true);

GRANT EXECUTE ON FUNCTION public.invalidate_refresh_idempotency(UUID, UUID) TO dcmp_sec_definer;
