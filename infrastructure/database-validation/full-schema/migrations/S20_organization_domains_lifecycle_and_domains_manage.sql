-- Phase 3 M3.1 / S20 — organization_domains lifecycle + customer.domains.manage seed
--
-- Authority:
--   doc/PHASE_3_M3_1_PREPARATION_DECISION_RECORD.md (C1–C3; PO-accepted)
--   doc/PHASE_3_M3_1_IMPLEMENTATION_PLAN.md Phase A
--   P3-M3.1 Phase A PO prompt (verified-only primary; public resolver deferred to M3.2)
--
-- Scope:
--   * Additive lifecycle/challenge columns on public.organization_domains
--   * CHECK constraints + one-primary-per-org partial unique index
--   * Fail-closed backfill: clear is_primary on rows that are not verification_status=verified
--   * Seed permissions.key = customer.domains.manage
--   * Map that permission to existing roles named ORG_OWNER / ORG_ADMIN (by name; no invented UUIDs)
--
-- Explicitly OUT OF SCOPE:
--   * SECURITY DEFINER public branding resolver / dcmp_sec_definer changes
--   * USING (true) policies / EXECUTE grants / FORCE RLS changes
--   * Nest domain APIs / DNS verification
--   * Platform role or unrelated permission catalogue changes
--
-- Does not rewrite S00–S19. Ledger-gated (once-only) via apply-full-schema-migrations.mjs.
\set ON_ERROR_STOP on

-- ---------------------------------------------------------------------------
-- 1. Additive columns (defaults keep existing rows fail-closed as pending)
-- ---------------------------------------------------------------------------
ALTER TABLE public.organization_domains
  ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'pending_verification',
  ADD COLUMN IF NOT EXISTS challenge_kind TEXT,
  ADD COLUMN IF NOT EXISTS challenge_secret_hash TEXT,
  ADD COLUMN IF NOT EXISTS challenge_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS challenge_consumed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ;

COMMENT ON COLUMN public.organization_domains.verification_status IS
  'Domain lifecycle: pending_verification | verified | revoked (API: verificationStatus).';
COMMENT ON COLUMN public.organization_domains.challenge_kind IS
  'Outstanding challenge kind: dns_txt | dev_only; NULL when none.';
COMMENT ON COLUMN public.organization_domains.challenge_secret_hash IS
  'Hash of challenge secret only; plaintext challengeValue is never stored.';
COMMENT ON COLUMN public.organization_domains.challenge_expires_at IS
  'Challenge validity timestamp (API: challengeExpiresAt).';
COMMENT ON COLUMN public.organization_domains.challenge_consumed_at IS
  'Set on successful confirmation; blocks replay.';
COMMENT ON COLUMN public.organization_domains.verified_at IS
  'Set when entering verification_status=verified.';
COMMENT ON COLUMN public.organization_domains.revoked_at IS
  'Set when entering verification_status=revoked.';

-- ---------------------------------------------------------------------------
-- 2. Fail-closed primary backfill
--    Existing seed/fixture rows may have is_primary=true with no verification evidence.
--    Do NOT mark them verified. Clear primary until Nest verification (Phase B) completes.
-- ---------------------------------------------------------------------------
UPDATE public.organization_domains
   SET is_primary = false
 WHERE is_primary = true
   AND verification_status IS DISTINCT FROM 'verified';

-- ---------------------------------------------------------------------------
-- 3. CHECK constraints
-- ---------------------------------------------------------------------------
ALTER TABLE public.organization_domains
  DROP CONSTRAINT IF EXISTS organization_domains_verification_status_check;
ALTER TABLE public.organization_domains
  ADD CONSTRAINT organization_domains_verification_status_check
  CHECK (verification_status IN ('pending_verification', 'verified', 'revoked'));

ALTER TABLE public.organization_domains
  DROP CONSTRAINT IF EXISTS organization_domains_challenge_kind_check;
ALTER TABLE public.organization_domains
  ADD CONSTRAINT organization_domains_challenge_kind_check
  CHECK (challenge_kind IS NULL OR challenge_kind IN ('dns_txt', 'dev_only'));

-- Primary only when verified (covers pending + revoked).
ALTER TABLE public.organization_domains
  DROP CONSTRAINT IF EXISTS organization_domains_primary_requires_verified_check;
ALTER TABLE public.organization_domains
  ADD CONSTRAINT organization_domains_primary_requires_verified_check
  CHECK (is_primary = false OR verification_status = 'verified');

-- verified requires verified_at; revoked requires revoked_at; pending forbids both.
ALTER TABLE public.organization_domains
  DROP CONSTRAINT IF EXISTS organization_domains_lifecycle_timestamps_check;
ALTER TABLE public.organization_domains
  ADD CONSTRAINT organization_domains_lifecycle_timestamps_check
  CHECK (
    (
      verification_status = 'pending_verification'
      AND verified_at IS NULL
      AND revoked_at IS NULL
    )
    OR (
      verification_status = 'verified'
      AND verified_at IS NOT NULL
      AND revoked_at IS NULL
    )
    OR (
      verification_status = 'revoked'
      AND revoked_at IS NOT NULL
    )
  );

-- ---------------------------------------------------------------------------
-- 4. Indexes (preserve hostname UNIQUE from S01; add one-primary-per-org)
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS organization_domains_one_primary_per_org
  ON public.organization_domains (organization_id)
  WHERE is_primary = true;

CREATE INDEX IF NOT EXISTS organization_domains_org_verification_status_idx
  ON public.organization_domains (organization_id, verification_status);

-- ---------------------------------------------------------------------------
-- 5. Permission catalogue seed (additive; TS catalogue already has the key)
-- ---------------------------------------------------------------------------
INSERT INTO public.permissions (key, description) VALUES
  (
    'customer.domains.manage',
    'Register, verify, set primary, and revoke organization hostnames/domains.'
  )
ON CONFLICT (key) DO UPDATE
  SET description = EXCLUDED.description;

-- ---------------------------------------------------------------------------
-- 6. Role mapping — ORG_OWNER and ORG_ADMIN only (resolve by role name)
-- ---------------------------------------------------------------------------
INSERT INTO public.role_permissions (organization_id, role_id, permission_id)
SELECT r.organization_id, r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.key = 'customer.domains.manage'
WHERE r.name IN ('ORG_OWNER', 'ORG_ADMIN')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Post-assert: every baseline ORG_OWNER/ORG_ADMIN role has the mapping when roles exist.
DO $assert$
DECLARE
  missing int;
  n_perm int;
BEGIN
  SELECT count(*) INTO n_perm
  FROM public.permissions
  WHERE key = 'customer.domains.manage';
  IF n_perm <> 1 THEN
    RAISE EXCEPTION 'S20: expected exactly 1 customer.domains.manage permission row, found %', n_perm;
  END IF;

  SELECT count(*) INTO missing
  FROM public.roles r
  JOIN public.permissions p ON p.key = 'customer.domains.manage'
  WHERE r.name IN ('ORG_OWNER', 'ORG_ADMIN')
    AND NOT EXISTS (
      SELECT 1
      FROM public.role_permissions rp
      WHERE rp.role_id = r.id
        AND rp.permission_id = p.id
        AND rp.organization_id = r.organization_id
    );
  IF missing <> 0 THEN
    RAISE EXCEPTION 'S20: % ORG_OWNER/ORG_ADMIN role(s) missing customer.domains.manage mapping', missing;
  END IF;
END;
$assert$;

\echo NOTICE: S20_organization_domains_lifecycle_and_domains_manage OK
