/**
 * C2.2-S5-C PlatformMeController + VerifiedPlatformAuthGuard unit tests (no PostgreSQL).
 * Run: node --import tsx --test src/modules/platform-admin/__tests__/platform-me.unit.spec.ts
 */
import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import type { ExecutionContext } from '@nestjs/common';
import { PlatformMeController } from '../platform-me.controller';
import { VerifiedPlatformAuthGuard } from '../guards/verified-platform-auth.guard';
import { assertVerifiedPlatformAuth } from '../assert-verified-platform-auth';
import { AuthHttpException } from '../../auth/errors/auth.errors';
import { PlatformPermissionsGuardException } from '../platform-permissions.errors';
import {
  PlatformPermissionResolutionErrors,
  PlatformPermissionResolutionException,
} from '../platform-permission-resolution.errors';
import type { PlatformPermissionResolutionService } from '../platform-permission-resolution.service';
import type { TenantRequest } from '../../../common/middleware/tenant.middleware';
import type {
  RequestWithPlatformAuth,
  VerifiedPlatformAuthContext,
} from '../platform-permission-metadata.types';

const ADMIN = 'c22f0001-aaaa-4aaa-8aaa-aaaaaaaa0001';
const ORG = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

type Req = TenantRequest & RequestWithPlatformAuth;

function makeContext(req: Partial<Req>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => req,
    }),
  } as unknown as ExecutionContext;
}

/**
 * Test-file-local harness probe (same rules as Nest integration harness).
 * Not registered in production modules.
 */
class PlatformTestHarnessAuthGuardProbe {
  static next: VerifiedPlatformAuthContext | null = null;

  canActivate(context: ExecutionContext): boolean {
    if (process.env.NODE_ENV !== 'test') {
      throw new Error('PlatformTestHarnessAuthGuard is test-only');
    }
    const req = context.switchToHttp().getRequest<Req>();
    // Never read headers/query/body for identity.
    if (PlatformTestHarnessAuthGuardProbe.next) {
      req.verifiedPlatformAuth = PlatformTestHarnessAuthGuardProbe.next;
    }
    // Never derive from customer verifiedAuth.
    assertVerifiedPlatformAuth(req.verifiedPlatformAuth);
    return true;
  }
}

describe('VerifiedPlatformAuthGuard (unit)', () => {
  const guard = new VerifiedPlatformAuthGuard();

  it('accepts valid verifiedPlatformAuth', () => {
    assert.equal(
      guard.canActivate(
        makeContext({
          verifiedPlatformAuth: { adminId: ADMIN, source: 'test_harness' },
        }),
      ),
      true,
    );
  });

  it('missing principal → 401', () => {
    assert.throws(
      () => guard.canActivate(makeContext({})),
      (err: unknown) => err instanceof AuthHttpException && err.getStatus() === 401,
    );
  });

  it('customer verifiedAuth alone → 401', () => {
    assert.throws(
      () =>
        guard.canActivate(
          makeContext({
            verifiedAuth: {
              organizationId: ORG,
              userId: 'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001',
              source: 'access_token',
            },
          }),
        ),
      (err: unknown) => err instanceof AuthHttpException && err.getStatus() === 401,
    );
  });

  it('malformed principal → 403', () => {
    assert.throws(
      () =>
        guard.canActivate(
          makeContext({
            verifiedPlatformAuth: {
              adminId: 'not-a-uuid',
              source: 'test_harness',
            },
          }),
        ),
      (err: unknown) =>
        err instanceof PlatformPermissionsGuardException &&
        err.guardCode === 'INVALID_PRINCIPAL' &&
        err.getStatus() === 403,
    );
  });
});

describe('PlatformMeController (unit)', () => {
  it('returns approved DTO from principal + resolver', async () => {
    const resolveEffectivePlatformPermissions = mock.fn(async () => ({
      roles: ['PLATFORM_OPS_ADMIN'],
      permissions: ['platform.dashboard.read', 'platform.organizations.read'],
    }));
    const controller = new PlatformMeController({
      resolveEffectivePlatformPermissions,
    } as unknown as PlatformPermissionResolutionService);

    const body = await controller.me({
      verifiedPlatformAuth: { adminId: ADMIN, source: 'test_harness' },
    } as Req);

    assert.deepEqual(body, {
      sub: ADMIN,
      roles: ['PLATFORM_OPS_ADMIN'],
      permissions: ['platform.dashboard.read', 'platform.organizations.read'],
    });
    assert.deepEqual(Object.keys(body).sort(), ['permissions', 'roles', 'sub']);
    assert.equal(resolveEffectivePlatformPermissions.mock.callCount(), 1);
  });

  it('503 when resolution provider unavailable', async () => {
    const controller = new PlatformMeController(undefined);
    await assert.rejects(
      () =>
        controller.me({
          verifiedPlatformAuth: { adminId: ADMIN, source: 'test_harness' },
        } as Req),
      (err: unknown) =>
        err instanceof PlatformPermissionResolutionException &&
        err.resolutionCode === 'PRISMA_RUNTIME_UNAVAILABLE' &&
        err.getStatus() === 503,
    );
  });

  it('preserves resolver ADMIN_INACTIVE as 403', async () => {
    const controller = new PlatformMeController({
      resolveEffectivePlatformPermissions: mock.fn(async () => {
        throw PlatformPermissionResolutionErrors.adminInactive();
      }),
    } as unknown as PlatformPermissionResolutionService);
    await assert.rejects(
      () =>
        controller.me({
          verifiedPlatformAuth: { adminId: ADMIN, source: 'test_harness' },
        } as Req),
      (err: unknown) =>
        err instanceof PlatformPermissionResolutionException &&
        err.resolutionCode === 'ADMIN_INACTIVE',
    );
  });

  it('preserves resolver DATABASE_FAILURE as 503', async () => {
    const controller = new PlatformMeController({
      resolveEffectivePlatformPermissions: mock.fn(async () => {
        throw PlatformPermissionResolutionErrors.databaseFailure();
      }),
    } as unknown as PlatformPermissionResolutionService);
    await assert.rejects(
      () =>
        controller.me({
          verifiedPlatformAuth: { adminId: ADMIN, source: 'test_harness' },
        } as Req),
      (err: unknown) =>
        err instanceof PlatformPermissionResolutionException &&
        err.resolutionCode === 'DATABASE_FAILURE' &&
        err.getStatus() === 503,
    );
  });
});

describe('Platform test harness (unit — test-file-local)', () => {
  it('establishes valid test principal', () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = 'test';
    try {
      const guard = new PlatformTestHarnessAuthGuardProbe();
      PlatformTestHarnessAuthGuardProbe.next = {
        adminId: ADMIN,
        source: 'test_harness',
      };
      const req: Partial<Req> = {};
      assert.equal(guard.canActivate(makeContext(req)), true);
      assert.deepEqual(req.verifiedPlatformAuth, {
        adminId: ADMIN,
        source: 'test_harness',
      });
    } finally {
      process.env.NODE_ENV = prev;
      PlatformTestHarnessAuthGuardProbe.next = null;
    }
  });

  it('missing principal is rejected', () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = 'test';
    try {
      const guard = new PlatformTestHarnessAuthGuardProbe();
      PlatformTestHarnessAuthGuardProbe.next = null;
      assert.throws(
        () => guard.canActivate(makeContext({})),
        (err: unknown) => err instanceof AuthHttpException && err.getStatus() === 401,
      );
    } finally {
      process.env.NODE_ENV = prev;
    }
  });

  it('malformed principal is rejected', () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = 'test';
    try {
      const guard = new PlatformTestHarnessAuthGuardProbe();
      PlatformTestHarnessAuthGuardProbe.next = {
        adminId: 'bad',
        source: 'test_harness',
      };
      assert.throws(
        () => guard.canActivate(makeContext({})),
        (err: unknown) =>
          err instanceof PlatformPermissionsGuardException && err.getStatus() === 403,
      );
    } finally {
      process.env.NODE_ENV = prev;
      PlatformTestHarnessAuthGuardProbe.next = null;
    }
  });

  it('customer principal alone cannot establish platform identity', () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = 'test';
    try {
      const guard = new PlatformTestHarnessAuthGuardProbe();
      PlatformTestHarnessAuthGuardProbe.next = null;
      assert.throws(
        () =>
          guard.canActivate(
            makeContext({
              verifiedAuth: {
                organizationId: ORG,
                userId: 'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001',
                source: 'access_token',
              },
            }),
          ),
        (err: unknown) => err instanceof AuthHttpException && err.getStatus() === 401,
      );
    } finally {
      process.env.NODE_ENV = prev;
    }
  });

  it('harness refuses activation outside test environment', () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const guard = new PlatformTestHarnessAuthGuardProbe();
      PlatformTestHarnessAuthGuardProbe.next = {
        adminId: ADMIN,
        source: 'test_harness',
      };
      assert.throws(() => guard.canActivate(makeContext({})), /test-only/i);
    } finally {
      process.env.NODE_ENV = prev;
      PlatformTestHarnessAuthGuardProbe.next = null;
    }
  });

  it('ordinary HTTP request input cannot influence the principal', () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = 'test';
    try {
      const guard = new PlatformTestHarnessAuthGuardProbe();
      PlatformTestHarnessAuthGuardProbe.next = {
        adminId: ADMIN,
        source: 'test_harness',
      };
      const req: Partial<Req> = {
        headers: {
          'x-platform-admin-id': 'c22fffff-ffff-4fff-8fff-ffffffffffff',
        },
        query: { adminId: 'c22fffff-ffff-4fff-8fff-ffffffffffff' },
        body: { adminId: 'c22fffff-ffff-4fff-8fff-ffffffffffff' },
      };
      assert.equal(guard.canActivate(makeContext(req)), true);
      assert.equal(req.verifiedPlatformAuth?.adminId, ADMIN);
    } finally {
      process.env.NODE_ENV = prev;
      PlatformTestHarnessAuthGuardProbe.next = null;
    }
  });
});
