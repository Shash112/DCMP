/**
 * C2.2-S2 PermissionsGuard + S1 resolver integration against dcmp_c2_rbac.
 *
 * Run:
 *   node --import ./src/modules/roles/__tests__/set-c22-rbac-env.ts --import tsx --test \
 *     src/common/guards/__tests__/permissions.guard.postgres.integration.spec.ts
 *
 * Does not modify fixtures or attach the guard to live product routes.
 */
import assert from 'node:assert/strict';
import { describe, it, before, after, mock } from 'node:test';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionKey } from '@dcmp/shared-types';
import { PrismaService } from '../../../database/prisma.service';
import { TenantTransactionService } from '../../../database/tenant-context/tenant-transaction.service';
import { CustomerPermissionResolutionService } from '../../../modules/roles/customer-permission-resolution.service';
import { PermissionsGuard } from '../permissions.guard';
import { PermissionsGuardException } from '../../authorization/permissions.errors';
import { AuthAuditService } from '../../../modules/auth/audit/auth-audit.service';
import type { TenantRequest } from '../../middleware/tenant.middleware';
import { REQUIRE_PERMISSIONS_KEY } from '../../authorization/permission-metadata.types';

const ORG_A = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ADMIN_A = 'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001';
const EMPLOYEE_A = 'c22a0002-aaaa-4aaa-8aaa-aaaaaaaa0002';
const ADMIN_B = 'c22b0001-bbbb-4bbb-8bbb-bbbbbbbb0001';
const EMPLOYEE_B = 'c22b0002-bbbb-4bbb-8bbb-bbbbbbbb0002';

function makeContext(
  req: Partial<TenantRequest>,
  _meta: unknown,
): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => function handler() {},
    getClass: () => class TestController {},
  } as unknown as ExecutionContext;
}

function makeReflector(meta: unknown): Reflector {
  return {
    getAllAndOverride: mock.fn((key: string) => {
      assert.equal(key, REQUIRE_PERMISSIONS_KEY);
      return meta;
    }),
  } as unknown as Reflector;
}

describe('PermissionsGuard + S1 (postgres integration)', () => {
  let prisma: PrismaService;
  let resolver: CustomerPermissionResolutionService;
  let audit: AuthAuditService;
  let guardFactory: (meta: unknown) => PermissionsGuard;

  before(async () => {
    assert.equal(process.env.NODE_ENV, 'test');
    assert.equal(process.env.DCMP_PRISMA_RUNTIME, 'true');
    const url = process.env.DATABASE_URL || '';
    assert.match(url, /dcmp_app/);
    assert.match(url, /dcmp_c2_rbac/);

    prisma = new PrismaService();
    const tenants = new TenantTransactionService(prisma);
    resolver = new CustomerPermissionResolutionService(tenants);
    audit = new AuthAuditService();
    await prisma.onModuleInit();

    guardFactory = (meta: unknown) =>
      new PermissionsGuard(makeReflector(meta), resolver, audit);
  });

  after(async () => {
    if (prisma) await prisma.onModuleDestroy();
  });

  it('Org A Admin passes allOf customer.roles.read', async () => {
    const guard = guardFactory({
      mode: 'allOf',
      permissions: [PermissionKey.CUSTOMER_ROLES_READ],
    });
    const ok = await guard.canActivate(
      makeContext(
        {
          verifiedAuth: {
            organizationId: ORG_A,
            userId: ADMIN_A,
            source: 'access_token',
          },
        },
        null,
      ),
    );
    assert.equal(ok, true);
  });

  it('Org A Employee is denied allOf customer.roles.read', async () => {
    const before = audit.events.length;
    const guard = guardFactory({
      mode: 'allOf',
      permissions: [PermissionKey.CUSTOMER_ROLES_READ],
    });
    await assert.rejects(
      () =>
        guard.canActivate(
          makeContext(
            {
              verifiedAuth: {
                organizationId: ORG_A,
                userId: EMPLOYEE_A,
                source: 'access_token',
              },
              method: 'GET',
              originalUrl: '/api/v1/roles',
            } as Partial<TenantRequest>,
            null,
          ),
        ),
      (err: unknown) =>
        err instanceof PermissionsGuardException && err.guardCode === 'PERMISSION_DENIED',
    );
    const denial = audit.events.slice(before).find((e) => e.category === 'AUTHZ_DENIAL');
    assert.ok(denial);
    assert.equal(denial.actorId, EMPLOYEE_A);
    assert.equal(denial.organizationId, ORG_A);
    assert.match(denial.detail, /PERMISSION_DENIED/);
    assert.match(denial.detail, /customer\.roles\.read/);
  });

  it('Org B Admin passes; Org B Employee denied', async () => {
    const meta = {
      mode: 'allOf' as const,
      permissions: [PermissionKey.CUSTOMER_ROLES_READ],
    };
    assert.equal(
      await guardFactory(meta).canActivate(
        makeContext(
          {
            verifiedAuth: {
              organizationId: ORG_B,
              userId: ADMIN_B,
              source: 'access_token',
            },
          },
          null,
        ),
      ),
      true,
    );
    await assert.rejects(
      () =>
        guardFactory(meta).canActivate(
          makeContext(
            {
              verifiedAuth: {
                organizationId: ORG_B,
                userId: EMPLOYEE_B,
                source: 'access_token',
              },
            },
            null,
          ),
        ),
      PermissionsGuardException,
    );
  });

  it('cross-tenant verified user under wrong org fails closed via S1', async () => {
    const guard = guardFactory({
      mode: 'allOf',
      permissions: [PermissionKey.CUSTOMER_ROLES_READ],
    });
    await assert.rejects(
      () =>
        guard.canActivate(
          makeContext(
            {
              verifiedAuth: {
                organizationId: ORG_A,
                userId: ADMIN_B,
                source: 'access_token',
              },
            },
            null,
          ),
        ),
      (err: unknown) =>
        err instanceof Error &&
        ('resolutionCode' in err
          ? (err as { resolutionCode: string }).resolutionCode === 'USER_NOT_IN_TENANT'
          : true),
    );
  });
});
