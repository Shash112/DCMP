/**
 * C2.2-S4 AuthController /auth/me enrichment unit tests (no PostgreSQL / DPoP).
 * Run: node --import tsx --test src/modules/auth/__tests__/auth-me.enrichment.unit.spec.ts
 */
import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import { AuthController } from '../auth.controller';
import { AuthHttpException } from '../errors/auth.errors';
import type { AuthService } from '../auth.service';
import type { PasswordRecoveryService } from '../password-recovery.service';
import {
  CustomerPermissionResolutionErrors,
  CustomerPermissionResolutionException,
} from '../../roles/customer-permission-resolution.errors';
import type { CustomerPermissionResolutionService } from '../../roles/customer-permission-resolution.service';
import type { TenantRequest } from '../../../common/middleware/tenant.middleware';

const ORG = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER = 'c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const USER = 'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001';
const SESSION = 'c22sess1-aaaa-4aaa-8aaa-aaaaaaaa0001';

function makeController(resolver?: CustomerPermissionResolutionService | null) {
  return new AuthController(
    {} as AuthService,
    {} as PasswordRecoveryService,
    resolver === null ? undefined : resolver,
  );
}

describe('AuthController.me enrichment (unit)', () => {
  it('returns five approved fields from verifiedAuth + resolver', async () => {
    const resolveAssignedRolesAndEffectivePermissions = mock.fn(async () => ({
      roles: ['ORG_ADMIN'],
      permissions: ['customer.roles.read', 'customer.users.read'],
    }));
    const controller = makeController({
      resolveAssignedRolesAndEffectivePermissions,
    } as unknown as CustomerPermissionResolutionService);

    const req = {
      verifiedAuth: {
        organizationId: ORG,
        userId: USER,
        sessionId: SESSION,
        source: 'access_token',
      },
    } as TenantRequest;

    const body = await controller.me(req);
    assert.deepEqual(body, {
      sub: USER,
      orgId: ORG,
      sid: SESSION,
      roles: ['ORG_ADMIN'],
      permissions: ['customer.roles.read', 'customer.users.read'],
    });
    assert.deepEqual(Object.keys(body).sort(), [
      'orgId',
      'permissions',
      'roles',
      'sid',
      'sub',
    ]);
    assert.equal(resolveAssignedRolesAndEffectivePermissions.mock.callCount(), 1);
  });

  it('returns 503 when resolution provider is unavailable', async () => {
    const controller = makeController(null);
    const req = {
      verifiedAuth: {
        organizationId: ORG,
        userId: USER,
        sessionId: SESSION,
        source: 'access_token',
      },
    } as TenantRequest;
    await assert.rejects(
      () => controller.me(req),
      (err: unknown) =>
        err instanceof CustomerPermissionResolutionException &&
        err.resolutionCode === 'PRISMA_RUNTIME_UNAVAILABLE' &&
        err.getStatus() === 503,
    );
  });

  it('returns 401 when verifiedAuth is missing', async () => {
    const controller = makeController({
      resolveAssignedRolesAndEffectivePermissions: mock.fn(async () => ({
        roles: [],
        permissions: [],
      })),
    } as unknown as CustomerPermissionResolutionService);
    await assert.rejects(
      () => controller.me({} as TenantRequest),
      (err: unknown) => err instanceof AuthHttpException && err.getStatus() === 401,
    );
  });

  it('rejects spoofed tenant claim', async () => {
    const controller = makeController({
      resolveAssignedRolesAndEffectivePermissions: mock.fn(async () => ({
        roles: ['ORG_ADMIN'],
        permissions: ['customer.roles.read'],
      })),
    } as unknown as CustomerPermissionResolutionService);
    await assert.rejects(
      () =>
        controller.me({
          verifiedAuth: {
            organizationId: ORG,
            userId: USER,
            sessionId: SESSION,
            source: 'access_token',
          },
          tenantClaim: { claimedOrganizationId: OTHER },
        } as TenantRequest),
      (err: unknown) => err instanceof AuthHttpException && err.getStatus() === 403,
    );
  });

  it('propagates DATABASE_FAILURE without partial identity success', async () => {
    const controller = makeController({
      resolveAssignedRolesAndEffectivePermissions: mock.fn(async () => {
        throw CustomerPermissionResolutionErrors.databaseFailure();
      }),
    } as unknown as CustomerPermissionResolutionService);
    await assert.rejects(
      () =>
        controller.me({
          verifiedAuth: {
            organizationId: ORG,
            userId: USER,
            sessionId: SESSION,
            source: 'access_token',
          },
        } as TenantRequest),
      (err: unknown) =>
        err instanceof CustomerPermissionResolutionException &&
        err.resolutionCode === 'DATABASE_FAILURE' &&
        err.getStatus() === 503,
    );
  });

  it('ignores fabricated JWT role/permission claims on the request', async () => {
    const resolveAssignedRolesAndEffectivePermissions = mock.fn(async () => ({
      roles: ['EMPLOYEE'],
      permissions: ['customer.inspections.read'],
    }));
    const controller = makeController({
      resolveAssignedRolesAndEffectivePermissions,
    } as unknown as CustomerPermissionResolutionService);

    const body = await controller.me({
      verifiedAuth: {
        organizationId: ORG,
        userId: USER,
        sessionId: SESSION,
        source: 'access_token',
      },
      user: {
        roles: ['ORG_ADMIN'],
        permissions: ['customer.roles.read', 'customer.roles.manage'],
      },
    } as unknown as TenantRequest);

    assert.deepEqual(body.roles, ['EMPLOYEE']);
    assert.deepEqual(body.permissions, ['customer.inspections.read']);
    const call = resolveAssignedRolesAndEffectivePermissions.mock.calls[0];
    assert.ok(call);
  });
});
