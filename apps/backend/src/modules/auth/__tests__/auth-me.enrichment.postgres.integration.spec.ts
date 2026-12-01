/**
 * C2.2-S4 GET /auth/me enrichment against dcmp_c2_rbac (verifiedAuth harness).
 *
 * Distinguishes enrichment integration from full DPoP login E2E:
 * C2 fixtures are not login-ready. DpopBoundAuthGuard is overridden.
 *
 * Run:
 *   node --import ./src/modules/roles/__tests__/set-c22-rbac-env.ts --import tsx --test \
 *     src/modules/auth/__tests__/auth-me.enrichment.postgres.integration.spec.ts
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
import { PermissionKey } from '@dcmp/shared-types';
import { ERROR_CODES, HTTP_HEADERS } from '@dcmp/api-contracts';
import { PrismaService } from '../../../database/prisma.service';
import { TenantTransactionService } from '../../../database/tenant-context/tenant-transaction.service';
import { ResponseTransformInterceptor } from '../../../common/interceptors/response.interceptor';
import { GlobalHttpExceptionFilter } from '../../../common/filters/http-exception.filter';
import { DpopBoundAuthGuard } from '../guards/dpop-bound-auth.guard';
import { AuthController } from '../auth.controller';
import { AuthService } from '../auth.service';
import { PasswordRecoveryService } from '../password-recovery.service';
import { CustomerPermissionResolutionService } from '../../roles/customer-permission-resolution.service';
import type { VerifiedAuthContext } from '../../../common/middleware/tenant.middleware';

const ORG_A = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ADMIN_A = 'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001';
const EMPLOYEE_A = 'c22a0002-aaaa-4aaa-8aaa-aaaaaaaa0002';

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
    req.requestId = req.requestId || 'c22-s4-test-request';
    return true;
  }
}

describe('GET /auth/me enrichment (postgres integration)', () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let baseUrl: string;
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

    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: {} },
        { provide: PasswordRecoveryService, useValue: {} },
        { provide: CustomerPermissionResolutionService, useValue: resolver },
      ],
    })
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

  async function getMe(opts?: {
    auth?: VerifiedAuthContext | null;
    spoofOrg?: string | null;
  }): Promise<{ status: number; body: Record<string, unknown> }> {
    TestVerifiedAuthGuard.next = opts?.auth === undefined ? null : opts.auth;
    TestVerifiedAuthGuard.spoofOrg = opts?.spoofOrg ?? null;
    const res = await fetch(`${baseUrl}/api/v1/auth/me`, {
      method: 'GET',
      headers: { [HTTP_HEADERS.REQUEST_ID]: 'c22-s4-http' },
    });
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  }

  it('Org A Admin receives five approved fields', async () => {
    const { status, body } = await getMe({
      auth: {
        organizationId: ORG_A,
        userId: ADMIN_A,
        sessionId: 'sess-a',
        source: 'access_token',
      },
    });
    assert.equal(status, 200);
    assert.equal(body.success, true);
    const data = body.data as Record<string, unknown>;
    assert.deepEqual(Object.keys(data).sort(), [
      'orgId',
      'permissions',
      'roles',
      'sid',
      'sub',
    ]);
    assert.equal(data.sub, ADMIN_A);
    assert.equal(data.orgId, ORG_A);
    assert.equal(data.sid, 'sess-a');
    assert.ok(Array.isArray(data.roles));
    assert.ok((data.roles as string[]).includes('ORG_ADMIN'));
    assert.ok((data.permissions as string[]).includes(PermissionKey.CUSTOMER_ROLES_READ));
    assert.deepEqual(
      data.permissions,
      [...(data.permissions as string[])].sort((a, b) => a.localeCompare(b)),
    );
  });

  it('Org A Employee lacks customer.roles.read', async () => {
    const { status, body } = await getMe({
      auth: {
        organizationId: ORG_A,
        userId: EMPLOYEE_A,
        source: 'access_token',
        sessionId: 'sess-e',
      },
    });
    assert.equal(status, 200);
    const data = body.data as { permissions: string[]; roles: string[] };
    assert.ok(data.roles.includes('EMPLOYEE'));
    assert.equal(data.permissions.includes(PermissionKey.CUSTOMER_ROLES_READ), false);
  });

  it('missing authentication returns 401', async () => {
    const { status, body } = await getMe({ auth: null });
    assert.equal(status, 401);
    assert.equal(body.success, false);
  });

  it('spoofed tenant context is rejected', async () => {
    const { status } = await getMe({
      auth: {
        organizationId: ORG_A,
        userId: ADMIN_A,
        source: 'access_token',
      },
      spoofOrg: ORG_B,
    });
    assert.equal(status, 403);
  });

  it('cross-tenant membership fails closed', async () => {
    const { status, body } = await getMe({
      auth: {
        organizationId: ORG_A,
        userId: 'c22b0001-bbbb-4bbb-8bbb-bbbbbbbb0001',
        source: 'access_token',
      },
    });
    assert.equal(status, 403);
    assert.equal((body.error as { code: string }).code, ERROR_CODES.FORBIDDEN);
  });
});
