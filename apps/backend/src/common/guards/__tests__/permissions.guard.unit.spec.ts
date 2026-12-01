/**
 * C2.2-S2/S3 PermissionsGuard unit tests — no PostgreSQL.
 * Run: node --import tsx --test src/common/guards/__tests__/permissions.guard.unit.spec.ts
 */
import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import { Reflector } from '@nestjs/core';
import type { ExecutionContext } from '@nestjs/common';
import { PermissionKey } from '@dcmp/shared-types';
import { PermissionsGuard } from '../permissions.guard';
import { PermissionsGuardException } from '../../authorization/permissions.errors';
import { AuthHttpException } from '../../../modules/auth/errors/auth.errors';
import { AuthAuditService } from '../../../modules/auth/audit/auth-audit.service';
import {
  CustomerPermissionResolutionErrors,
  CustomerPermissionResolutionException,
} from '../../../modules/roles/customer-permission-resolution.errors';
import type { CustomerPermissionResolutionService } from '../../../modules/roles/customer-permission-resolution.service';
import type { TenantRequest } from '../../middleware/tenant.middleware';
import { EFFECTIVE_CUSTOMER_PERMISSIONS_REQ_KEY } from '../../authorization/permission-metadata.types';

const ORG = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER = 'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001';
const OTHER_ORG = 'c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const SESSION = 'c22sess1-aaaa-4aaa-8aaa-aaaaaaaa0001';

function makeContext(req: Partial<TenantRequest>, _meta: unknown): ExecutionContext {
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

function makeResolver(keys: string[] | (() => Promise<string[]>)) {
  const resolveEffectivePermissionKeys = mock.fn(async () =>
    typeof keys === 'function' ? keys() : keys,
  );
  return {
    resolveEffectivePermissionKeys,
  } as unknown as CustomerPermissionResolutionService & {
    resolveEffectivePermissionKeys: ReturnType<typeof mock.fn>;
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
  keys?: string[] | (() => Promise<string[]>);
  audit?: AuthAuditService;
  resolver?: CustomerPermissionResolutionService & {
    resolveEffectivePermissionKeys: ReturnType<typeof mock.fn>;
  };
}): {
  guard: PermissionsGuard;
  resolver: CustomerPermissionResolutionService & {
    resolveEffectivePermissionKeys: ReturnType<typeof mock.fn>;
  };
  audit: AuthAuditService;
} {
  const audit = options.audit ?? makeAudit();
  const resolver = options.resolver ?? makeResolver(options.keys ?? []);
  return {
    guard: new PermissionsGuard(makeReflector(options.meta), resolver, audit),
    resolver,
    audit,
  };
}

/** Fresh request stub each call — never reuse; guard mutates request-local cache. */
function authedReq(
  extra: Partial<TenantRequest> = {},
): Partial<TenantRequest> {
  return {
    verifiedAuth: {
      organizationId: ORG,
      userId: USER,
      sessionId: SESSION,
      source: 'access_token',
    },
    ...extra,
  };
}

describe('PermissionsGuard (unit)', () => {
  it('denies unauthenticated requests (401) without AUTHZ_DENIAL actor event', async () => {
    const { guard, audit } = makeGuard({
      meta: { mode: 'allOf', permissions: [PermissionKey.CUSTOMER_ROLES_READ] },
    });
    await assert.rejects(
      () => guard.canActivate(makeContext({}, null)),
      (err: unknown) => err instanceof AuthHttpException && err.getStatus() === 401,
    );
    assert.equal(
      audit.events.filter((e) => e.category === 'AUTHZ_DENIAL').length,
      0,
    );
  });

  it('denies missing verified auth identity', async () => {
    const { guard } = makeGuard({
      meta: { mode: 'allOf', permissions: [PermissionKey.CUSTOMER_ROLES_READ] },
    });
    await assert.rejects(
      () =>
        guard.canActivate(
          makeContext(
            {
              verifiedAuth: {
                organizationId: ORG,
                userId: '',
                source: 'access_token',
              },
            },
            null,
          ),
        ),
      (err: unknown) => err instanceof AuthHttpException && err.getStatus() === 401,
    );
  });

  it('denies spoofed organization claim and emits AUTHZ_DENIAL', async () => {
    const { guard, audit } = makeGuard({
      meta: { mode: 'allOf', permissions: [PermissionKey.CUSTOMER_ROLES_READ] },
      keys: [PermissionKey.CUSTOMER_ROLES_READ],
    });
    await assert.rejects(
      () =>
        guard.canActivate(
          makeContext(
            authedReq({ tenantClaim: { claimedOrganizationId: OTHER_ORG } }),
            null,
          ),
        ),
      (err: unknown) => err instanceof AuthHttpException && err.getStatus() === 403,
    );
    const denial = audit.events.find((e) => e.category === 'AUTHZ_DENIAL');
    assert.ok(denial);
    assert.equal(denial.organizationId, ORG);
    assert.equal(denial.actorId, USER);
    assert.match(denial.detail, /TENANT_MISMATCH/);
  });

  it('denies missing permission metadata', async () => {
    const { guard } = makeGuard({ meta: undefined });
    await assert.rejects(
      () => guard.canActivate(makeContext(authedReq(), null)),
      (err: unknown) =>
        err instanceof PermissionsGuardException && err.guardCode === 'MISSING_METADATA',
    );
  });

  it('denies ambiguous / invalid mode metadata', async () => {
    const { guard } = makeGuard({
      meta: { mode: 'maybe', permissions: [PermissionKey.CUSTOMER_ROLES_READ] },
    });
    await assert.rejects(
      () => guard.canActivate(makeContext(authedReq(), null)),
      (err: unknown) =>
        err instanceof PermissionsGuardException && err.guardCode === 'INVALID_METADATA',
    );
  });

  it('allOf grants when all keys exist', async () => {
    const { guard } = makeGuard({
      meta: {
        mode: 'allOf',
        permissions: [PermissionKey.CUSTOMER_ROLES_READ, PermissionKey.CUSTOMER_USERS_READ],
      },
      keys: [PermissionKey.CUSTOMER_ROLES_READ, PermissionKey.CUSTOMER_USERS_READ],
    });
    const ok = await guard.canActivate(makeContext(authedReq(), null));
    assert.equal(ok, true);
  });

  it('allOf denies when one key is missing and emits AUTHZ_DENIAL', async () => {
    const { guard, audit } = makeGuard({
      meta: {
        mode: 'allOf',
        permissions: [PermissionKey.CUSTOMER_ROLES_READ, PermissionKey.CUSTOMER_AUDIT_READ],
      },
      keys: [PermissionKey.CUSTOMER_ROLES_READ],
    });
    await assert.rejects(
      () =>
        guard.canActivate(
          makeContext(
            authedReq({
              method: 'GET',
              originalUrl: '/api/v1/roles',
              requestId: 'req-test-1',
            } as Partial<TenantRequest>),
            null,
          ),
        ),
      (err: unknown) =>
        err instanceof PermissionsGuardException && err.guardCode === 'PERMISSION_DENIED',
    );
    const denial = audit.events.find((e) => e.category === 'AUTHZ_DENIAL');
    assert.ok(denial);
    assert.equal(denial.organizationId, ORG);
    assert.equal(denial.actorId, USER);
    assert.equal(denial.sessionId, SESSION);
    assert.equal(denial.severity, 'MEDIUM');
    const detail = JSON.parse(denial.detail) as Record<string, unknown>;
    assert.equal(detail.outcome, 'denied');
    assert.equal(detail.reason, 'PERMISSION_DENIED');
    assert.equal(detail.mode, 'allOf');
    assert.deepEqual(detail.permissions, [
      PermissionKey.CUSTOMER_ROLES_READ,
      PermissionKey.CUSTOMER_AUDIT_READ,
    ]);
    assert.equal(detail.requestId, 'req-test-1');
    assert.equal(detail.route, 'GET /api/v1/roles');
    assert.ok(typeof detail.timestamp === 'string');
    assert.ok(!('accessToken' in detail));
    assert.ok(!('refreshToken' in detail));
    assert.ok(!('effectivePermissions' in detail));
  });

  it('anyOf grants when one key exists', async () => {
    const { guard } = makeGuard({
      meta: {
        mode: 'anyOf',
        permissions: [PermissionKey.CUSTOMER_AUDIT_READ, PermissionKey.CUSTOMER_ROLES_READ],
      },
      keys: [PermissionKey.CUSTOMER_ROLES_READ],
    });
    const ok = await guard.canActivate(makeContext(authedReq(), null));
    assert.equal(ok, true);
  });

  it('anyOf denies when no keys exist', async () => {
    const { guard } = makeGuard({
      meta: { mode: 'anyOf', permissions: [PermissionKey.CUSTOMER_AUDIT_READ] },
      keys: [PermissionKey.CUSTOMER_ROLES_READ],
    });
    await assert.rejects(
      () => guard.canActivate(makeContext(authedReq(), null)),
      (err: unknown) =>
        err instanceof PermissionsGuardException && err.guardCode === 'PERMISSION_DENIED',
    );
  });

  it('propagates resolver DATABASE_FAILURE (does not allow)', async () => {
    const { guard, audit } = makeGuard({
      meta: { mode: 'allOf', permissions: [PermissionKey.CUSTOMER_ROLES_READ] },
      keys: async () => {
        throw CustomerPermissionResolutionErrors.databaseFailure();
      },
    });
    await assert.rejects(
      () => guard.canActivate(makeContext(authedReq(), null)),
      (err: unknown) =>
        err instanceof CustomerPermissionResolutionException &&
        err.resolutionCode === 'DATABASE_FAILURE' &&
        err.getStatus() === 503,
    );
    assert.equal(
      audit.events.filter((e) => e.category === 'AUTHZ_DENIAL').length,
      0,
    );
  });

  it('ignores JWT role/permission claims on the request', async () => {
    const { guard, resolver } = makeGuard({
      meta: { mode: 'allOf', permissions: [PermissionKey.CUSTOMER_ROLES_READ] },
      keys: [],
    });
    await assert.rejects(
      () =>
        guard.canActivate(
          makeContext(
            authedReq({
              user: {
                roles: ['ORG_ADMIN'],
                permissions: [PermissionKey.CUSTOMER_ROLES_READ],
              },
            } as Partial<TenantRequest>),
            null,
          ),
        ),
      (err: unknown) =>
        err instanceof PermissionsGuardException && err.guardCode === 'PERMISSION_DENIED',
    );
    assert.equal(resolver.resolveEffectivePermissionKeys.mock.callCount(), 1);
  });

  it('does not introduce cross-request permission caching', async () => {
    const { guard, resolver } = makeGuard({
      meta: { mode: 'allOf', permissions: [PermissionKey.CUSTOMER_ROLES_READ] },
      keys: [PermissionKey.CUSTOMER_ROLES_READ],
    });
    await guard.canActivate(makeContext(authedReq(), null));
    await guard.canActivate(makeContext(authedReq(), null));
    assert.equal(resolver.resolveEffectivePermissionKeys.mock.callCount(), 2);
  });

  it('reuses request-local effective permissions within the same request', async () => {
    const { guard, resolver } = makeGuard({
      meta: { mode: 'allOf', permissions: [PermissionKey.CUSTOMER_ROLES_READ] },
      keys: [PermissionKey.CUSTOMER_ROLES_READ],
    });
    const req = authedReq() as Partial<TenantRequest> & Record<string, unknown>;
    await guard.canActivate(makeContext(req, null));
    await guard.canActivate(makeContext(req, null));
    assert.equal(resolver.resolveEffectivePermissionKeys.mock.callCount(), 1);
    assert.ok(Array.isArray(req[EFFECTIVE_CUSTOMER_PERMISSIONS_REQ_KEY]));
  });

  it('audit sink failure still returns PERMISSION_DENIED (never allows)', async () => {
    const audit = makeAudit(() => {
      throw new Error('audit sink unavailable');
    });
    const { guard } = makeGuard({
      meta: { mode: 'allOf', permissions: [PermissionKey.CUSTOMER_ROLES_READ] },
      keys: [],
      audit,
    });
    await assert.rejects(
      () => guard.canActivate(makeContext(authedReq(), null)),
      (err: unknown) =>
        err instanceof PermissionsGuardException && err.guardCode === 'PERMISSION_DENIED',
    );
  });

  it('does not require customer.roles.manage for roles.read-only metadata', async () => {
    const { guard } = makeGuard({
      meta: { mode: 'allOf', permissions: [PermissionKey.CUSTOMER_ROLES_READ] },
      keys: [PermissionKey.CUSTOMER_ROLES_READ],
    });
    const ok = await guard.canActivate(makeContext(authedReq(), null));
    assert.equal(ok, true);
  });
});
