-- Phase 2.2 C2.1b (D-C21B-IMPL) — Platform role→permission seed (55)
-- Authority: doc/PHASE_2_2_MILESTONE_C2_1B_FINAL_MAPPING_LOCK.md
-- Inventory: full-schema/generated/c21b_mapping_inventory.json
-- canonical_sha256=7153e0296c2ea2264b340e4cadac17fc506db1b981524a1e198daf9a45f92d35
-- Scope: platform_role_permissions ONLY. No RLS/BYPASSRLS/grant changes. No customer role rows.
-- Idempotent via ON CONFLICT DO NOTHING + mandatory exact-set post-assert.
\set ON_ERROR_STOP on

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
  ('PLATFORM_AUDITOR', 'platform.audit.read'),
  ('PLATFORM_AUDITOR', 'platform.dashboard.read'),
  ('PLATFORM_AUDITOR', 'platform.devices.read'),
  ('PLATFORM_AUDITOR', 'platform.licenses.read'),
  ('PLATFORM_AUDITOR', 'platform.monitoring.read'),
  ('PLATFORM_AUDITOR', 'platform.organizations.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.audit.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.dashboard.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.device.logs.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.devices.manage'),
  ('PLATFORM_OPS_ADMIN', 'platform.devices.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.license.logs.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.licenses.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.logs.error.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.logs.infrastructure.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.logs.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.monitoring.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.organizations.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.releases.manage'),
  ('PLATFORM_OPS_ADMIN', 'platform.support.manage'),
  ('PLATFORM_SUPER_ADMIN', 'platform.admins.manage'),
  ('PLATFORM_SUPER_ADMIN', 'platform.audit.export'),
  ('PLATFORM_SUPER_ADMIN', 'platform.audit.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.dashboard.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.device.logs.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.devices.manage'),
  ('PLATFORM_SUPER_ADMIN', 'platform.devices.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.license.logs.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.licenses.manage'),
  ('PLATFORM_SUPER_ADMIN', 'platform.licenses.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.logs.error.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.logs.infrastructure.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.logs.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.monitoring.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.organizations.create'),
  ('PLATFORM_SUPER_ADMIN', 'platform.organizations.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.organizations.suspend'),
  ('PLATFORM_SUPER_ADMIN', 'platform.organizations.update'),
  ('PLATFORM_SUPER_ADMIN', 'platform.plans.manage'),
  ('PLATFORM_SUPER_ADMIN', 'platform.releases.manage'),
  ('PLATFORM_SUPER_ADMIN', 'platform.security.manage'),
  ('PLATFORM_SUPER_ADMIN', 'platform.support.access.approve'),
  ('PLATFORM_SUPER_ADMIN', 'platform.support.access.request'),
  ('PLATFORM_SUPER_ADMIN', 'platform.support.manage'),
  ('PLATFORM_SUPPORT', 'platform.audit.read'),
  ('PLATFORM_SUPPORT', 'platform.dashboard.read'),
  ('PLATFORM_SUPPORT', 'platform.device.logs.read'),
  ('PLATFORM_SUPPORT', 'platform.devices.read'),
  ('PLATFORM_SUPPORT', 'platform.license.logs.read'),
  ('PLATFORM_SUPPORT', 'platform.licenses.read'),
  ('PLATFORM_SUPPORT', 'platform.logs.error.read'),
  ('PLATFORM_SUPPORT', 'platform.logs.read'),
  ('PLATFORM_SUPPORT', 'platform.monitoring.read'),
  ('PLATFORM_SUPPORT', 'platform.support.access.request'),
  ('PLATFORM_SUPPORT', 'platform.support.manage')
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
  ('PLATFORM_AUDITOR', 'platform.audit.read'),
  ('PLATFORM_AUDITOR', 'platform.dashboard.read'),
  ('PLATFORM_AUDITOR', 'platform.devices.read'),
  ('PLATFORM_AUDITOR', 'platform.licenses.read'),
  ('PLATFORM_AUDITOR', 'platform.monitoring.read'),
  ('PLATFORM_AUDITOR', 'platform.organizations.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.audit.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.dashboard.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.device.logs.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.devices.manage'),
  ('PLATFORM_OPS_ADMIN', 'platform.devices.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.license.logs.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.licenses.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.logs.error.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.logs.infrastructure.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.logs.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.monitoring.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.organizations.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.releases.manage'),
  ('PLATFORM_OPS_ADMIN', 'platform.support.manage'),
  ('PLATFORM_SUPER_ADMIN', 'platform.admins.manage'),
  ('PLATFORM_SUPER_ADMIN', 'platform.audit.export'),
  ('PLATFORM_SUPER_ADMIN', 'platform.audit.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.dashboard.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.device.logs.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.devices.manage'),
  ('PLATFORM_SUPER_ADMIN', 'platform.devices.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.license.logs.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.licenses.manage'),
  ('PLATFORM_SUPER_ADMIN', 'platform.licenses.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.logs.error.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.logs.infrastructure.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.logs.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.monitoring.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.organizations.create'),
  ('PLATFORM_SUPER_ADMIN', 'platform.organizations.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.organizations.suspend'),
  ('PLATFORM_SUPER_ADMIN', 'platform.organizations.update'),
  ('PLATFORM_SUPER_ADMIN', 'platform.plans.manage'),
  ('PLATFORM_SUPER_ADMIN', 'platform.releases.manage'),
  ('PLATFORM_SUPER_ADMIN', 'platform.security.manage'),
  ('PLATFORM_SUPER_ADMIN', 'platform.support.access.approve'),
  ('PLATFORM_SUPER_ADMIN', 'platform.support.access.request'),
  ('PLATFORM_SUPER_ADMIN', 'platform.support.manage'),
  ('PLATFORM_SUPPORT', 'platform.audit.read'),
  ('PLATFORM_SUPPORT', 'platform.dashboard.read'),
  ('PLATFORM_SUPPORT', 'platform.device.logs.read'),
  ('PLATFORM_SUPPORT', 'platform.devices.read'),
  ('PLATFORM_SUPPORT', 'platform.license.logs.read'),
  ('PLATFORM_SUPPORT', 'platform.licenses.read'),
  ('PLATFORM_SUPPORT', 'platform.logs.error.read'),
  ('PLATFORM_SUPPORT', 'platform.logs.read'),
  ('PLATFORM_SUPPORT', 'platform.monitoring.read'),
  ('PLATFORM_SUPPORT', 'platform.support.access.request'),
  ('PLATFORM_SUPPORT', 'platform.support.manage')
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
  ('PLATFORM_AUDITOR', 'platform.audit.read'),
  ('PLATFORM_AUDITOR', 'platform.dashboard.read'),
  ('PLATFORM_AUDITOR', 'platform.devices.read'),
  ('PLATFORM_AUDITOR', 'platform.licenses.read'),
  ('PLATFORM_AUDITOR', 'platform.monitoring.read'),
  ('PLATFORM_AUDITOR', 'platform.organizations.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.audit.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.dashboard.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.device.logs.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.devices.manage'),
  ('PLATFORM_OPS_ADMIN', 'platform.devices.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.license.logs.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.licenses.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.logs.error.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.logs.infrastructure.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.logs.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.monitoring.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.organizations.read'),
  ('PLATFORM_OPS_ADMIN', 'platform.releases.manage'),
  ('PLATFORM_OPS_ADMIN', 'platform.support.manage'),
  ('PLATFORM_SUPER_ADMIN', 'platform.admins.manage'),
  ('PLATFORM_SUPER_ADMIN', 'platform.audit.export'),
  ('PLATFORM_SUPER_ADMIN', 'platform.audit.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.dashboard.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.device.logs.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.devices.manage'),
  ('PLATFORM_SUPER_ADMIN', 'platform.devices.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.license.logs.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.licenses.manage'),
  ('PLATFORM_SUPER_ADMIN', 'platform.licenses.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.logs.error.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.logs.infrastructure.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.logs.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.monitoring.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.organizations.create'),
  ('PLATFORM_SUPER_ADMIN', 'platform.organizations.read'),
  ('PLATFORM_SUPER_ADMIN', 'platform.organizations.suspend'),
  ('PLATFORM_SUPER_ADMIN', 'platform.organizations.update'),
  ('PLATFORM_SUPER_ADMIN', 'platform.plans.manage'),
  ('PLATFORM_SUPER_ADMIN', 'platform.releases.manage'),
  ('PLATFORM_SUPER_ADMIN', 'platform.security.manage'),
  ('PLATFORM_SUPER_ADMIN', 'platform.support.access.approve'),
  ('PLATFORM_SUPER_ADMIN', 'platform.support.access.request'),
  ('PLATFORM_SUPER_ADMIN', 'platform.support.manage'),
  ('PLATFORM_SUPPORT', 'platform.audit.read'),
  ('PLATFORM_SUPPORT', 'platform.dashboard.read'),
  ('PLATFORM_SUPPORT', 'platform.device.logs.read'),
  ('PLATFORM_SUPPORT', 'platform.devices.read'),
  ('PLATFORM_SUPPORT', 'platform.license.logs.read'),
  ('PLATFORM_SUPPORT', 'platform.licenses.read'),
  ('PLATFORM_SUPPORT', 'platform.logs.error.read'),
  ('PLATFORM_SUPPORT', 'platform.logs.read'),
  ('PLATFORM_SUPPORT', 'platform.monitoring.read'),
  ('PLATFORM_SUPPORT', 'platform.support.access.request'),
  ('PLATFORM_SUPPORT', 'platform.support.manage')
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

\echo NOTICE: S18_platform_role_permission_seed OK
