#!/usr/bin/env node
/**
 * Generate S18 SQL from c21b_mapping_inventory.json (platform pairs only).
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../../..');
const INV = join(
  ROOT,
  'infrastructure/database-validation/full-schema/generated/c21b_mapping_inventory.json',
);
const MIG = join(
  ROOT,
  'infrastructure/database-validation/full-schema/migrations/S18_platform_role_permission_seed.sql',
);
const PROP = join(
  ROOT,
  'infrastructure/database-validation/full-schema/proposals/S18_platform_role_permission_seed.sql',
);

function fail(msg) {
  console.error(`ERROR: ${msg}`);
  process.exit(1);
}

const inv = JSON.parse(readFileSync(INV, 'utf8'));
if (!inv.platform || inv.platform.length !== 55) fail('inventory platform count != 55');

const values = inv.platform
  .map((p) => `  ('${p.role}', '${p.permission_key}')`)
  .join(',\n');

const sql = `-- Phase 2.2 C2.1b (D-C21B-IMPL) — Platform role→permission seed (55)
-- Authority: doc/PHASE_2_2_MILESTONE_C2_1B_FINAL_MAPPING_LOCK.md
-- Inventory: full-schema/generated/c21b_mapping_inventory.json
-- canonical_sha256=${inv.canonical_sha256}
-- Scope: platform_role_permissions ONLY. No RLS/BYPASSRLS/grant changes. No customer role rows.
-- Idempotent via ON CONFLICT DO NOTHING + mandatory exact-set post-assert.
\\set ON_ERROR_STOP on

DO $do$
DECLARE
  n_roles int;
  n_perms int;
BEGIN
  SELECT count(*) INTO n_roles FROM public.platform_roles
   WHERE name IN ('PLATFORM_SUPER_ADMIN','PLATFORM_OPS_ADMIN','PLATFORM_SUPPORT','PLATFORM_AUDITOR');
  IF n_roles <> 4 THEN
    RAISE EXCEPTION 'C2.1b S18: expected 4 platform roles, found %', n_roles;
  END IF;

  SELECT count(*) INTO n_perms FROM public.platform_permissions WHERE key LIKE 'platform.%';
  IF n_perms <> 24 THEN
    RAISE EXCEPTION 'C2.1b S18: expected 24 platform permissions, found %', n_perms;
  END IF;
END;
$do$;

WITH pairs(role_name, permission_key) AS (
  VALUES
${values}
),
resolved AS (
  SELECT r.id AS role_id, p.id AS permission_id
  FROM pairs
  JOIN public.platform_roles r ON r.name = pairs.role_name
  JOIN public.platform_permissions p ON p.key = pairs.permission_key
)
INSERT INTO public.platform_role_permissions (role_id, permission_id)
SELECT role_id, permission_id FROM resolved
ON CONFLICT (role_id, permission_id) DO NOTHING;

DO $do$
DECLARE
  n int;
  extras int;
  missing int;
BEGIN
  SELECT count(*) INTO n FROM public.platform_role_permissions;
  IF n <> 55 THEN
    RAISE EXCEPTION 'C2.1b S18: expected 55 platform_role_permissions, found %', n;
  END IF;

  SELECT count(*) INTO missing
  FROM (VALUES
${values}
  ) AS pairs(role_name, permission_key)
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.platform_role_permissions prp
    JOIN public.platform_roles r ON r.id = prp.role_id
    JOIN public.platform_permissions p ON p.id = prp.permission_id
    WHERE r.name = pairs.role_name AND p.key = pairs.permission_key
  );
  IF missing <> 0 THEN
    RAISE EXCEPTION 'C2.1b S18: % inventory pairs missing from platform_role_permissions', missing;
  END IF;

  SELECT count(*) INTO extras
  FROM public.platform_role_permissions prp
  JOIN public.platform_roles r ON r.id = prp.role_id
  JOIN public.platform_permissions p ON p.id = prp.permission_id
  WHERE NOT EXISTS (
    SELECT 1 FROM (VALUES
${values}
    ) AS pairs(role_name, permission_key)
    WHERE pairs.role_name = r.name AND pairs.permission_key = p.key
  );
  IF extras <> 0 THEN
    RAISE EXCEPTION 'C2.1b S18: % unapproved pairs in platform_role_permissions', extras;
  END IF;
END;
$do$;

-- Optional INVOKER stub: validates org only. Customer mappings applied by Option A tooling.
CREATE OR REPLACE FUNCTION public.bootstrap_organization_system_roles(p_organization_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $fn$
BEGIN
  IF p_organization_id IS NULL THEN
    RAISE EXCEPTION 'bootstrap_organization_system_roles: organization_id is required';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = p_organization_id) THEN
    RAISE EXCEPTION 'bootstrap_organization_system_roles: organization % not found', p_organization_id;
  END IF;
  RAISE NOTICE 'bootstrap_organization_system_roles: org % validated; use C2.1b provisioning tool for mappings', p_organization_id;
END;
$fn$;
ALTER FUNCTION public.bootstrap_organization_system_roles(uuid) OWNER TO dcmp_migrator;
REVOKE ALL ON FUNCTION public.bootstrap_organization_system_roles(uuid) FROM PUBLIC;
-- Intentionally no GRANT EXECUTE TO dcmp_app / dcmp_platform_admin.

\\echo NOTICE: S18_platform_role_permission_seed OK
`;

mkdirSync(dirname(PROP), { recursive: true });
writeFileSync(PROP, sql, 'utf8');
writeFileSync(MIG, sql, 'utf8');
console.log(`Wrote ${MIG}`);
console.log(`Wrote ${PROP}`);
