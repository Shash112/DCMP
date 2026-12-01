/**
 * Deterministic catalogue alignment tests for C2.0.
 * Expected lists are copied from docs/DCMP_User_Roles_and_Permissions_Matrix_v1.0.docx
 * §7 (permission keys) and Appendix A (baseline role codes).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ALL_BASELINE_ROLE_CODES,
  ALL_PERMISSION_KEYS,
  CUSTOMER_PERMISSION_KEYS,
  CUSTOMER_ROLE_CODES,
  CustomerRole,
  PermissionKey,
  PLATFORM_PERMISSION_KEYS,
  PLATFORM_ROLE_CODES,
  PlatformRole,
  ROLE_STORE_AUTHORITY,
} from '../src/permissions';

/** Matrix §7 — Platform administration + operations/support (exact order). */
const EXPECTED_PLATFORM_PERMISSION_KEYS = [
  'platform.dashboard.read',
  'platform.organizations.read',
  'platform.organizations.create',
  'platform.organizations.update',
  'platform.organizations.suspend',
  'platform.admins.manage',
  'platform.plans.manage',
  'platform.licenses.read',
  'platform.licenses.manage',
  'platform.devices.read',
  'platform.devices.manage',
  'platform.releases.manage',
  'platform.monitoring.read',
  'platform.logs.read',
  'platform.logs.error.read',
  'platform.logs.infrastructure.read',
  'platform.license.logs.read',
  'platform.device.logs.read',
  'platform.support.manage',
  'platform.support.access.request',
  'platform.support.access.approve',
  'platform.audit.read',
  'platform.audit.export',
  'platform.security.manage',
] as const;

/** Matrix §7 — Customer sections (exact order). */
const EXPECTED_CUSTOMER_PERMISSION_KEYS = [
  'customer.dashboard.read',
  'customer.settings.read',
  'customer.settings.update',
  'customer.locations.manage',
  'customer.departments.manage',
  'customer.domains.manage',
  'customer.assets.manage',
  'customer.users.read',
  'customer.users.invite',
  'customer.users.update',
  'customer.users.deactivate',
  'customer.roles.read',
  'customer.roles.manage',
  'customer.checklists.read',
  'customer.checklists.create',
  'customer.checklists.update',
  'customer.checklists.publish',
  'customer.checklists.archive',
  'customer.assignments.read',
  'customer.assignments.create',
  'customer.assignments.update',
  'customer.assignments.cancel',
  'customer.schedules.manage',
  'customer.inspections.read',
  'customer.inspections.execute',
  'customer.inspections.submit',
  'customer.inspections.review',
  'customer.inspections.approve',
  'customer.inspections.reject',
  'customer.inspections.reopen',
  'customer.inspection.evidence.read',
  'customer.inspection.evidence.upload',
  'customer.issues.read',
  'customer.issues.manage',
  'customer.issues.verify',
  'customer.audit.read',
  'customer.audit.export',
  'customer.reports.read',
  'customer.reports.export',
  'customer.notifications.manage',
  'customer.activity.read',
  'customer.license.read',
] as const;

/** Matrix Appendix A — baseline role codes (exact order). */
const EXPECTED_PLATFORM_ROLE_CODES = [
  'PLATFORM_SUPER_ADMIN',
  'PLATFORM_OPS_ADMIN',
  'PLATFORM_SUPPORT',
  'PLATFORM_AUDITOR',
] as const;

const EXPECTED_CUSTOMER_ROLE_CODES = [
  'ORG_OWNER',
  'ORG_ADMIN',
  'ORG_MANAGER',
  'ORG_SUPERVISOR',
  'CHECKLIST_AUTHOR',
  'EMPLOYEE',
  'ORG_AUDITOR',
] as const;

const OBSOLETE_COLON_FRAGMENTS = [
  'platform:tenants:manage',
  'platform:licenses:manage',
  'platform:metrics:view',
  'platform:support:request_access',
  'org:settings:update',
  'org:users:manage',
  'org:roles:manage',
  'org:locations:manage',
  'checklist:create',
  'checklist:edit',
  'checklist:publish',
  'checklist:archive',
  'assignment:create',
  'assignment:manage',
  'assignment:view',
  'inspection:execute',
  'inspection:submit',
  'inspection:approve',
  'inspection:reject',
  'inspection:view',
  'evidence:upload',
  'evidence:view',
  'issue:create',
  'issue:assign',
  'issue:resolve',
  'report:view',
  'report:export',
] as const;

describe('C2.0 canonical permission catalogue', () => {
  it('matches official matrix platform permission keys exactly', () => {
    assert.deepEqual([...PLATFORM_PERMISSION_KEYS], [...EXPECTED_PLATFORM_PERMISSION_KEYS]);
    assert.equal(PLATFORM_PERMISSION_KEYS.length, 24);
  });

  it('matches official matrix customer permission keys exactly', () => {
    assert.deepEqual([...CUSTOMER_PERMISSION_KEYS], [...EXPECTED_CUSTOMER_PERMISSION_KEYS]);
    // 41 matrix keys + customer.domains.manage (P3-M3.0 D-P3-M3-09; DB seed deferred to M3.1)
    assert.equal(CUSTOMER_PERMISSION_KEYS.length, 42);
  });

  it('matches full official catalogue (66 keys)', () => {
    assert.deepEqual(
      [...ALL_PERMISSION_KEYS],
      [...EXPECTED_PLATFORM_PERMISSION_KEYS, ...EXPECTED_CUSTOMER_PERMISSION_KEYS],
    );
    assert.equal(ALL_PERMISSION_KEYS.length, 66);
  });

  it('PermissionKey enum values equal the ordered catalogue with no extras', () => {
    const enumValues = Object.values(PermissionKey).filter(
      (v) => typeof v === 'string',
    ) as string[];
    assert.deepEqual(enumValues.sort(), [...ALL_PERMISSION_KEYS].sort());
  });

  it('permission keys are unique', () => {
    const set = new Set(ALL_PERMISSION_KEYS);
    assert.equal(set.size, ALL_PERMISSION_KEYS.length);
  });

  it('every key uses approved dot-notation platform.* or customer.* namespace', () => {
    for (const key of ALL_PERMISSION_KEYS) {
      assert.match(key, /^(platform|customer)(\.[a-z0-9_]+)+$/);
      assert.ok(!key.includes(':'));
    }
  });

  it('retains no obsolete colon-notation keys in the canonical catalogue', () => {
    const catalogue = new Set(ALL_PERMISSION_KEYS as readonly string[]);
    for (const obsolete of OBSOLETE_COLON_FRAGMENTS) {
      assert.equal(catalogue.has(obsolete), false, `obsolete key present: ${obsolete}`);
    }
    for (const key of ALL_PERMISSION_KEYS) {
      assert.equal(key.includes(':'), false, `colon found in ${key}`);
    }
  });

  it('keeps platform and customer permission catalogues distinct', () => {
    for (const key of PLATFORM_PERMISSION_KEYS) {
      assert.ok(key.startsWith('platform.'));
    }
    for (const key of CUSTOMER_PERMISSION_KEYS) {
      assert.ok(key.startsWith('customer.'));
    }
    const overlap = PLATFORM_PERMISSION_KEYS.filter((k) =>
      (CUSTOMER_PERMISSION_KEYS as readonly string[]).includes(k),
    );
    assert.deepEqual(overlap, []);
  });
});

describe('C2.0 baseline role catalogue', () => {
  it('matches official Appendix A platform role codes exactly', () => {
    assert.deepEqual([...PLATFORM_ROLE_CODES], [...EXPECTED_PLATFORM_ROLE_CODES]);
    assert.equal(PLATFORM_ROLE_CODES.length, 4);
  });

  it('matches official Appendix A customer role codes exactly', () => {
    assert.deepEqual([...CUSTOMER_ROLE_CODES], [...EXPECTED_CUSTOMER_ROLE_CODES]);
    assert.equal(CUSTOMER_ROLE_CODES.length, 7);
  });

  it('includes complete baseline role set (11 roles)', () => {
    assert.deepEqual(
      [...ALL_BASELINE_ROLE_CODES],
      [...EXPECTED_PLATFORM_ROLE_CODES, ...EXPECTED_CUSTOMER_ROLE_CODES],
    );
    assert.equal(ALL_BASELINE_ROLE_CODES.length, 11);
  });

  it('includes Platform Auditor and Checklist Author', () => {
    assert.equal(PlatformRole.AUDITOR, 'PLATFORM_AUDITOR');
    assert.equal(CustomerRole.CHECKLIST_AUTHOR, 'CHECKLIST_AUTHOR');
    assert.ok((ALL_BASELINE_ROLE_CODES as readonly string[]).includes('PLATFORM_AUDITOR'));
    assert.ok((ALL_BASELINE_ROLE_CODES as readonly string[]).includes('CHECKLIST_AUTHOR'));
  });

  it('keeps platform and customer role catalogues distinct', () => {
    const platformSet = new Set(PLATFORM_ROLE_CODES as readonly string[]);
    const customerSet = new Set(CUSTOMER_ROLE_CODES as readonly string[]);
    for (const code of platformSet) {
      assert.equal(customerSet.has(code), false);
    }
    assert.equal(Object.values(PlatformRole).length, 4);
    assert.equal(Object.values(CustomerRole).length, 7);
  });

  it('role codes are unique', () => {
    assert.equal(new Set(ALL_BASELINE_ROLE_CODES).size, ALL_BASELINE_ROLE_CODES.length);
  });
});

describe('C2.0 role-store authority documentation', () => {
  it('documents user_roles graph as authoritative and users.roles as non-authz', () => {
    assert.equal(
      ROLE_STORE_AUTHORITY.authoritativeAssignmentPath,
      'user_roles → roles → role_permissions → permissions',
    );
    assert.equal(ROLE_STORE_AUTHORITY.denormalizedFieldDeprecatedForAuthorization, 'users.roles');
    assert.equal(
      ROLE_STORE_AUTHORITY.denormalizedFieldTemporaryPurpose,
      'login-helper compatibility only',
    );
  });
});
