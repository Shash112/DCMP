/**
 * DCMP Roles and Permissions Taxonomy
 *
 * Canonical source: docs/DCMP_User_Roles_and_Permissions_Matrix_v1.0.docx
 * - Permission keys: §7 Permission Key Catalogue (dot notation)
 * - Baseline role codes: Appendix A — Recommended Baseline Role Seed
 *
 * Product-owner decisions: doc/PHASE_2_2_MILESTONE_C2_PRODUCT_OWNER_DECISIONS.md (D1–D8)
 *
 * Role-store authority (D3):
 * - Authoritative authorization graph:
 *   user_roles → roles → role_permissions → permissions
 * - users.roles (denormalized TEXT[]) MUST NOT be used for authorization decisions.
 * - users.roles is retained temporarily only for existing login-helper compatibility.
 * - Runtime migration away from the denormalized field is deferred to later C2 stages.
 */

/** Platform baseline role codes (Matrix Appendix A). */
export enum PlatformRole {
  SUPER_ADMIN = 'PLATFORM_SUPER_ADMIN',
  OPS_ADMIN = 'PLATFORM_OPS_ADMIN',
  SUPPORT = 'PLATFORM_SUPPORT',
  AUDITOR = 'PLATFORM_AUDITOR',
}

/** Customer / organization baseline role codes (Matrix Appendix A). */
export enum CustomerRole {
  OWNER = 'ORG_OWNER',
  ADMIN = 'ORG_ADMIN',
  MANAGER = 'ORG_MANAGER',
  SUPERVISOR = 'ORG_SUPERVISOR',
  CHECKLIST_AUTHOR = 'CHECKLIST_AUTHOR',
  EMPLOYEE = 'EMPLOYEE',
  AUDITOR = 'ORG_AUDITOR',
}

/**
 * Canonical permission keys — Matrix §7 exactly.
 * Values are the stable identifiers used in policy code and seeds.
 */
export enum PermissionKey {
  // Platform administration
  PLATFORM_DASHBOARD_READ = 'platform.dashboard.read',
  PLATFORM_ORGANIZATIONS_READ = 'platform.organizations.read',
  PLATFORM_ORGANIZATIONS_CREATE = 'platform.organizations.create',
  PLATFORM_ORGANIZATIONS_UPDATE = 'platform.organizations.update',
  PLATFORM_ORGANIZATIONS_SUSPEND = 'platform.organizations.suspend',
  PLATFORM_ADMINS_MANAGE = 'platform.admins.manage',
  PLATFORM_PLANS_MANAGE = 'platform.plans.manage',
  PLATFORM_LICENSES_READ = 'platform.licenses.read',
  PLATFORM_LICENSES_MANAGE = 'platform.licenses.manage',
  PLATFORM_DEVICES_READ = 'platform.devices.read',
  PLATFORM_DEVICES_MANAGE = 'platform.devices.manage',
  PLATFORM_RELEASES_MANAGE = 'platform.releases.manage',

  // Platform operations and support
  PLATFORM_MONITORING_READ = 'platform.monitoring.read',
  PLATFORM_LOGS_READ = 'platform.logs.read',
  PLATFORM_LOGS_ERROR_READ = 'platform.logs.error.read',
  PLATFORM_LOGS_INFRASTRUCTURE_READ = 'platform.logs.infrastructure.read',
  PLATFORM_LICENSE_LOGS_READ = 'platform.license.logs.read',
  PLATFORM_DEVICE_LOGS_READ = 'platform.device.logs.read',
  PLATFORM_SUPPORT_MANAGE = 'platform.support.manage',
  PLATFORM_SUPPORT_ACCESS_REQUEST = 'platform.support.access.request',
  PLATFORM_SUPPORT_ACCESS_APPROVE = 'platform.support.access.approve',
  PLATFORM_AUDIT_READ = 'platform.audit.read',
  PLATFORM_AUDIT_EXPORT = 'platform.audit.export',
  PLATFORM_SECURITY_MANAGE = 'platform.security.manage',

  // Customer organization and access
  CUSTOMER_DASHBOARD_READ = 'customer.dashboard.read',
  CUSTOMER_SETTINGS_READ = 'customer.settings.read',
  CUSTOMER_SETTINGS_UPDATE = 'customer.settings.update',
  CUSTOMER_LOCATIONS_MANAGE = 'customer.locations.manage',
  CUSTOMER_DEPARTMENTS_MANAGE = 'customer.departments.manage',
  /** P3-M3.0 — domain registration / verification / primary / revoke (D-P3-M3-09). */
  CUSTOMER_DOMAINS_MANAGE = 'customer.domains.manage',
  CUSTOMER_ASSETS_MANAGE = 'customer.assets.manage',
  CUSTOMER_USERS_READ = 'customer.users.read',
  CUSTOMER_USERS_INVITE = 'customer.users.invite',
  CUSTOMER_USERS_UPDATE = 'customer.users.update',
  CUSTOMER_USERS_DEACTIVATE = 'customer.users.deactivate',
  CUSTOMER_ROLES_READ = 'customer.roles.read',
  CUSTOMER_ROLES_MANAGE = 'customer.roles.manage',

  // Checklist and assignment
  CUSTOMER_CHECKLISTS_READ = 'customer.checklists.read',
  CUSTOMER_CHECKLISTS_CREATE = 'customer.checklists.create',
  CUSTOMER_CHECKLISTS_UPDATE = 'customer.checklists.update',
  CUSTOMER_CHECKLISTS_PUBLISH = 'customer.checklists.publish',
  CUSTOMER_CHECKLISTS_ARCHIVE = 'customer.checklists.archive',
  CUSTOMER_ASSIGNMENTS_READ = 'customer.assignments.read',
  CUSTOMER_ASSIGNMENTS_CREATE = 'customer.assignments.create',
  CUSTOMER_ASSIGNMENTS_UPDATE = 'customer.assignments.update',
  CUSTOMER_ASSIGNMENTS_CANCEL = 'customer.assignments.cancel',
  CUSTOMER_SCHEDULES_MANAGE = 'customer.schedules.manage',

  // Inspections, evidence and workflow
  CUSTOMER_INSPECTIONS_READ = 'customer.inspections.read',
  CUSTOMER_INSPECTIONS_EXECUTE = 'customer.inspections.execute',
  CUSTOMER_INSPECTIONS_SUBMIT = 'customer.inspections.submit',
  CUSTOMER_INSPECTIONS_REVIEW = 'customer.inspections.review',
  CUSTOMER_INSPECTIONS_APPROVE = 'customer.inspections.approve',
  CUSTOMER_INSPECTIONS_REJECT = 'customer.inspections.reject',
  CUSTOMER_INSPECTIONS_REOPEN = 'customer.inspections.reopen',
  CUSTOMER_INSPECTION_EVIDENCE_READ = 'customer.inspection.evidence.read',
  CUSTOMER_INSPECTION_EVIDENCE_UPLOAD = 'customer.inspection.evidence.upload',
  CUSTOMER_ISSUES_READ = 'customer.issues.read',
  CUSTOMER_ISSUES_MANAGE = 'customer.issues.manage',
  CUSTOMER_ISSUES_VERIFY = 'customer.issues.verify',

  // Audit, reports and notifications
  CUSTOMER_AUDIT_READ = 'customer.audit.read',
  CUSTOMER_AUDIT_EXPORT = 'customer.audit.export',
  CUSTOMER_REPORTS_READ = 'customer.reports.read',
  CUSTOMER_REPORTS_EXPORT = 'customer.reports.export',
  CUSTOMER_NOTIFICATIONS_MANAGE = 'customer.notifications.manage',
  CUSTOMER_ACTIVITY_READ = 'customer.activity.read',
  CUSTOMER_LICENSE_READ = 'customer.license.read',
}

/** Ordered platform permission keys (Matrix §7 platform sections). */
export const PLATFORM_PERMISSION_KEYS = [
  PermissionKey.PLATFORM_DASHBOARD_READ,
  PermissionKey.PLATFORM_ORGANIZATIONS_READ,
  PermissionKey.PLATFORM_ORGANIZATIONS_CREATE,
  PermissionKey.PLATFORM_ORGANIZATIONS_UPDATE,
  PermissionKey.PLATFORM_ORGANIZATIONS_SUSPEND,
  PermissionKey.PLATFORM_ADMINS_MANAGE,
  PermissionKey.PLATFORM_PLANS_MANAGE,
  PermissionKey.PLATFORM_LICENSES_READ,
  PermissionKey.PLATFORM_LICENSES_MANAGE,
  PermissionKey.PLATFORM_DEVICES_READ,
  PermissionKey.PLATFORM_DEVICES_MANAGE,
  PermissionKey.PLATFORM_RELEASES_MANAGE,
  PermissionKey.PLATFORM_MONITORING_READ,
  PermissionKey.PLATFORM_LOGS_READ,
  PermissionKey.PLATFORM_LOGS_ERROR_READ,
  PermissionKey.PLATFORM_LOGS_INFRASTRUCTURE_READ,
  PermissionKey.PLATFORM_LICENSE_LOGS_READ,
  PermissionKey.PLATFORM_DEVICE_LOGS_READ,
  PermissionKey.PLATFORM_SUPPORT_MANAGE,
  PermissionKey.PLATFORM_SUPPORT_ACCESS_REQUEST,
  PermissionKey.PLATFORM_SUPPORT_ACCESS_APPROVE,
  PermissionKey.PLATFORM_AUDIT_READ,
  PermissionKey.PLATFORM_AUDIT_EXPORT,
  PermissionKey.PLATFORM_SECURITY_MANAGE,
] as const satisfies readonly PermissionKey[];

/** Ordered customer permission keys (Matrix §7 customer sections). */
export const CUSTOMER_PERMISSION_KEYS = [
  PermissionKey.CUSTOMER_DASHBOARD_READ,
  PermissionKey.CUSTOMER_SETTINGS_READ,
  PermissionKey.CUSTOMER_SETTINGS_UPDATE,
  PermissionKey.CUSTOMER_LOCATIONS_MANAGE,
  PermissionKey.CUSTOMER_DEPARTMENTS_MANAGE,
  PermissionKey.CUSTOMER_DOMAINS_MANAGE,
  PermissionKey.CUSTOMER_ASSETS_MANAGE,
  PermissionKey.CUSTOMER_USERS_READ,
  PermissionKey.CUSTOMER_USERS_INVITE,
  PermissionKey.CUSTOMER_USERS_UPDATE,
  PermissionKey.CUSTOMER_USERS_DEACTIVATE,
  PermissionKey.CUSTOMER_ROLES_READ,
  PermissionKey.CUSTOMER_ROLES_MANAGE,
  PermissionKey.CUSTOMER_CHECKLISTS_READ,
  PermissionKey.CUSTOMER_CHECKLISTS_CREATE,
  PermissionKey.CUSTOMER_CHECKLISTS_UPDATE,
  PermissionKey.CUSTOMER_CHECKLISTS_PUBLISH,
  PermissionKey.CUSTOMER_CHECKLISTS_ARCHIVE,
  PermissionKey.CUSTOMER_ASSIGNMENTS_READ,
  PermissionKey.CUSTOMER_ASSIGNMENTS_CREATE,
  PermissionKey.CUSTOMER_ASSIGNMENTS_UPDATE,
  PermissionKey.CUSTOMER_ASSIGNMENTS_CANCEL,
  PermissionKey.CUSTOMER_SCHEDULES_MANAGE,
  PermissionKey.CUSTOMER_INSPECTIONS_READ,
  PermissionKey.CUSTOMER_INSPECTIONS_EXECUTE,
  PermissionKey.CUSTOMER_INSPECTIONS_SUBMIT,
  PermissionKey.CUSTOMER_INSPECTIONS_REVIEW,
  PermissionKey.CUSTOMER_INSPECTIONS_APPROVE,
  PermissionKey.CUSTOMER_INSPECTIONS_REJECT,
  PermissionKey.CUSTOMER_INSPECTIONS_REOPEN,
  PermissionKey.CUSTOMER_INSPECTION_EVIDENCE_READ,
  PermissionKey.CUSTOMER_INSPECTION_EVIDENCE_UPLOAD,
  PermissionKey.CUSTOMER_ISSUES_READ,
  PermissionKey.CUSTOMER_ISSUES_MANAGE,
  PermissionKey.CUSTOMER_ISSUES_VERIFY,
  PermissionKey.CUSTOMER_AUDIT_READ,
  PermissionKey.CUSTOMER_AUDIT_EXPORT,
  PermissionKey.CUSTOMER_REPORTS_READ,
  PermissionKey.CUSTOMER_REPORTS_EXPORT,
  PermissionKey.CUSTOMER_NOTIFICATIONS_MANAGE,
  PermissionKey.CUSTOMER_ACTIVITY_READ,
  PermissionKey.CUSTOMER_LICENSE_READ,
] as const satisfies readonly PermissionKey[];

/** Full canonical catalogue in matrix order (platform then customer). */
export const ALL_PERMISSION_KEYS = [
  ...PLATFORM_PERMISSION_KEYS,
  ...CUSTOMER_PERMISSION_KEYS,
] as const satisfies readonly PermissionKey[];

/** Ordered platform baseline role codes (Appendix A). */
export const PLATFORM_ROLE_CODES = [
  PlatformRole.SUPER_ADMIN,
  PlatformRole.OPS_ADMIN,
  PlatformRole.SUPPORT,
  PlatformRole.AUDITOR,
] as const satisfies readonly PlatformRole[];

/** Ordered customer baseline role codes (Appendix A). */
export const CUSTOMER_ROLE_CODES = [
  CustomerRole.OWNER,
  CustomerRole.ADMIN,
  CustomerRole.MANAGER,
  CustomerRole.SUPERVISOR,
  CustomerRole.CHECKLIST_AUTHOR,
  CustomerRole.EMPLOYEE,
  CustomerRole.AUDITOR,
] as const satisfies readonly CustomerRole[];

/** Full baseline role set (Appendix A order). */
export const ALL_BASELINE_ROLE_CODES = [
  ...PLATFORM_ROLE_CODES,
  ...CUSTOMER_ROLE_CODES,
] as const;

/**
 * Documents authorization data-source authority (D3).
 * Runtime enforcement belongs to later C2 stages — this constant is documentation + type anchor only.
 */
export const ROLE_STORE_AUTHORITY = {
  authoritativeAssignmentPath:
    'user_roles → roles → role_permissions → permissions' as const,
  denormalizedFieldDeprecatedForAuthorization: 'users.roles' as const,
  denormalizedFieldTemporaryPurpose: 'login-helper compatibility only' as const,
  platformCatalogueTables: [
    'platform_admins',
    'platform_roles',
    'platform_permissions',
    'platform_role_permissions',
    'platform_admin_role_assignments',
  ] as const,
  customerCatalogueTables: [
    'permissions',
    'roles',
    'role_permissions',
    'user_roles',
  ] as const,
} as const;

/**
 * Resource scope constraints (Matrix §6).
 * Scope evaluation is separate from permission-key presence; both must pass.
 */
export interface ResourceScope {
  tenantId: string;
  locationIds?: string[];
  departmentIds?: string[];
  teamIds?: string[];
}
