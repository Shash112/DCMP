/**
 * C2.2-S5-C GET /platform/me Nest HTTP integration — MOCKED allow-path.
 *
 * Distinguishes:
 * 1. Mocked allow-path (this file) — resolver stubbed; no live platform graph success.
 * 2. Live PostgreSQL privilege-deny — separate S5-A suite.
 * 3. Live PostgreSQL allow-path — NOT PERFORMED (D-C22-S5-C-03 / D-C22-S5-C-04).
 *
 * Test-file-local harness only (D-C22-S5-C-02). Not registered in production modules.
 *
 * Run:
 *   node --import tsx --test src/modules/platform-admin/__tests__/platform-me.nest.http.integration.spec.ts
 */
import assert from 'node:assert/strict';
import { describe, it, before, after, mock } from 'node:test';
import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  Injectable,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PermissionKey } from '@dcmp/shared-types';
import { HTTP_HEADERS } from '@dcmp/api-contracts';
import { ResponseTransformInterceptor } from '../../../common/interceptors/response.interceptor';
import { GlobalHttpExceptionFilter } from '../../../common/filters/http-exception.filter';
import { PermissionsGuard } from '../../../common/guards/permissions.guard';
import { DpopBoundAuthGuard } from '../../auth/guards/dpop-bound-auth.guard';
import { RolesController } from '../../roles/roles.controller';
import { RolesService } from '../../roles/roles.service';
import { AuthAuditService } from '../../auth/audit/auth-audit.service';
import { CustomerPermissionResolutionService } from '../../roles/customer-permission-resolution.service';
import { PlatformMeController } from '../platform-me.controller';
import { VerifiedPlatformAuthGuard } from '../guards/verified-platform-auth.guard';
import { PlatformPermissionResolutionService } from '../platform-permission-resolution.service';
import {
  PlatformPermissionResolutionErrors,
} from '../platform-permission-resolution.errors';
import { assertVerifiedPlatformAuth } from '../assert-verified-platform-auth';
import type {
  RequestWithPlatformAuth,
  VerifiedPlatformAuthContext,
} from '../platform-permission-metadata.types';
import type { VerifiedAuthContext } from '../../../common/middleware/tenant.middleware';

const ADMIN = 'c22f0001-aaaa-4aaa-8aaa-aaaaaaaa0001';
const ORG = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER = 'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001';

/**
 * S4-style test-file-local platform harness. Establishes verifiedPlatformAuth
 * from static test setup only. Requires NODE_ENV=test.
 */
@Injectable()
class PlatformTestHarnessAuthGuard implements CanActivate {
  static next: VerifiedPlatformAuthContext | null = null;

  canActivate(context: ExecutionContext): boolean {
    if (process.env.NODE_ENV !== 'test') {
      throw new Error('PlatformTestHarnessAuthGuard is test-only');
    }
    const req = context.switchToHttp().getRequest<
      RequestWithPlatformAuth & {
        verifiedAuth?: VerifiedAuthContext;
        headers?: Record<string, unknown>;
        query?: Record<string, unknown>;
        body?: unknown;
        requestId?: string;
      }
    >();
    // Never read headers/query/body for platform identity.
    // Never derive from customer verifiedAuth.
    if (PlatformTestHarnessAuthGuard.next) {
      req.verifiedPlatformAuth = PlatformTestHarnessAuthGuard.next;
    }
    req.requestId = req.requestId || 'c22-s5c-test-request';
    assertVerifiedPlatformAuth(req.verifiedPlatformAuth);
    return true;
  }
}

/** Customer route override: sets verifiedAuth from static test setup only. */
@Injectable()
class TestVerifiedAuthGuard implements CanActivate {
  static next: VerifiedAuthContext | null = null;

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{
      verifiedAuth?: VerifiedAuthContext;
      requestId?: string;
    }>();
    if (TestVerifiedAuthGuard.next) {
      req.verifiedAuth = TestVerifiedAuthGuard.next;
    }
    req.requestId = req.requestId || 'c22-s5c-customer-test';
    return true;
  }
}

describe('GET /platform/me Nest HTTP (mocked allow-path)', () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let baseUrl: string;
  let resolveEffectivePlatformPermissions: ReturnType<typeof mock.fn>;

  before(async () => {
    process.env.NODE_ENV = 'test';

    resolveEffectivePlatformPermissions = mock.fn(async () => ({
      // Sorted as S5-A resolver would return
      roles: ['PLATFORM_AUDITOR', 'PLATFORM_OPS_ADMIN'],
      permissions: [
        PermissionKey.PLATFORM_AUDIT_READ,
        PermissionKey.PLATFORM_DASHBOARD_READ,
      ],
    }));

    const moduleRef = await Test.createTestingModule({
      controllers: [PlatformMeController, RolesController],
      providers: [
        {
          provide: PlatformPermissionResolutionService,
          useValue: { resolveEffectivePlatformPermissions },
        },
        {
          provide: RolesService,
          useValue: {
            listRolesForTenant: mock.fn(async () => [{ id: 'r1', name: 'ORG_ADMIN', description: null }]),
          },
        },
        {
          provide: CustomerPermissionResolutionService,
          useValue: {
            resolveEffectivePermissionKeys: mock.fn(async () => [
              PermissionKey.CUSTOMER_ROLES_READ,
            ]),
          },
        },
        AuthAuditService,
        PermissionsGuard,
      ],
    })
      .overrideGuard(VerifiedPlatformAuthGuard)
      .useClass(PlatformTestHarnessAuthGuard)
      .overrideGuard(DpopBoundAuthGuard)
      .useClass(TestVerifiedAuthGuard)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalInterceptors(new ResponseTransformInterceptor());
    app.useGlobalFilters(new GlobalHttpExceptionFilter());
    await app.init();

    server = app.getHttpServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('no address');
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    PlatformTestHarnessAuthGuard.next = null;
    TestVerifiedAuthGuard.next = null;
    if (server) {
      await new Promise<void>((resolve, reject) =>
        server.close((e: Error | undefined) => (e ? reject(e) : resolve())),
      );
    }
    if (app) await app.close();
  });

  async function getPlatformMe(opts?: {
    platform?: VerifiedPlatformAuthContext | null;
    customer?: VerifiedAuthContext | null;
    headers?: Record<string, string>;
  }): Promise<{ status: number; body: Record<string, unknown> }> {
    PlatformTestHarnessAuthGuard.next =
      opts?.platform === undefined
        ? { adminId: ADMIN, source: 'test_harness' }
        : opts.platform;
    TestVerifiedAuthGuard.next = opts?.customer ?? null;

    const res = await fetch(`${baseUrl}/api/v1/platform/me`, {
      method: 'GET',
      headers: {
        [HTTP_HEADERS.REQUEST_ID]: 'c22-s5c-http',
        ...(opts?.headers || {}),
      },
    });
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  }

  it('mocked allow-path: valid platform principal → 200 with exact DTO', async () => {
    resolveEffectivePlatformPermissions.mock.resetCalls();
    const { status, body } = await getPlatformMe({
      platform: { adminId: ADMIN, source: 'test_harness' },
    });
    assert.equal(status, 200);
    assert.equal(body.success, true);
    const data = body.data as Record<string, unknown>;
    assert.deepEqual(Object.keys(data).sort(), ['permissions', 'roles', 'sub']);
    assert.equal(data.sub, ADMIN);
    assert.deepEqual(data.roles, ['PLATFORM_AUDITOR', 'PLATFORM_OPS_ADMIN']);
    assert.deepEqual(
      data.roles,
      [...(data.roles as string[])].sort((a, b) => a.localeCompare(b)),
    );
    assert.deepEqual(
      data.permissions,
      [...(data.permissions as string[])].sort((a, b) => a.localeCompare(b)),
    );
    assert.equal('orgId' in data, false);
    assert.equal('sid' in data, false);
    assert.equal('email' in data, false);
    assert.ok(
      (data.permissions as string[]).every((k) => k.startsWith('platform.')),
    );
    assert.equal(resolveEffectivePlatformPermissions.mock.callCount(), 1);
  });

  it('existing response envelope { success, data, meta }', async () => {
    const { status, body } = await getPlatformMe();
    assert.equal(status, 200);
    assert.equal(body.success, true);
    assert.ok(body.data && typeof body.data === 'object');
    assert.ok('meta' in body);
  });

  it('missing principal → 401', async () => {
    const { status, body } = await getPlatformMe({ platform: null });
    assert.equal(status, 401);
    assert.equal(body.success, false);
  });

  it('customer verifiedAuth only → 401', async () => {
    const { status } = await getPlatformMe({
      platform: null,
      customer: {
        organizationId: ORG,
        userId: USER,
        source: 'access_token',
      },
    });
    assert.equal(status, 401);
  });

  it('malformed principal → 403', async () => {
    const { status } = await getPlatformMe({
      platform: { adminId: 'not-a-uuid', source: 'test_harness' },
    });
    assert.equal(status, 403);
  });

  it('resolver ADMIN_NOT_FOUND → 403', async () => {
    resolveEffectivePlatformPermissions.mock.mockImplementation(async () => {
      throw PlatformPermissionResolutionErrors.adminNotFound();
    });
    const { status } = await getPlatformMe();
    assert.equal(status, 403);
    resolveEffectivePlatformPermissions.mock.mockImplementation(async () => ({
      roles: ['PLATFORM_OPS_ADMIN'],
      permissions: [PermissionKey.PLATFORM_DASHBOARD_READ],
    }));
  });

  it('resolver ADMIN_INACTIVE → 403', async () => {
    resolveEffectivePlatformPermissions.mock.mockImplementation(async () => {
      throw PlatformPermissionResolutionErrors.adminInactive();
    });
    const { status } = await getPlatformMe();
    assert.equal(status, 403);
    resolveEffectivePlatformPermissions.mock.mockImplementation(async () => ({
      roles: ['PLATFORM_OPS_ADMIN'],
      permissions: [PermissionKey.PLATFORM_DASHBOARD_READ],
    }));
  });

  it('resolver DATABASE_FAILURE → 503', async () => {
    resolveEffectivePlatformPermissions.mock.mockImplementation(async () => {
      throw PlatformPermissionResolutionErrors.databaseFailure();
    });
    const { status, body } = await getPlatformMe();
    assert.equal(status, 503);
    assert.equal(body.success, false);
    resolveEffectivePlatformPermissions.mock.mockImplementation(async () => ({
      roles: ['PLATFORM_OPS_ADMIN'],
      permissions: [PermissionKey.PLATFORM_DASHBOARD_READ],
    }));
  });

  it('headers cannot override harness principal', async () => {
    resolveEffectivePlatformPermissions.mock.resetCalls();
    resolveEffectivePlatformPermissions.mock.mockImplementation(async (input: { adminId: string }) => {
      assert.equal(input.adminId, ADMIN);
      return {
        roles: ['PLATFORM_OPS_ADMIN'],
        permissions: [PermissionKey.PLATFORM_DASHBOARD_READ],
      };
    });
    const { status, body } = await getPlatformMe({
      platform: { adminId: ADMIN, source: 'test_harness' },
      headers: {
        'x-platform-admin-id': 'c22fffff-ffff-4fff-8fff-ffffffffffff',
        [HTTP_HEADERS.ORGANIZATION_ID]: ORG,
      },
    });
    assert.equal(status, 200);
    assert.equal((body.data as { sub: string }).sub, ADMIN);
  });

  it('repeated requests do not share a cross-request permission cache', async () => {
    resolveEffectivePlatformPermissions.mock.resetCalls();
    resolveEffectivePlatformPermissions.mock.mockImplementation(async () => ({
      roles: ['PLATFORM_OPS_ADMIN'],
      permissions: [PermissionKey.PLATFORM_DASHBOARD_READ],
    }));
    await getPlatformMe();
    await getPlatformMe();
    assert.equal(resolveEffectivePlatformPermissions.mock.callCount(), 2);
  });

  it('platform principal cannot access customer-protected GET /roles', async () => {
    PlatformTestHarnessAuthGuard.next = {
      adminId: ADMIN,
      source: 'test_harness',
    };
    TestVerifiedAuthGuard.next = null;
    const res = await fetch(`${baseUrl}/api/v1/roles`, {
      method: 'GET',
      headers: { [HTTP_HEADERS.REQUEST_ID]: 'c22-s5c-roles' },
    });
    assert.equal(res.status, 401);
  });

  it('customer principal cannot access /platform/me without platform principal', async () => {
    const { status } = await getPlatformMe({
      platform: null,
      customer: {
        organizationId: ORG,
        userId: USER,
        sessionId: 'sess-1',
        source: 'access_token',
      },
    });
    assert.equal(status, 401);
  });
});
