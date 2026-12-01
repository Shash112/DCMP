/**
 * P3-M2.2 departments HTTP + PermissionsGuard + RLS (dcmp_c2_rbac).
 *
 * DpopBoundAuthGuard overridden (fixtures may not be login-ready).
 * PermissionsGuard + DepartmentsService use live S1/DB + RLS.
 *
 * Run:
 *   node --import ./src/modules/roles/__tests__/set-c22-rbac-env.ts --import tsx --test \
 *     src/modules/departments/__tests__/departments.controller.postgres.integration.spec.ts
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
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
import { ERROR_CODES, HTTP_HEADERS } from '@dcmp/api-contracts';
import { PrismaService } from '../../../database/prisma.service';
import { TenantTransactionService } from '../../../database/tenant-context/tenant-transaction.service';
import { ResponseTransformInterceptor } from '../../../common/interceptors/response.interceptor';
import { GlobalHttpExceptionFilter } from '../../../common/filters/http-exception.filter';
import { PermissionsGuard } from '../../../common/guards/permissions.guard';
import { AuthAuditService } from '../../auth/audit/auth-audit.service';
import { DpopBoundAuthGuard } from '../../auth/guards/dpop-bound-auth.guard';
import { CustomerPermissionResolutionService } from '../../roles/customer-permission-resolution.service';
import { DepartmentsController } from '../departments.controller';
import { DepartmentsService } from '../departments.service';
import type { VerifiedAuthContext } from '../../../common/middleware/tenant.middleware';

const ORG_A = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ADMIN_A = 'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001';
const EMPLOYEE_A = 'c22a0002-aaaa-4aaa-8aaa-aaaaaaaa0002';
const ADMIN_B = 'c22b0001-bbbb-4bbb-8bbb-bbbbbbbb0001';

const SUITE_PREFIX = `M22-${Date.now().toString(36)}`;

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
    req.requestId = req.requestId || 'p3-m22-pg-test';
    return true;
  }
}

describe('Departments controller (postgres integration)', () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let baseUrl: string;
  let audit: AuthAuditService;
  let prisma: PrismaService;
  let tenants: TenantTransactionService;
  const createdDeptIdsA: string[] = [];
  const createdDeptIdsB: string[] = [];
  const createdTeamIdsA: string[] = [];
  let orgABaselineCodes: string[] = [];
  let orgBBaselineCodes: string[] = [];

  before(async () => {
    assert.equal(process.env.NODE_ENV, 'test');
    assert.equal(process.env.DCMP_PRISMA_RUNTIME, 'true');
    const url = process.env.DATABASE_URL || '';
    assert.match(url, /dcmp_app/);
    assert.match(url, /dcmp_c2_rbac/);

    prisma = new PrismaService();
    await prisma.onModuleInit();
    tenants = new TenantTransactionService(prisma);
    const resolver = new CustomerPermissionResolutionService(tenants);
    audit = new AuthAuditService();
    const departmentsService = new DepartmentsService(tenants, audit);
    const reflector = new Reflector();
    const permissionsGuard = new PermissionsGuard(reflector, resolver, audit);

    await tenants.run(
      { organizationId: ORG_A, source: 'test_harness', userId: ADMIN_A },
      async (tx) => {
        const rows = await tx.departments.findMany({
          where: { organization_id: ORG_A, deleted_at: null },
          select: { code: true },
        });
        orgABaselineCodes = rows.map((r) => r.code).sort();
      },
    );
    await tenants.run(
      { organizationId: ORG_B, source: 'test_harness', userId: ADMIN_B },
      async (tx) => {
        const rows = await tx.departments.findMany({
          where: { organization_id: ORG_B, deleted_at: null },
          select: { code: true },
        });
        orgBBaselineCodes = rows.map((r) => r.code).sort();
      },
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

    const cleanupErrors: Error[] = [];
    const runCleanup = async (label: string, fn: () => Promise<void>): Promise<void> => {
      try {
        await fn();
      } catch (e) {
        const err = e instanceof Error ? e : new Error(String(e));
        const wrapped = new Error(`cleanup[${label}]: ${err.message}`);
        wrapped.cause = err;
        cleanupErrors.push(wrapped);
        console.error(wrapped);
      }
    };

    if (prisma && tenants) {
      // Teams first (FK to departments)
      await runCleanup('orgA.teams', async () => {
        await tenants.run(
          { organizationId: ORG_A, source: 'test_harness', userId: ADMIN_A },
          async (tx) => {
            if (createdTeamIdsA.length > 0) {
              await tx.teams.deleteMany({
                where: { organization_id: ORG_A, id: { in: createdTeamIdsA } },
              });
            }
            await tx.teams.deleteMany({
              where: {
                organization_id: ORG_A,
                code: { startsWith: SUITE_PREFIX },
              },
            });
          },
        );
      });

      await runCleanup('orgA.departments', async () => {
        await tenants.run(
          { organizationId: ORG_A, source: 'test_harness', userId: ADMIN_A },
          async (tx) => {
            if (createdDeptIdsA.length > 0) {
              await tx.departments.deleteMany({
                where: { organization_id: ORG_A, id: { in: createdDeptIdsA } },
              });
            }
            await tx.departments.deleteMany({
              where: {
                organization_id: ORG_A,
                code: { startsWith: SUITE_PREFIX },
              },
            });
          },
        );
      });

      await runCleanup('orgB.departments', async () => {
        await tenants.run(
          { organizationId: ORG_B, source: 'test_harness', userId: ADMIN_B },
          async (tx) => {
            if (createdDeptIdsB.length > 0) {
              await tx.departments.deleteMany({
                where: { organization_id: ORG_B, id: { in: createdDeptIdsB } },
              });
            }
            await tx.departments.deleteMany({
              where: {
                organization_id: ORG_B,
                code: { startsWith: SUITE_PREFIX },
              },
            });
          },
        );
      });

      await runCleanup('baseline.preserved', async () => {
        await tenants.run(
          { organizationId: ORG_A, source: 'test_harness', userId: ADMIN_A },
          async (tx) => {
            const rows = await tx.departments.findMany({
              where: { organization_id: ORG_A, deleted_at: null },
              select: { code: true },
            });
            assert.deepEqual(
              rows.map((r) => r.code).sort(),
              orgABaselineCodes,
              'Org A department baseline changed after suite',
            );
          },
        );
        await tenants.run(
          { organizationId: ORG_B, source: 'test_harness', userId: ADMIN_B },
          async (tx) => {
            const rows = await tx.departments.findMany({
              where: { organization_id: ORG_B, deleted_at: null },
              select: { code: true },
            });
            assert.deepEqual(
              rows.map((r) => r.code).sort(),
              orgBBaselineCodes,
              'Org B department baseline changed after suite',
            );
          },
        );
      });
    }

    if (server) {
      await new Promise<void>((resolve, reject) =>
        server.close((e: Error | undefined) => (e ? reject(e) : resolve())),
      );
    }
    if (app) await app.close();
    if (prisma) await prisma.onModuleDestroy();

    if (cleanupErrors.length === 1) {
      throw cleanupErrors[0];
    }
    if (cleanupErrors.length > 1) {
      throw new AggregateError(
        cleanupErrors,
        `P3-M2.2 postgres suite cleanup failed (${cleanupErrors.length} step(s))`,
      );
    }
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
        [HTTP_HEADERS.REQUEST_ID]: 'p3-m22-pg',
        ...(opts?.body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: opts?.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    const body = (await res.json()) as Record<string, unknown>;
    return { status: res.status, body };
  }

  const adminA = (): VerifiedAuthContext => ({
    organizationId: ORG_A,
    userId: ADMIN_A,
    source: 'access_token',
    sessionId: 'sess-a-admin',
  });

  const adminB = (): VerifiedAuthContext => ({
    organizationId: ORG_B,
    userId: ADMIN_B,
    source: 'access_token',
    sessionId: 'sess-b-admin',
  });

  function trackA(id: string): void {
    createdDeptIdsA.push(id);
  }
  function trackB(id: string): void {
    createdDeptIdsB.push(id);
  }
  function trackTeamA(id: string): void {
    createdTeamIdsA.push(id);
  }

  it('1. create + list pagination defaults + DEPARTMENT_CREATE audit', async () => {
    const code = `${SUITE_PREFIX}-A1`;
    const created = await request('POST', '/api/v1/departments', {
      auth: adminA(),
      body: { code, name: 'Suite Dept A1' },
    });
    assert.equal(created.status, 200, JSON.stringify(created.body));
    const dept = created.body.data as Record<string, unknown>;
    assert.equal(dept.code, code);
    assert.equal(dept.organizationId, ORG_A);
    assert.equal(dept.parentId, null);
    trackA(dept.id as string);
    assert.ok(audit.events.some((e) => e.category === 'DEPARTMENT_CREATE'));

    const list = await request('GET', '/api/v1/departments', { auth: adminA() });
    assert.equal(list.status, 200);
    const data = list.body.data as Record<string, unknown>;
    assert.equal(data.page, 1);
    assert.equal(data.pageSize, 50);
    assert.ok(
      (data.items as Array<Record<string, unknown>>).some((i) => i.id === dept.id),
    );
  });

  it('2. duplicate code → 409; same-org parent OK; cross-tenant parent → 400', async () => {
    const parentA = await request('POST', '/api/v1/departments', {
      auth: adminA(),
      body: { code: `${SUITE_PREFIX}-PA`, name: 'Parent A' },
    });
    assert.equal(parentA.status, 200);
    const parentAId = (parentA.body.data as Record<string, unknown>).id as string;
    trackA(parentAId);

    const parentB = await request('POST', '/api/v1/departments', {
      auth: adminB(),
      body: { code: `${SUITE_PREFIX}-PB`, name: 'Parent B' },
    });
    assert.equal(parentB.status, 200);
    const parentBId = (parentB.body.data as Record<string, unknown>).id as string;
    trackB(parentBId);

    const child = await request('POST', '/api/v1/departments', {
      auth: adminA(),
      body: {
        code: `${SUITE_PREFIX}-CH`,
        name: 'Child A',
        parentId: parentAId,
      },
    });
    assert.equal(child.status, 200, JSON.stringify(child.body));
    trackA((child.body.data as Record<string, unknown>).id as string);
    assert.equal((child.body.data as Record<string, unknown>).parentId, parentAId);

    const dup = await request('POST', '/api/v1/departments', {
      auth: adminA(),
      body: { code: `${SUITE_PREFIX}-PA`, name: 'Dup' },
    });
    assert.equal(dup.status, 409);
    assert.equal((dup.body.error as Record<string, unknown>).code, ERROR_CODES.STATE_CONFLICT);

    const cross = await request('POST', '/api/v1/departments', {
      auth: adminA(),
      body: {
        code: `${SUITE_PREFIX}-XT`,
        name: 'Cross Parent',
        parentId: parentBId,
      },
    });
    assert.equal(cross.status, 400, JSON.stringify(cross.body));
  });

  it('3. get/patch + self-parent reject + cycle reject + DEPARTMENT_UPDATE', async () => {
    const root = await request('POST', '/api/v1/departments', {
      auth: adminA(),
      body: { code: `${SUITE_PREFIX}-R`, name: 'Root' },
    });
    const mid = await request('POST', '/api/v1/departments', {
      auth: adminA(),
      body: {
        code: `${SUITE_PREFIX}-M`,
        name: 'Mid',
        parentId: (root.body.data as Record<string, unknown>).id,
      },
    });
    assert.equal(root.status, 200);
    assert.equal(mid.status, 200);
    const rootId = (root.body.data as Record<string, unknown>).id as string;
    const midId = (mid.body.data as Record<string, unknown>).id as string;
    trackA(rootId);
    trackA(midId);

    const get = await request('GET', `/api/v1/departments/${rootId}`, { auth: adminA() });
    assert.equal(get.status, 200);

    const patch = await request('PATCH', `/api/v1/departments/${rootId}`, {
      auth: adminA(),
      body: { name: 'Root Renamed' },
    });
    assert.equal(patch.status, 200);
    assert.ok(audit.events.some((e) => e.category === 'DEPARTMENT_UPDATE'));

    const self = await request('PATCH', `/api/v1/departments/${rootId}`, {
      auth: adminA(),
      body: { parentId: rootId },
    });
    assert.equal(self.status, 400);

    // Cycle: make root's parent = mid (mid already under root)
    const cycle = await request('PATCH', `/api/v1/departments/${rootId}`, {
      auth: adminA(),
      body: { parentId: midId },
    });
    assert.equal(cycle.status, 400, JSON.stringify(cycle.body));
    assert.match(
      String((cycle.body.error as Record<string, unknown>).message),
      /cycle/i,
    );
  });

  it('4. soft-delete blocked by active children; no cascade; success when clear', async () => {
    const parent = await request('POST', '/api/v1/departments', {
      auth: adminA(),
      body: { code: `${SUITE_PREFIX}-DP`, name: 'Del Parent' },
    });
    const child = await request('POST', '/api/v1/departments', {
      auth: adminA(),
      body: {
        code: `${SUITE_PREFIX}-DC`,
        name: 'Del Child',
        parentId: (parent.body.data as Record<string, unknown>).id,
      },
    });
    assert.equal(parent.status, 200);
    assert.equal(child.status, 200);
    const parentId = (parent.body.data as Record<string, unknown>).id as string;
    const childId = (child.body.data as Record<string, unknown>).id as string;
    trackA(parentId);
    trackA(childId);

    const blocked = await request('DELETE', `/api/v1/departments/${parentId}`, {
      auth: adminA(),
    });
    assert.equal(blocked.status, 400);
    assert.equal(
      (blocked.body.error as Record<string, unknown>).code,
      ERROR_CODES.RESOURCE_HAS_DEPENDENCIES,
    );

    // Child still exists (no cascade)
    const childStill = await request('GET', `/api/v1/departments/${childId}`, {
      auth: adminA(),
    });
    assert.equal(childStill.status, 200);

    // Delete child first, then parent
    const delChild = await request('DELETE', `/api/v1/departments/${childId}`, {
      auth: adminA(),
    });
    assert.equal(delChild.status, 200);
    assert.ok(audit.events.some((e) => e.category === 'DEPARTMENT_DELETE'));

    const delParent = await request('DELETE', `/api/v1/departments/${parentId}`, {
      auth: adminA(),
    });
    assert.equal(delParent.status, 200);

    const getGone = await request('GET', `/api/v1/departments/${parentId}`, {
      auth: adminA(),
    });
    assert.equal(getGone.status, 404);

    const list = await request('GET', '/api/v1/departments', { auth: adminA() });
    const items = (list.body.data as Record<string, unknown>).items as Array<
      Record<string, unknown>
    >;
    assert.ok(!items.some((i) => i.id === parentId || i.id === childId));

    const again = await request('DELETE', `/api/v1/departments/${parentId}`, {
      auth: adminA(),
    });
    assert.equal(again.status, 404);
  });

  it('5. team reference blocks delete; team row not cascade-deleted', async () => {
    const dept = await request('POST', '/api/v1/departments', {
      auth: adminA(),
      body: { code: `${SUITE_PREFIX}-TM`, name: 'Team Dept' },
    });
    assert.equal(dept.status, 200);
    const deptId = (dept.body.data as Record<string, unknown>).id as string;
    trackA(deptId);

    let teamId = '';
    await tenants.run(
      { organizationId: ORG_A, source: 'test_harness', userId: ADMIN_A },
      async (tx) => {
        const team = await tx.teams.create({
          data: {
            organization_id: ORG_A,
            department_id: deptId,
            code: `${SUITE_PREFIX}-TEAM1`,
            name: 'Suite Team 1',
          },
          select: { id: true },
        });
        teamId = team.id;
        trackTeamA(teamId);
      },
    );

    const blocked = await request('DELETE', `/api/v1/departments/${deptId}`, {
      auth: adminA(),
    });
    assert.equal(blocked.status, 400);
    assert.equal(
      (blocked.body.error as Record<string, unknown>).code,
      ERROR_CODES.RESOURCE_HAS_DEPENDENCIES,
    );
    assert.match(
      String((blocked.body.error as Record<string, unknown>).message),
      /team/i,
    );

    await tenants.run(
      { organizationId: ORG_A, source: 'test_harness', userId: ADMIN_A },
      async (tx) => {
        const still = await tx.teams.findFirst({
          where: { id: teamId, organization_id: ORG_A },
          select: { id: true, department_id: true, deleted_at: true },
        });
        assert.ok(still, 'team must not be cascade-deleted');
        assert.equal(still.department_id, deptId);
        assert.equal(still.deleted_at, null);
      },
    );
  });

  it('6. missing auth 401; employee 403; A/B isolation; spoof 403', async () => {
    const createA = await request('POST', '/api/v1/departments', {
      auth: adminA(),
      body: { code: `${SUITE_PREFIX}-ISO-A`, name: 'Iso A' },
    });
    const createB = await request('POST', '/api/v1/departments', {
      auth: adminB(),
      body: { code: `${SUITE_PREFIX}-ISO-B`, name: 'Iso B' },
    });
    assert.equal(createA.status, 200);
    assert.equal(createB.status, 200);
    const idA = (createA.body.data as Record<string, unknown>).id as string;
    const idB = (createB.body.data as Record<string, unknown>).id as string;
    trackA(idA);
    trackB(idB);

    assert.equal(
      (await request('GET', '/api/v1/departments', { auth: null })).status,
      401,
    );
    assert.equal(
      (
        await request('GET', '/api/v1/departments', {
          auth: {
            organizationId: ORG_A,
            userId: EMPLOYEE_A,
            source: 'access_token',
          },
        })
      ).status,
      403,
    );

    assert.equal(
      (await request('GET', `/api/v1/departments/${idB}`, { auth: adminA() })).status,
      404,
    );
    assert.equal(
      (await request('GET', `/api/v1/departments/${idA}`, { auth: adminB() })).status,
      404,
    );
    assert.equal(
      (
        await request('PATCH', `/api/v1/departments/${idB}`, {
          auth: adminA(),
          body: { name: 'Hacked' },
        })
      ).status,
      404,
    );
    assert.equal(
      (await request('DELETE', `/api/v1/departments/${idA}`, { auth: adminB() })).status,
      404,
    );

    const listA = await request('GET', '/api/v1/departments', { auth: adminA() });
    const itemsA = (listA.body.data as Record<string, unknown>).items as Array<
      Record<string, unknown>
    >;
    assert.ok(itemsA.some((i) => i.id === idA));
    assert.ok(!itemsA.some((i) => i.id === idB));

    assert.equal(
      (
        await request('GET', '/api/v1/departments', {
          auth: adminA(),
          spoofOrg: ORG_B,
        })
      ).status,
      403,
    );
  });

  it('7. pagination max + deterministic id ASC tie-breaker', async () => {
    const over = await request('GET', '/api/v1/departments?pageSize=101', {
      auth: adminA(),
    });
    assert.equal(over.status, 400);

    const name = 'Tie Dept';
    const c1 = await request('POST', '/api/v1/departments', {
      auth: adminA(),
      body: { code: `${SUITE_PREFIX}-T1`, name },
    });
    const c2 = await request('POST', '/api/v1/departments', {
      auth: adminA(),
      body: { code: `${SUITE_PREFIX}-T2`, name },
    });
    assert.equal(c1.status, 200);
    assert.equal(c2.status, 200);
    trackA((c1.body.data as Record<string, unknown>).id as string);
    trackA((c2.body.data as Record<string, unknown>).id as string);

    const list = await request(
      'GET',
      '/api/v1/departments?sortBy=name&sortOrder=asc&pageSize=100',
      { auth: adminA() },
    );
    assert.equal(list.status, 200);
    const tied = (
      (list.body.data as Record<string, unknown>).items as Array<Record<string, unknown>>
    ).filter((i) => i.name === name);
    assert.ok(tied.length >= 2);
    for (let i = 1; i < tied.length; i++) {
      assert.ok(String(tied[i - 1]!.id) <= String(tied[i]!.id));
    }

    assert.equal(
      (await request('GET', `/api/v1/departments/${randomUUID()}`, { auth: adminA() }))
        .status,
      404,
    );
  });
});
