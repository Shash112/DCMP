/**
 * P3-M2.2 departments Nest HTTP wiring — mocked PermissionsGuard + service.
 * No PostgreSQL.
 *
 * Run:
 *   node --import tsx --test src/modules/departments/__tests__/departments.controller.http.unit.spec.ts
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
import { Reflector } from '@nestjs/core';
import { PermissionKey } from '@dcmp/shared-types';
import { ERROR_CODES, HTTP_HEADERS } from '@dcmp/api-contracts';
import { ResponseTransformInterceptor } from '../../../common/interceptors/response.interceptor';
import { GlobalHttpExceptionFilter } from '../../../common/filters/http-exception.filter';
import { PermissionsGuard } from '../../../common/guards/permissions.guard';
import { AuthAuditService } from '../../auth/audit/auth-audit.service';
import { DpopBoundAuthGuard } from '../../auth/guards/dpop-bound-auth.guard';
import { CustomerPermissionResolutionService } from '../../roles/customer-permission-resolution.service';
import { DepartmentsController } from '../departments.controller';
import { DepartmentsService } from '../departments.service';
import { DepartmentsErrors } from '../departments.errors';
import type { VerifiedAuthContext } from '../../../common/middleware/tenant.middleware';
import type { TrustedTenantContext } from '../../../database';

const ORG_A = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ADMIN_A = 'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001';
const EMPLOYEE_A = 'c22a0002-aaaa-4aaa-8aaa-aaaaaaaa0002';
const DEPT_ID = 'c21de001-aaaa-4aaa-8aaa-aaaaaaaa0001';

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
    req.requestId = req.requestId || 'p3-m22-http-unit';
    return true;
  }
}

describe('Departments controller (HTTP unit / mocked)', () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let baseUrl: string;
  let audit: AuthAuditService;

  const view = {
    id: DEPT_ID,
    organizationId: ORG_A,
    code: 'ENG',
    name: 'Engineering',
    parentId: null as string | null,
    createdAt: '2026-01-15T12:00:00.000Z',
  };

  before(async () => {
    process.env.NODE_ENV = 'test';
    audit = new AuthAuditService();

    const resolver = {
      resolveEffectivePermissionKeys: async (input: {
        tenant: TrustedTenantContext;
        userId: string;
      }) => {
        assert.equal(input.tenant.organizationId, ORG_A);
        if (input.userId === EMPLOYEE_A) return [] as string[];
        return [PermissionKey.CUSTOMER_DEPARTMENTS_MANAGE];
      },
    };

    const departmentsService = {
      list: mock.fn(async (tenant: TrustedTenantContext, query: unknown) => {
        assert.equal(tenant.organizationId, ORG_A);
        const { ListOrgStructureQuerySchema } = await import('@dcmp/validation-schemas');
        const parsed = ListOrgStructureQuerySchema.safeParse(query ?? {});
        if (!parsed.success) {
          throw DepartmentsErrors.validation('Invalid departments list query');
        }
        return {
          items: [view],
          page: parsed.data.page,
          pageSize: parsed.data.pageSize,
          total: 1,
        };
      }),
      create: mock.fn(async (tenant: TrustedTenantContext, body: unknown) => {
        const { CreateDepartmentSchema } = await import('@dcmp/validation-schemas');
        const parsed = CreateDepartmentSchema.safeParse(body ?? {});
        if (!parsed.success) {
          throw DepartmentsErrors.validation('Invalid department create payload');
        }
        assert.equal(tenant.organizationId, ORG_A);
        return {
          ...view,
          code: parsed.data.code,
          name: parsed.data.name,
          parentId: parsed.data.parentId ?? null,
        };
      }),
      getById: mock.fn(async (tenant: TrustedTenantContext) => {
        assert.equal(tenant.organizationId, ORG_A);
        return { ...view };
      }),
      patch: mock.fn(async (tenant: TrustedTenantContext, _id: string, body: unknown) => {
        const { PatchDepartmentSchema } = await import('@dcmp/validation-schemas');
        const parsed = PatchDepartmentSchema.safeParse(body ?? {});
        if (!parsed.success) {
          throw DepartmentsErrors.validation('Invalid department update payload');
        }
        assert.equal(tenant.organizationId, ORG_A);
        return {
          ...view,
          code: parsed.data.code ?? view.code,
          name: parsed.data.name ?? view.name,
          parentId:
            parsed.data.parentId === undefined ? view.parentId : parsed.data.parentId,
        };
      }),
      softDelete: mock.fn(async (tenant: TrustedTenantContext) => {
        assert.equal(tenant.organizationId, ORG_A);
        return { id: DEPT_ID, deletedAt: '2026-11-27T00:00:00.000Z' };
      }),
    };

    const reflector = new Reflector();
    const permissionsGuard = new PermissionsGuard(
      reflector,
      resolver as unknown as CustomerPermissionResolutionService,
      audit,
    );

    const moduleRef = await Test.createTestingModule({
      controllers: [DepartmentsController],
      providers: [
        { provide: DepartmentsService, useValue: departmentsService },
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
  });

  async function request(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    path: string,
    opts?: {
      auth?: VerifiedAuthContext | null;
      spoofOrg?: string | null;
      body?: unknown;
    },
  ): Promise<{ status: number; body: Record<string, unknown> }> {
    TestVerifiedAuthGuard.next = opts?.auth === undefined ? null : opts.auth;
    TestVerifiedAuthGuard.spoofOrg = opts?.spoofOrg ?? null;
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        [HTTP_HEADERS.REQUEST_ID]: 'p3-m22-http-unit',
        ...(opts?.body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: opts?.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  }

  const adminA = (): VerifiedAuthContext => ({
    organizationId: ORG_A,
    userId: ADMIN_A,
    source: 'access_token',
  });

  it('list returns envelope with items/page/pageSize/total', async () => {
    const { status, body } = await request('GET', '/api/v1/departments', { auth: adminA() });
    assert.equal(status, 200, JSON.stringify(body));
    const data = body.data as Record<string, unknown>;
    assert.ok(Array.isArray(data.items));
    assert.equal(data.page, 1);
    assert.equal(data.pageSize, 50);
  });

  it('create allowlist succeeds', async () => {
    const { status, body } = await request('POST', '/api/v1/departments', {
      auth: adminA(),
      body: { code: 'OPS', name: 'Operations' },
    });
    assert.equal(status, 200, JSON.stringify(body));
    assert.equal((body.data as Record<string, unknown>).code, 'OPS');
  });

  it('create rejects unknown fields', async () => {
    const { status } = await request('POST', '/api/v1/departments', {
      auth: adminA(),
      body: { code: 'X', name: 'Y', locationId: DEPT_ID },
    });
    assert.equal(status, 400);
  });

  it('get/patch/delete succeed for authorized admin', async () => {
    const get = await request('GET', `/api/v1/departments/${DEPT_ID}`, { auth: adminA() });
    assert.equal(get.status, 200);
    const patch = await request('PATCH', `/api/v1/departments/${DEPT_ID}`, {
      auth: adminA(),
      body: { name: 'Eng Renamed' },
    });
    assert.equal(patch.status, 200);
    const del = await request('DELETE', `/api/v1/departments/${DEPT_ID}`, { auth: adminA() });
    assert.equal(del.status, 200);
  });

  it('missing auth → 401', async () => {
    const { status, body } = await request('GET', '/api/v1/departments', { auth: null });
    assert.equal(status, 401);
    assert.equal((body.error as Record<string, unknown>).code, ERROR_CODES.UNAUTHENTICATED);
  });

  it('missing permission → 403', async () => {
    const { status, body } = await request('GET', '/api/v1/departments', {
      auth: { organizationId: ORG_A, userId: EMPLOYEE_A, source: 'access_token' },
    });
    assert.equal(status, 403);
    assert.equal((body.error as Record<string, unknown>).code, ERROR_CODES.PERMISSION_DENIED);
  });

  it('spoofed tenant claim → 403', async () => {
    const { status } = await request('GET', '/api/v1/departments', {
      auth: adminA(),
      spoofOrg: ORG_B,
    });
    assert.equal(status, 403);
  });
});
