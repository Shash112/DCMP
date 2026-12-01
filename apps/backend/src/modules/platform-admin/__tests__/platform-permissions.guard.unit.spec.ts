/**
 * C2.2-S5-B PlatformPermissionsGuard unit tests — mocked resolver (not live Postgres allow-path).
 * Platform principals are injected on request stubs inside this test file only (D-C22-S5-B-01).
 *
 * Run: node --import tsx --test src/modules/platform-admin/__tests__/platform-permissions.guard.unit.spec.ts
 */
import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import { Reflector } from '@nestjs/core';
import type { ExecutionContext } from '@nestjs/common';
import { PermissionKey } from '@dcmp/shared-types';
import { PlatformPermissionsGuard } from '../guards/platform-permissions.guard';
import { PlatformPermissionsGuardException } from '../platform-permissions.errors';
import { AuthHttpException } from '../../auth/errors/auth.errors';
import { AuthAuditService } from '../../auth/audit/auth-audit.service';
import {
  PlatformPermissionResolutionErrors,
  PlatformPermissionResolutionException,
} from '../platform-permission-resolution.errors';
import type { PlatformPermissionResolutionService } from '../platform-permission-resolution.service';
import type { TenantRequest } from '../../../common/middleware/tenant.middleware';
import {
  EFFECTIVE_PLATFORM_PERMISSIONS_REQ_KEY,
  type RequestWithPlatformAuth,
  type VerifiedPlatformAuthContext,
} from '../platform-permission-metadata.types';
import { PermissionsGuard } from '../../../common/guards/permissions.guard';
import type { CustomerPermissionResolutionService } from '../../roles/customer-permission-resolution.service';
import { PermissionsGuardException } from '../../../common/authorization/permissions.errors';

const ADMIN = 'c22f0001-aaaa-4aaa-8aaa-aaaaaaaa0001';
const ORG = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

type PlatformReq = Partial<TenantRequest> &
  RequestWithPlatformAuth &
  Record<string, unknown>;

function makeContext(req: PlatformReq): ExecutionContext {
  const handler = function handler() {
    /* noop */
  };
  return {
    switchToHttp: () => ({
      getRequest: () => req,
    }),
    getHandler: () => handler,
    getClass: () => class TestController {},
  } as unknown as ExecutionContext;
}

function makeReflector(meta: unknown): Reflector {
  return {
    getAllAndOverride: mock.fn(() => meta),
  } as unknown as Reflector;
}

function makeResolver(
  result:
    | { roles: string[]; permissions: string[] }
    | (() => Promise<{ roles: string[]; permissions: string[] }>),
) {
  const resolveEffectivePlatformPermissions = mock.fn(async () =>
    typeof result === 'function' ? result() : result,
  );
  return {
    resolveEffectivePlatformPermissions,
  } as unknown as PlatformPermissionResolutionService & {
    resolveEffectivePlatformPermissions: ReturnType<typeof mock.fn>;
  };
}

function makeAudit(recordImpl?: (event: unknown) => void): AuthAuditService {
  const audit = new AuthAuditService();
  if (recordImpl) {
    audit.record = recordImpl as AuthAuditService['record'];
  }
  return audit;
}

function makeGuard(options: {
  meta: unknown;
  permissions?: string[];
  audit?: AuthAuditService;
  resolver?: PlatformPermissionResolutionService & {
    resolveEffectivePlatformPermissions: ReturnType<typeof mock.fn>;
  };
}) {
  const audit = options.audit ?? makeAudit();
  const resolver =
    options.resolver ??
    makeResolver({
      roles: ['PLATFORM_OPS_ADMIN'],
      permissions: options.permissions ?? [PermissionKey.PLATFORM_DASHBOARD_READ],
    });
  return {
    guard: new PlatformPermissionsGuard(makeReflector(options.meta), resolver, audit),
    resolver,
    audit,
  };
}

/** Test-file-only principal injection (D-C22-S5-B-01). */
function platformReq(
  extra: PlatformReq = {},
  principal: VerifiedPlatformAuthContext | null = {
    adminId: ADMIN,
    source: 'test_harness',
  },
): PlatformReq {
  const base: PlatformReq = {};
  if (principal) {
    base.verifiedPlatformAuth = principal;
  }
  return { ...base, ...extra };
}

describe('PlatformPermissionsGuard (unit — mocked allow-path)', () => {
  it('missing platform principal → 401', async () => {
    const { guard, audit } = makeGuard({
      meta: { mode: 'allOf', permissions: [PermissionKey.PLATFORM_DASHBOARD_READ] },
    });
    await assert.rejects(
      () => guard.canActivate(makeContext({})),
      (err: unknown) => err instanceof AuthHttpException && err.getStatus() === 401,
    );
    assert.equal(audit.events.filter((e) => e.category === 'AUTHZ_DENIAL').length, 0);
  });

  it('customer verifiedAuth without platform principal → 401', async () => {
    const { guard } = makeGuard({
      meta: { mode: 'allOf', permissions: [PermissionKey.PLATFORM_DASHBOARD_READ] },
    });
    await assert.rejects(
      () =>
        guard.canActivate(
          makeContext(
            platformReq(
              {
                verifiedAuth: {
                  organizationId: ORG,
                  userId: 'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001',
                  source: 'access_token',
                },
              },
              null,
            ),
          ),
        ),
      (err: unknown) => err instanceof AuthHttpException && err.getStatus() === 401,
    );
  });

  it('malformed principal (invalid admin UUID) → 403', async () => {
    const { guard } = makeGuard({
      meta: { mode: 'allOf', permissions: [PermissionKey.PLATFORM_DASHBOARD_READ] },
    });
    await assert.rejects(
      () =>
        guard.canActivate(
          makeContext(
            platformReq({}, { adminId: 'not-a-uuid', source: 'test_harness' }),
          ),
        ),
      (err: unknown) =>
        err instanceof PlatformPermissionsGuardException &&
        err.guardCode === 'INVALID_PRINCIPAL' &&
        err.getStatus() === 403,
    );
  });

  it('wrong-kind principal source → 403', async () => {
    const { guard } = makeGuard({
      meta: { mode: 'allOf', permissions: [PermissionKey.PLATFORM_DASHBOARD_READ] },
    });
    await assert.rejects(
      () =>
        guard.canActivate(
          makeContext(
            platformReq(
              {},
              {
                adminId: ADMIN,
                source: 'platform_access_token' as 'test_harness',
              },
            ),
          ),
        ),
      (err: unknown) =>
        err instanceof PlatformPermissionsGuardException &&
        err.guardCode === 'INVALID_PRINCIPAL',
    );
  });

  it('mocked allow-path: valid principal with required permission → allowed', async () => {
    const { guard } = makeGuard({
      meta: { mode: 'allOf', permissions: [PermissionKey.PLATFORM_DASHBOARD_READ] },
      permissions: [PermissionKey.PLATFORM_DASHBOARD_READ],
    });
    const ok = await guard.canActivate(makeContext(platformReq()));
    assert.equal(ok, true);
  });

  it('valid principal without required permission → 403 + AUTHZ_DENIAL platform', async () => {
    const { guard, audit } = makeGuard({
      meta: { mode: 'allOf', permissions: [PermissionKey.PLATFORM_AUDIT_READ] },
      permissions: [PermissionKey.PLATFORM_DASHBOARD_READ],
    });
    await assert.rejects(
      () =>
        guard.canActivate(
          makeContext(
            platformReq({
              method: 'GET',
              originalUrl: '/api/v1/platform/test',
              requestId: 'plat-req-1',
            }),
          ),
        ),
      (err: unknown) =>
        err instanceof PlatformPermissionsGuardException &&
        err.guardCode === 'PERMISSION_DENIED',
    );
    const denial = audit.events.find((e) => e.category === 'AUTHZ_DENIAL');
    assert.ok(denial);
    assert.equal(denial.actorId, ADMIN);
    const detail = JSON.parse(denial.detail) as Record<string, unknown>;
    assert.equal(detail.principalKind, 'platform');
    assert.equal(detail.outcome, 'denied');
    assert.equal(detail.reason, 'PERMISSION_DENIED');
    assert.equal(detail.adminId, ADMIN);
    assert.equal(detail.mode, 'allOf');
    assert.deepEqual(detail.permissions, [PermissionKey.PLATFORM_AUDIT_READ]);
    assert.equal(detail.requestId, 'plat-req-1');
    assert.ok(!('effectivePermissions' in detail));
    assert.ok(!('accessToken' in detail));
  });

  it('allOf grants when all keys exist (mocked)', async () => {
    const { guard } = makeGuard({
      meta: {
        mode: 'allOf',
        permissions: [
          PermissionKey.PLATFORM_DASHBOARD_READ,
          PermissionKey.PLATFORM_ORGANIZATIONS_READ,
        ],
      },
      permissions: [
        PermissionKey.PLATFORM_DASHBOARD_READ,
        PermissionKey.PLATFORM_ORGANIZATIONS_READ,
      ],
    });
    assert.equal(await guard.canActivate(makeContext(platformReq())), true);
  });

  it('allOf denies when one key missing (mocked)', async () => {
    const { guard } = makeGuard({
      meta: {
        mode: 'allOf',
        permissions: [
          PermissionKey.PLATFORM_DASHBOARD_READ,
          PermissionKey.PLATFORM_AUDIT_READ,
        ],
      },
      permissions: [PermissionKey.PLATFORM_DASHBOARD_READ],
    });
    await assert.rejects(
      () => guard.canActivate(makeContext(platformReq())),
      (err: unknown) =>
        err instanceof PlatformPermissionsGuardException &&
        err.guardCode === 'PERMISSION_DENIED',
    );
  });

  it('anyOf grants when one key exists (mocked)', async () => {
    const { guard } = makeGuard({
      meta: {
        mode: 'anyOf',
        permissions: [
          PermissionKey.PLATFORM_AUDIT_READ,
          PermissionKey.PLATFORM_DASHBOARD_READ,
        ],
      },
      permissions: [PermissionKey.PLATFORM_DASHBOARD_READ],
    });
    assert.equal(await guard.canActivate(makeContext(platformReq())), true);
  });

  it('anyOf denies when no keys exist (mocked)', async () => {
    const { guard } = makeGuard({
      meta: { mode: 'anyOf', permissions: [PermissionKey.PLATFORM_AUDIT_READ] },
      permissions: [PermissionKey.PLATFORM_DASHBOARD_READ],
    });
    await assert.rejects(
      () => guard.canActivate(makeContext(platformReq())),
      (err: unknown) =>
        err instanceof PlatformPermissionsGuardException &&
        err.guardCode === 'PERMISSION_DENIED',
    );
  });

  it('preserves resolver ADMIN_NOT_FOUND as 403', async () => {
    const { guard } = makeGuard({
      meta: { mode: 'allOf', permissions: [PermissionKey.PLATFORM_DASHBOARD_READ] },
      resolver: makeResolver(async () => {
        throw PlatformPermissionResolutionErrors.adminNotFound();
      }),
    });
    await assert.rejects(
      () => guard.canActivate(makeContext(platformReq())),
      (err: unknown) =>
        err instanceof PlatformPermissionResolutionException &&
        err.resolutionCode === 'ADMIN_NOT_FOUND' &&
        err.getStatus() === 403,
    );
  });

  it('preserves resolver ADMIN_INACTIVE as 403', async () => {
    const { guard } = makeGuard({
      meta: { mode: 'allOf', permissions: [PermissionKey.PLATFORM_DASHBOARD_READ] },
      resolver: makeResolver(async () => {
        throw PlatformPermissionResolutionErrors.adminInactive();
      }),
    });
    await assert.rejects(
      () => guard.canActivate(makeContext(platformReq())),
      (err: unknown) =>
        err instanceof PlatformPermissionResolutionException &&
        err.resolutionCode === 'ADMIN_INACTIVE',
    );
  });

  it('preserves resolver DATABASE_FAILURE as 503', async () => {
    const { guard, audit } = makeGuard({
      meta: { mode: 'allOf', permissions: [PermissionKey.PLATFORM_DASHBOARD_READ] },
      resolver: makeResolver(async () => {
        throw PlatformPermissionResolutionErrors.databaseFailure();
      }),
    });
    await assert.rejects(
      () => guard.canActivate(makeContext(platformReq())),
      (err: unknown) =>
        err instanceof PlatformPermissionResolutionException &&
        err.resolutionCode === 'DATABASE_FAILURE' &&
        err.getStatus() === 503,
    );
    assert.equal(audit.events.filter((e) => e.category === 'AUTHZ_DENIAL').length, 0);
  });

  it('missing metadata → 403', async () => {
    const { guard } = makeGuard({ meta: undefined });
    await assert.rejects(
      () => guard.canActivate(makeContext(platformReq())),
      (err: unknown) =>
        err instanceof PlatformPermissionsGuardException &&
        err.guardCode === 'MISSING_METADATA',
    );
  });

  it('invalid / runtime malformed metadata → 403', async () => {
    const { guard } = makeGuard({
      meta: { mode: 'maybe', permissions: [PermissionKey.PLATFORM_DASHBOARD_READ] },
    });
    await assert.rejects(
      () => guard.canActivate(makeContext(platformReq())),
      (err: unknown) =>
        err instanceof PlatformPermissionsGuardException &&
        err.guardCode === 'INVALID_METADATA',
    );
  });

  it('audit sink failure still returns PERMISSION_DENIED (never allows)', async () => {
    const audit = makeAudit(() => {
      throw new Error('audit sink unavailable');
    });
    const { guard } = makeGuard({
      meta: { mode: 'allOf', permissions: [PermissionKey.PLATFORM_DASHBOARD_READ] },
      permissions: [],
      audit,
    });
    await assert.rejects(
      () => guard.canActivate(makeContext(platformReq())),
      (err: unknown) =>
        err instanceof PlatformPermissionsGuardException &&
        err.guardCode === 'PERMISSION_DENIED',
    );
  });

  it('two independent requests → resolver called twice (no cross-request cache)', async () => {
    const { guard, resolver } = makeGuard({
      meta: { mode: 'allOf', permissions: [PermissionKey.PLATFORM_DASHBOARD_READ] },
      permissions: [PermissionKey.PLATFORM_DASHBOARD_READ],
    });
    await guard.canActivate(makeContext(platformReq()));
    await guard.canActivate(makeContext(platformReq()));
    assert.equal(resolver.resolveEffectivePlatformPermissions.mock.callCount(), 2);
  });

  it('reuses request-local effective permissions within the same request', async () => {
    const { guard, resolver } = makeGuard({
      meta: { mode: 'allOf', permissions: [PermissionKey.PLATFORM_DASHBOARD_READ] },
      permissions: [PermissionKey.PLATFORM_DASHBOARD_READ],
    });
    const req = platformReq();
    await guard.canActivate(makeContext(req));
    await guard.canActivate(makeContext(req));
    assert.equal(resolver.resolveEffectivePlatformPermissions.mock.callCount(), 1);
    assert.ok(Array.isArray(req[EFFECTIVE_PLATFORM_PERMISSIONS_REQ_KEY]));
  });

  it('organization / tenant headers have no authorization effect', async () => {
    const { guard, resolver } = makeGuard({
      meta: { mode: 'allOf', permissions: [PermissionKey.PLATFORM_DASHBOARD_READ] },
      permissions: [],
    });
    await assert.rejects(
      () =>
        guard.canActivate(
          makeContext(
            platformReq({
              tenantClaim: { claimedOrganizationId: ORG },
              headers: { 'x-organization-id': ORG },
            } as PlatformReq),
          ),
        ),
      (err: unknown) =>
        err instanceof PlatformPermissionsGuardException &&
        err.guardCode === 'PERMISSION_DENIED',
    );
    const call = resolver.resolveEffectivePlatformPermissions.mock.calls[0]
      ?.arguments as unknown as [{ adminId: string }];
    assert.deepEqual(call?.[0], { adminId: ADMIN });
  });
});

describe('Customer PermissionsGuard reciprocity (no customer code changes)', () => {
  it('platform-only principal cannot satisfy existing customer PermissionsGuard', async () => {
    const reflector = {
      getAllAndOverride: mock.fn(() => ({
        mode: 'allOf',
        permissions: [PermissionKey.CUSTOMER_ROLES_READ],
      })),
    } as unknown as Reflector;
    const resolver = {
      resolveEffectivePermissionKeys: mock.fn(async () => [
        PermissionKey.CUSTOMER_ROLES_READ,
      ]),
    } as unknown as CustomerPermissionResolutionService;
    const audit = new AuthAuditService();
    const customerGuard = new PermissionsGuard(reflector, resolver, audit);

    await assert.rejects(
      () =>
        customerGuard.canActivate(
          makeContext({
            verifiedPlatformAuth: { adminId: ADMIN, source: 'test_harness' },
          }),
        ),
      (err: unknown) =>
        (err instanceof AuthHttpException && err.getStatus() === 401) ||
        (err instanceof PermissionsGuardException && err.getStatus() === 403),
    );
    assert.equal(
      (resolver.resolveEffectivePermissionKeys as unknown as ReturnType<typeof mock.fn>)
        .mock.callCount(),
      0,
    );
  });
});
