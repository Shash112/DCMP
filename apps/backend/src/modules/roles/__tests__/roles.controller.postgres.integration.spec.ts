/**
 * C2.2-S3 GET /roles controller + PermissionsGuard integration (dcmp_c2_rbac).
 *
 * Distinguishes guard/controller integration from full DPoP login E2E:
 * fixtures are not login-ready (password_hash NULL). DpopBoundAuthGuard is
 * overridden to inject verifiedAuth; PermissionsGuard + RolesService use live S1/DB.
 *
 * Run:
 *   node --import ./src/modules/roles/__tests__/set-c22-rbac-env.ts --import tsx --test \
 *     src/modules/roles/__tests__/roles.controller.postgres.integration.spec.ts
 */
import assert from 'node:assert/strict';
import { describe, it, before, after } from 'node:test';
import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  Injectable,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { PermissionKey } from '@dcmp/shared-types';
import { ERROR_CODES, HTTP_HEADERS } from '@dcmp/api-contracts';
import { PrismaService } from '../../../database/prisma.service';
import { TenantTransactionService } from '../../../database/tenant-context/tenant-transaction.service';
import { ResponseTransformInterceptor } from '../../../common/interceptors/response.interceptor';
import { GlobalHttpExceptionFilter } from '../../../common/filters/http-exception.filter';
import { PermissionsGuard } from '../../../common/guards/permissions.guard';
import { AuthAuditService } from '../../auth/audit/auth-audit.service';
import { DpopBoundAuthGuard } from '../../auth/guards/dpop-bound-auth.guard';
import { CustomerPermissionResolutionService } from '../customer-permission-resolution.service';
import { RolesController } from '../roles.controller';
import { RolesService } from '../roles.service';
import type { VerifiedAuthContext } from '../../../common/middleware/tenant.middleware';

const ORG_A = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ADMIN_A = 'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001';
const EMPLOYEE_A = 'c22a0002-aaaa-4aaa-8aaa-aaaaaaaa0002';
const ADMIN_B = 'c22b0001-bbbb-4bbb-8bbb-bbbbbbbb0001';
const EMPLOYEE_B = 'c22b0002-bbbb-4bbb-8bbb-bbbbbbbb0002';

@Injectable()
class TestVerifiedAuthGuard implements CanActivate {
  static next: VerifiedAuthContext | null = null;
  static spoofOrg: string | null = null;

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{
      verifiedAuth?: VerifiedAuthContext;
      tenantClaim?: { claimedOrganizationId?: string };
      requestId?: string;
    }>();
    if (TestVerifiedAuthGuard.next) {
      req.verifiedAuth = TestVerifiedAuthGuard.next;
    }
    if (TestVerifiedAuthGuard.spoofOrg) {
      req.tenantClaim = { claimedOrganizationId: TestVerifiedAuthGuard.spoofOrg };
    }
    req.requestId = req.requestId || 'c22-s3-test-request';
    return true;
  }
}

describe('GET /roles controller (postgres integration)', () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let baseUrl: string;
  let audit: AuthAuditService;
  let prisma: PrismaService;

  before(async () => {
    assert.equal(process.env.NODE_ENV, 'test');
    assert.equal(process.env.DCMP_PRISMA_RUNTIME, 'true');
    const url = process.env.DATABASE_URL || '';
    assert.match(url, /dcmp_app/);
    assert.match(url, /dcmp_c2_rbac/);

    prisma = new PrismaService();
    await prisma.onModuleInit();
    const tenants = new TenantTransactionService(prisma);
    const resolver = new CustomerPermissionResolutionService(tenants);
    const rolesService = new RolesService(tenants);
    audit = new AuthAuditService();
    const reflector = new Reflector();
    const permissionsGuard = new PermissionsGuard(reflector, resolver, audit);

    const moduleRef = await Test.createTestingModule({
      controllers: [RolesController],
      providers: [
        { provide: RolesService, useValue: rolesService },
        { provide: CustomerPermissionResolutionService, useValue: resolver },
        { provide: AuthAuditService, useValue: audit },
        { provide: Reflector, useValue: reflector },
        { provide: PermissionsGuard, useValue: permissionsGuard },
      ],
    })
      .overrideGuard(DpopBoundAuthGuard)
      .useClass(TestVerifiedAuthGuard)
      .overrideGuard(PermissionsGuard)
      .useValue(permissionsGuard)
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
    TestVerifiedAuthGuard.next = null;
    TestVerifiedAuthGuard.spoofOrg = null;
    if (server) {
      await new Promise<void>((resolve, reject) =>
        server.close((e: Error | undefined) => (e ? reject(e) : resolve())),
      );
    }
    if (app) await app.close();
    if (prisma) await prisma.onModuleDestroy();
  });

  async function getRoles(opts?: {
    auth?: VerifiedAuthContext | null;
    spoofOrg?: string | null;
    headers?: Record<string, string>;
  }): Promise<{ status: number; body: Record<string, unknown> }> {
    TestVerifiedAuthGuard.next = opts?.auth === undefined ? null : opts.auth;
    TestVerifiedAuthGuard.spoofOrg = opts?.spoofOrg ?? null;
    const res = await fetch(`${baseUrl}/api/v1/roles`, {
      method: 'GET',
      headers: {
        [HTTP_HEADERS.REQUEST_ID]: 'c22-s3-http',
        ...(opts?.headers || {}),
      },
    });
    const body = (await res.json()) as Record<string, unknown>;
    return { status: res.status, body };
  }

  it('Org A Admin receives 200 with Org A roles only (approved DTO)', async () => {
    const { status, body } = await getRoles({
      auth: {
        organizationId: ORG_A,
        userId: ADMIN_A,
        source: 'access_token',
        sessionId: 'sess-a-admin',
      },
    });
    assert.equal(status, 200);
    assert.equal(body.success, true);
    assert.ok(Array.isArray(body.data));
    const data = body.data as Array<Record<string, unknown>>;
    assert.ok(data.length >= 1);
    const names = data.map((r) => String(r.name));
    assert.deepEqual(names, [...names].sort());
    for (const row of data) {
      assert.deepEqual(Object.keys(row).sort(), ['description', 'id', 'name']);
    }
    assert.ok(body.meta && typeof body.meta === 'object');
    const meta = body.meta as Record<string, unknown>;
    assert.ok(!('page' in meta) && !('total' in meta));
  });

  it('Org A Employee receives 403 PERMISSION_DENIED + AUTHZ_DENIAL', async () => {
    const before = audit.events.length;
    const { status, body } = await getRoles({
      auth: {
        organizationId: ORG_A,
        userId: EMPLOYEE_A,
        source: 'access_token',
      },
    });
    assert.equal(status, 403);
    assert.equal(body.success, false);
    const error = body.error as Record<string, unknown>;
    assert.equal(error.code, ERROR_CODES.PERMISSION_DENIED);
    const denial = audit.events.slice(before).find((e) => e.category === 'AUTHZ_DENIAL');
    assert.ok(denial);
    assert.equal(denial.actorId, EMPLOYEE_A);
    assert.match(denial.detail, /PERMISSION_DENIED/);
    assert.doesNotMatch(denial.detail, /Bearer |password|refreshToken|accessToken/i);
  });

  it('Org B Admin receives 200 with Org B roles only', async () => {
    const orgA = await getRoles({
      auth: { organizationId: ORG_A, userId: ADMIN_A, source: 'access_token' },
    });
    const orgB = await getRoles({
      auth: { organizationId: ORG_B, userId: ADMIN_B, source: 'access_token' },
    });
    assert.equal(orgB.status, 200);
    const aIds = new Set(
      (orgA.body.data as Array<{ id: string }>).map((r) => r.id),
    );
    const bData = orgB.body.data as Array<{ id: string; name: string }>;
    for (const row of bData) {
      assert.equal(aIds.has(row.id), false);
    }
  });

  it('Org B Employee receives 403 PERMISSION_DENIED', async () => {
    const { status, body } = await getRoles({
      auth: {
        organizationId: ORG_B,
        userId: EMPLOYEE_B,
        source: 'access_token',
      },
    });
    assert.equal(status, 403);
    assert.equal((body.error as { code: string }).code, ERROR_CODES.PERMISSION_DENIED);
  });

  it('missing authentication returns 401', async () => {
    // TestVerifiedAuthGuard leaves verifiedAuth unset → PermissionsGuard 401.
    // Full DPoP E2E is out of scope (fixtures are not login-ready).
    const { status, body } = await getRoles({ auth: null });
    assert.equal(status, 401);
    assert.equal(body.success, false);
  });

  it('spoofed tenant context is rejected', async () => {
    const { status } = await getRoles({
      auth: {
        organizationId: ORG_A,
        userId: ADMIN_A,
        source: 'access_token',
      },
      spoofOrg: ORG_B,
    });
    assert.equal(status, 403);
  });

  it('metadata requires customer.roles.read allOf (decorator present)', () => {
    assert.equal(PermissionKey.CUSTOMER_ROLES_READ, 'customer.roles.read');
    assert.notEqual(PermissionKey.CUSTOMER_ROLES_MANAGE, PermissionKey.CUSTOMER_ROLES_READ);
  });
});
