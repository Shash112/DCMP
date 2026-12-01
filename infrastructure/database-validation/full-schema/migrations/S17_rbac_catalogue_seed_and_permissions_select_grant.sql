-- Phase 2.2 C2.1a (PROPOSED — not applied without PO authorization)
-- Permission catalogue seed + SELECT-only grant for dcmp_app on public.permissions.
--
-- Authority:
--   doc/PHASE_2_2_MILESTONE_C2_PRODUCT_OWNER_DECISIONS.md (D1, D2 design, D7, D8)
--   doc/PHASE_2_2_MILESTONE_C2_1_PREFLIGHT_AND_MIGRATION_PROPOSAL.md
--   docs/DCMP_User_Roles_and_Permissions_Matrix_v1.0.docx §7 + Appendix A
--   packages/shared-types/src/permissions.ts (C2.0 aligned)
--
-- C2.1a scope ONLY:
--   * Seed 41 customer.* keys into public.permissions
--   * Seed 24 platform.* keys into public.platform_permissions
--   * Seed 4 platform baseline role names into public.platform_roles
--   * GRANT SELECT ON public.permissions TO dcmp_app
--
-- Explicitly OUT OF SCOPE (C2.1b+):
--   * platform_role_permissions mappings
--   * customer role / role_permissions rows
--   * organization bootstrap helper
--   * any grant on platform_* to dcmp_app
--   * INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER on permissions for dcmp_app
--
-- Does not alter S00–S16. Idempotent via ON CONFLICT.
\set ON_ERROR_STOP on

-- ---------------------------------------------------------------------------
-- 1. Customer permission catalogue (41) → public.permissions
-- ---------------------------------------------------------------------------
INSERT INTO public.permissions (key, description) VALUES
  ('customer.dashboard.read', 'View customer dashboard.'),
  ('customer.settings.read', 'View organization settings.'),
  ('customer.settings.update', 'Update profile, timezone, branding and customer preferences.'),
  ('customer.locations.manage', 'Manage locations and location hierarchy.'),
  ('customer.departments.manage', 'Manage departments and teams.'),
  ('customer.assets.manage', 'Manage equipment/assets.'),
  ('customer.users.read', 'View user directory within scope.'),
  ('customer.users.invite', 'Invite/create customer users.'),
  ('customer.users.update', 'Update user profile and status.'),
  ('customer.users.deactivate', 'Deactivate customer user accounts.'),
  ('customer.roles.read', 'View roles and permissions.'),
  ('customer.roles.manage', 'Create/update custom roles within allowed permission boundary.'),
  ('customer.checklists.read', 'View checklist templates.'),
  ('customer.checklists.create', 'Create checklist drafts.'),
  ('customer.checklists.update', 'Edit draft templates.'),
  ('customer.checklists.publish', 'Publish immutable checklist versions.'),
  ('customer.checklists.archive', 'Archive templates.'),
  ('customer.assignments.read', 'View assignments within scope.'),
  ('customer.assignments.create', 'Create assignments.'),
  ('customer.assignments.update', 'Update permitted assignment fields.'),
  ('customer.assignments.cancel', 'Cancel assignments with audit trail.'),
  ('customer.schedules.manage', 'Create and manage recurring schedules.'),
  ('customer.inspections.read', 'View inspection records within scope.'),
  ('customer.inspections.execute', 'Create/edit a draft for an assigned inspection.'),
  ('customer.inspections.submit', 'Submit an inspection.'),
  ('customer.inspections.review', 'Open assigned review queue and inspect submissions.'),
  ('customer.inspections.approve', 'Approve submitted inspections.'),
  ('customer.inspections.reject', 'Reject submissions with required reason.'),
  ('customer.inspections.reopen', 'Reopen inspection through controlled workflow.'),
  ('customer.inspection.evidence.read', 'View authorized evidence.'),
  ('customer.inspection.evidence.upload', 'Upload evidence to an authorized inspection.'),
  ('customer.issues.read', 'View corrective actions/issues.'),
  ('customer.issues.manage', 'Create, assign and update corrective actions.'),
  ('customer.issues.verify', 'Verify resolution and close/reopen issues.'),
  ('customer.audit.read', 'Read customer business audit history.'),
  ('customer.audit.export', 'Export customer audit records.'),
  ('customer.reports.read', 'View customer reports and dashboards.'),
  ('customer.reports.export', 'Export authorized reports/PDF/CSV.'),
  ('customer.notifications.manage', 'Manage own notification preferences or organization-level rules as separately scoped.'),
  ('customer.activity.read', 'View authorized user activity history.'),
  ('customer.license.read', 'View customer license and usage status; no platform entitlement changes.')
ON CONFLICT (key) DO UPDATE
  SET description = EXCLUDED.description;

-- ---------------------------------------------------------------------------
-- 2. Platform permission catalogue (24) → public.platform_permissions
-- ---------------------------------------------------------------------------
INSERT INTO public.platform_permissions (key, description) VALUES
  ('platform.dashboard.read', 'View platform dashboard and tenant-level operational summaries.'),
  ('platform.organizations.read', 'View organization metadata.'),
  ('platform.organizations.create', 'Create customer organizations.'),
  ('platform.organizations.update', 'Update customer metadata and lifecycle status.'),
  ('platform.organizations.suspend', 'Suspend/reactivate a customer tenant.'),
  ('platform.admins.manage', 'Create, update and revoke platform administrator accounts.'),
  ('platform.plans.manage', 'Manage platform plan catalogue and feature entitlements.'),
  ('platform.licenses.read', 'View license metadata and status.'),
  ('platform.licenses.manage', 'Create, update, suspend and revoke customer licenses.'),
  ('platform.devices.read', 'View activation/device metadata.'),
  ('platform.devices.manage', 'Deactivate or replace registered device activations.'),
  ('platform.releases.manage', 'Publish app release metadata and mandatory version policy.'),
  ('platform.monitoring.read', 'View service health, metrics and dashboards.'),
  ('platform.logs.read', 'View authorized technical application logs.'),
  ('platform.logs.error.read', 'View application error diagnostics.'),
  ('platform.logs.infrastructure.read', 'View infrastructure and dependency diagnostics.'),
  ('platform.license.logs.read', 'View license validation/activation metadata.'),
  ('platform.device.logs.read', 'View mobile app/device technical diagnostics.'),
  ('platform.support.manage', 'Manage support ticket workflow.'),
  ('platform.support.access.request', 'Request exceptional scoped customer-content access.'),
  ('platform.support.access.approve', 'Approve a support access request under platform policy; customer approval remains mandatory.'),
  ('platform.audit.read', 'Read platform administration audit events.'),
  ('platform.audit.export', 'Export platform audit metadata.'),
  ('platform.security.manage', 'Manage platform-level security policies.')
ON CONFLICT (key) DO UPDATE
  SET description = EXCLUDED.description;

-- ---------------------------------------------------------------------------
-- 3. Platform baseline roles (4 names only; no role_permissions in C2.1a)
-- ---------------------------------------------------------------------------
INSERT INTO public.platform_roles (name, description) VALUES
  ('PLATFORM_SUPER_ADMIN', 'Platform Super Admin'),
  ('PLATFORM_OPS_ADMIN', 'Platform Operations Admin'),
  ('PLATFORM_SUPPORT', 'Platform Support Agent'),
  ('PLATFORM_AUDITOR', 'Platform Auditor')
ON CONFLICT (name) DO UPDATE
  SET description = EXCLUDED.description;

-- ---------------------------------------------------------------------------
-- 4. Least-privilege catalogue read for application runtime (D2)
-- ---------------------------------------------------------------------------
GRANT SELECT ON public.permissions TO dcmp_app;

-- Intentionally omitted:
--   GRANT ... ON public.platform_* TO dcmp_app
--   GRANT INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER ON public.permissions TO dcmp_app
