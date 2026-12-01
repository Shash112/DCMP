-- DCMP Phase 2.2 B2 — Migration ledger bootstrap (NOT part of S00–S14)
-- Safe to re-run when structure matches. Aborts if an incompatible ledger exists.
-- Must be applied by cluster bootstrap role (e.g. dcmp_val_super) before S00.
-- Does not create application roles or tenant schemas.

\set ON_ERROR_STOP on

CREATE SCHEMA IF NOT EXISTS dcmp_migration;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'dcmp_migration'
      AND table_name = 'schema_migrations'
  ) THEN
    -- Fail closed on unexpected structure
    IF NOT EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'dcmp_migration'
        AND table_name = 'schema_migrations'
        AND column_name = 'filename'
    ) OR NOT EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'dcmp_migration'
        AND table_name = 'schema_migrations'
        AND column_name = 'sha256'
    ) OR NOT EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'dcmp_migration'
        AND table_name = 'schema_migrations'
        AND column_name = 'applied_at'
    ) OR NOT EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'dcmp_migration'
        AND table_name = 'schema_migrations'
        AND column_name = 'git_sha'
    ) OR NOT EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'dcmp_migration'
        AND table_name = 'schema_migrations'
        AND column_name = 'environment'
    ) OR NOT EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'dcmp_migration'
        AND table_name = 'schema_migrations'
        AND column_name = 'applied_by'
    ) OR NOT EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'dcmp_migration'
        AND table_name = 'schema_migrations'
        AND column_name = 'duration_ms'
    ) THEN
      RAISE EXCEPTION 'dcmp_migration.schema_migrations exists with unexpected structure — aborting bootstrap';
    END IF;
  ELSE
    CREATE TABLE dcmp_migration.schema_migrations (
      filename       text PRIMARY KEY,
      sha256         char(64) NOT NULL,
      applied_at     timestamptz NOT NULL DEFAULT now(),
      git_sha        text NOT NULL,
      environment    text NOT NULL,
      applied_by     text NOT NULL,
      duration_ms    integer NOT NULL CHECK (duration_ms >= 0),
      CONSTRAINT schema_migrations_sha256_hex CHECK (sha256 ~ '^[0-9a-f]{64}$')
    );
  END IF;
END $$;

REVOKE ALL ON SCHEMA dcmp_migration FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA dcmp_migration FROM PUBLIC;

-- Bootstrap role retains ownership. Application roles must not mutate the ledger.
-- After S00 creates dcmp_migrator / dcmp_app, the apply runner hardens grants.

\echo NOTICE: migration ledger bootstrap OK
