/**
 * C2.2-S1 fixture-backed integration tests against dcmp_c2_rbac as dcmp_app.
 *
 * Run:
 *   node --import ./src/modules/roles/__tests__/set-c22-rbac-env.ts --import tsx --test \
 *     src/modules/roles/__tests__/customer-permission-resolution.postgres.integration.spec.ts
 *
 * Does not provision, mutate, or clean fixtures.
 */
import assert from 'node:assert/strict';
import { describe, it, before, after } from 'node:test';
import { PrismaService } from '../../../database/prisma.service';
import { TenantTransactionService } from '../../../database/tenant-context/tenant-transaction.service';
import { trustedTenantFromTestHarness } from '../../../database/tenant-context/trusted-tenant-from-auth';
import { CustomerPermissionResolutionService } from '../customer-permission-resolution.service';
import { CustomerPermissionResolutionException } from '../customer-permission-resolution.errors';
import { PermissionKey } from '@dcmp/shared-types';

const ORG_A = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ADMIN_A = 'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001';
const EMPLOYEE_A = 'c22a0002-aaaa-4aaa-8aaa-aaaaaaaa0002';
const ADMIN_B = 'c22b0001-bbbb-4bbb-8bbb-bbbbbbbb0001';
const EMPLOYEE_B = 'c22b0002-bbbb-4bbb-8bbb-bbbbbbbb0002';
const PILOT = PermissionKey.CUSTOMER_ROLES_READ;

describe('C2.2-S1 customer permission resolution (postgres)', () => {
  let prisma: PrismaService;
  let tenants: TenantTransactionService;
  let resolver: CustomerPermissionResolutionService;

  before(async () => {
    assert.equal(process.env.NODE_ENV, 'test');
    assert.equal(process.env.DCMP_PRISMA_RUNTIME, 'true');
    const url = process.env.DATABASE_URL || '';
    assert.match(url, /dcmp_app/);
    assert.match(url, /dcmp_c2_rbac/);
    assert.doesNotMatch(
      url,
      /dcmp_validation|dcmp_full_schema_b2|dcmp_b5_tenant_isolation|dcmp_c11_password_recovery|dcmp_ci_placeholder/,
    );

    prisma = new PrismaService();
    tenants = new TenantTransactionService(prisma);
    resolver = new CustomerPermissionResolutionService(tenants);
    await prisma.onModuleInit();
  });

  after(async () => {
    if (prisma) await prisma.onModuleDestroy();
  });

  it('authenticates as dcmp_app', async () => {
    const id = await prisma.assertRuntimeIdentity();
    assert.equal(id.currentUser, 'dcmp_app');
    assert.equal(id.sessionUser, 'dcmp_app');
  });

  it('Org A Admin resolves customer.roles.read', async () => {
    const tenant = trustedTenantFromTestHarness({
      organizationId: ORG_A,
      userId: ADMIN_A,
    });
    const keys = await resolver.resolveEffectivePermissionKeys({
      tenant,
      userId: ADMIN_A,
    });
    assert.ok(keys.includes(PILOT), `expected ${PILOT} in ${JSON.stringify(keys)}`);
    assert.ok(keys.every((k) => k.startsWith('customer.')));
    assert.deepEqual(
      keys,
      [...keys].sort((a, b) => a.localeCompare(b)),
    );
  });

  it('Org A Employee does not resolve customer.roles.read', async () => {
    const tenant = trustedTenantFromTestHarness({
      organizationId: ORG_A,
      userId: EMPLOYEE_A,
    });
    const keys = await resolver.resolveEffectivePermissionKeys({
      tenant,
      userId: EMPLOYEE_A,
    });
    assert.equal(keys.includes(PILOT), false);
    assert.ok(keys.every((k) => k.startsWith('customer.')));
  });

  it('Org B Admin resolves customer.roles.read', async () => {
    const tenant = trustedTenantFromTestHarness({
      organizationId: ORG_B,
      userId: ADMIN_B,
    });
    const keys = await resolver.resolveEffectivePermissionKeys({
      tenant,
      userId: ADMIN_B,
    });
    assert.ok(keys.includes(PILOT));
  });

  it('Org B Employee does not resolve customer.roles.read', async () => {
    const tenant = trustedTenantFromTestHarness({
      organizationId: ORG_B,
      userId: EMPLOYEE_B,
    });
    const keys = await resolver.resolveEffectivePermissionKeys({
      tenant,
      userId: EMPLOYEE_B,
    });
    assert.equal(keys.includes(PILOT), false);
  });

  it('Org A context cannot resolve Org B user membership', async () => {
    const tenant = trustedTenantFromTestHarness({
      organizationId: ORG_A,
      userId: ADMIN_B,
    });
    await assert.rejects(
      () =>
        resolver.resolveEffectivePermissionKeys({
          tenant,
          userId: ADMIN_B,
        }),
      (err: unknown) =>
        err instanceof CustomerPermissionResolutionException &&
        err.resolutionCode === 'USER_NOT_IN_TENANT',
    );
  });

  it('Org B context cannot resolve Org A user membership', async () => {
    const tenant = trustedTenantFromTestHarness({
      organizationId: ORG_B,
      userId: ADMIN_A,
    });
    await assert.rejects(
      () =>
        resolver.resolveEffectivePermissionKeys({
          tenant,
          userId: ADMIN_A,
        }),
      (err: unknown) =>
        err instanceof CustomerPermissionResolutionException &&
        err.resolutionCode === 'USER_NOT_IN_TENANT',
    );
  });

  it('users.roles placeholder does not grant customer.roles.read for employee', async () => {
    // Fixtures store roles=['inspector']; EMPLOYEE must still lack pilot key.
    const tenant = trustedTenantFromTestHarness({
      organizationId: ORG_A,
      userId: EMPLOYEE_A,
    });
    const row = await tenants.run(tenant, async (tx) =>
      tx.users.findFirst({
        where: { id: EMPLOYEE_A, organization_id: ORG_A, deleted_at: null },
        select: { roles: true },
      }),
    );
    assert.ok(row);
    assert.ok(Array.isArray(row.roles));
    assert.ok(row.roles.includes('inspector'));
    const keys = await resolver.resolveEffectivePermissionKeys({
      tenant,
      userId: EMPLOYEE_A,
    });
    assert.equal(keys.includes(PILOT), false);
  });

  it('never returns platform permission keys', async () => {
    const tenant = trustedTenantFromTestHarness({
      organizationId: ORG_A,
      userId: ADMIN_A,
    });
    const keys = await resolver.resolveEffectivePermissionKeys({
      tenant,
      userId: ADMIN_A,
    });
    assert.equal(
      keys.some((k) => k.startsWith('platform.')),
      false,
    );
  });

  it('does not mutate fixtures (tenant-scoped counts stable; resolve is read-only)', async () => {
    const countOrg = async (orgId: string, userIds: string[]) => {
      const ctx = trustedTenantFromTestHarness({
        organizationId: orgId,
        userId: userIds[0],
      });
      return tenants.run(ctx, async (tx) => {
        const users = await tx.users.count({
          where: { id: { in: userIds }, organization_id: orgId },
        });
        const urs = await tx.user_roles.count({
          where: { user_id: { in: userIds }, organization_id: orgId },
        });
        return { users, urs };
      });
    };

    const beforeA = await countOrg(ORG_A, [ADMIN_A, EMPLOYEE_A]);
    const beforeB = await countOrg(ORG_B, [ADMIN_B, EMPLOYEE_B]);
    assert.equal(beforeA.users, 2);
    assert.equal(beforeA.urs, 2);
    assert.equal(beforeB.users, 2);
    assert.equal(beforeB.urs, 2);

    await resolver.resolveEffectivePermissionKeys({
      tenant: trustedTenantFromTestHarness({ organizationId: ORG_A, userId: ADMIN_A }),
      userId: ADMIN_A,
    });
    await resolver.resolveEffectivePermissionKeys({
      tenant: trustedTenantFromTestHarness({ organizationId: ORG_B, userId: ADMIN_B }),
      userId: ADMIN_B,
    });

    const afterA = await countOrg(ORG_A, [ADMIN_A, EMPLOYEE_A]);
    const afterB = await countOrg(ORG_B, [ADMIN_B, EMPLOYEE_B]);
    assert.deepEqual(afterA, beforeA);
    assert.deepEqual(afterB, beforeB);
  });

  describe('C2.2-S4 assigned roles + permissions', () => {
    it('Org A Admin returns ORG_ADMIN and customer.roles.read', async () => {
      const result = await resolver.resolveAssignedRolesAndEffectivePermissions({
        tenant: trustedTenantFromTestHarness({
          organizationId: ORG_A,
          userId: ADMIN_A,
        }),
        userId: ADMIN_A,
      });
      assert.ok(result.roles.includes('ORG_ADMIN'));
      assert.deepEqual(
        result.roles,
        [...result.roles].sort((a, b) => a.localeCompare(b)),
      );
      assert.ok(result.permissions.includes(PILOT));
      assert.deepEqual(
        result.permissions,
        [...result.permissions].sort((a, b) => a.localeCompare(b)),
      );
      assert.ok(result.permissions.every((k) => k.startsWith('customer.')));
    });

    it('Org A Employee returns EMPLOYEE without customer.roles.read', async () => {
      const result = await resolver.resolveAssignedRolesAndEffectivePermissions({
        tenant: trustedTenantFromTestHarness({
          organizationId: ORG_A,
          userId: EMPLOYEE_A,
        }),
        userId: EMPLOYEE_A,
      });
      assert.ok(result.roles.includes('EMPLOYEE'));
      assert.equal(result.permissions.includes(PILOT), false);
    });

    it('Org B Admin/Employee are organization-scoped', async () => {
      const admin = await resolver.resolveAssignedRolesAndEffectivePermissions({
        tenant: trustedTenantFromTestHarness({
          organizationId: ORG_B,
          userId: ADMIN_B,
        }),
        userId: ADMIN_B,
      });
      const employee = await resolver.resolveAssignedRolesAndEffectivePermissions({
        tenant: trustedTenantFromTestHarness({
          organizationId: ORG_B,
          userId: EMPLOYEE_B,
        }),
        userId: EMPLOYEE_B,
      });
      assert.ok(admin.roles.includes('ORG_ADMIN'));
      assert.ok(admin.permissions.includes(PILOT));
      assert.ok(employee.roles.includes('EMPLOYEE'));
      assert.equal(employee.permissions.includes(PILOT), false);
    });

    it('cross-tenant membership fails closed', async () => {
      await assert.rejects(
        () =>
          resolver.resolveAssignedRolesAndEffectivePermissions({
            tenant: trustedTenantFromTestHarness({
              organizationId: ORG_A,
              userId: ADMIN_B,
            }),
            userId: ADMIN_B,
          }),
        (err: unknown) =>
          err instanceof CustomerPermissionResolutionException &&
          err.resolutionCode === 'USER_NOT_IN_TENANT',
      );
    });
  });
});
