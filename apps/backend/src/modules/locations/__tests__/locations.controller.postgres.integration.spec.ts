/**
 * P3-M2.1 locations HTTP + PermissionsGuard + RLS (dcmp_c2_rbac).
 *
 * DpopBoundAuthGuard overridden (fixtures may not be login-ready).
 * PermissionsGuard + LocationsService use live S1/DB + RLS.
 *
 * Run:
 *   node --import ./src/modules/roles/__tests__/set-c22-rbac-env.ts --import tsx --test \
 *     src/modules/locations/__tests__/locations.controller.postgres.integration.spec.ts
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
import { LocationsController } from '../locations.controller';
import { LocationsService } from '../locations.service';
import type { VerifiedAuthContext } from '../../../common/middleware/tenant.middleware';

const ORG_A = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ADMIN_A = 'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001';
const EMPLOYEE_A = 'c22a0002-aaaa-4aaa-8aaa-aaaaaaaa0002';
const ADMIN_B = 'c22b0001-bbbb-4bbb-8bbb-bbbbbbbb0001';

const SUITE_PREFIX = `M21-${Date.now().toString(36)}`;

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
    req.requestId = req.requestId || 'p3-m21-pg-test';
    return true;
  }
}

describe('Locations controller (postgres integration)', () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let baseUrl: string;
  let audit: AuthAuditService;
  let prisma: PrismaService;
  let tenants: TenantTransactionService;
  const createdIdsA: string[] = [];
  const createdIdsB: string[] = [];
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
    const locationsService = new LocationsService(tenants, audit);
    const reflector = new Reflector();
    const permissionsGuard = new PermissionsGuard(reflector, resolver, audit);

    await tenants.run(
      { organizationId: ORG_A, source: 'test_harness', userId: ADMIN_A },
      async (tx) => {
        const rows = await tx.locations.findMany({
          where: { organization_id: ORG_A, deleted_at: null },
          select: { code: true },
        });
        orgABaselineCodes = rows.map((r) => r.code).sort();
      },
    );
    await tenants.run(
      { organizationId: ORG_B, source: 'test_harness', userId: ADMIN_B },
      async (tx) => {
        const rows = await tx.locations.findMany({
          where: { organization_id: ORG_B, deleted_at: null },
          select: { code: true },
        });
        orgBBaselineCodes = rows.map((r) => r.code).sort();
      },
    );

    const moduleRef = await Test.createTestingModule({
      controllers: [LocationsController],
      providers: [
        { provide: LocationsService, useValue: locationsService },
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
      await runCleanup('orgA.locations', async () => {
        await tenants.run(
          { organizationId: ORG_A, source: 'test_harness', userId: ADMIN_A },
          async (tx) => {
            if (createdIdsA.length > 0) {
              await tx.locations.deleteMany({
                where: { organization_id: ORG_A, id: { in: createdIdsA } },
              });
            }
            // Also remove any suite-prefixed leftovers by code prefix.
            await tx.locations.deleteMany({
              where: {
                organization_id: ORG_A,
                code: { startsWith: SUITE_PREFIX },
              },
            });
          },
        );
      });

      await runCleanup('orgB.locations', async () => {
        await tenants.run(
          { organizationId: ORG_B, source: 'test_harness', userId: ADMIN_B },
          async (tx) => {
            if (createdIdsB.length > 0) {
              await tx.locations.deleteMany({
                where: { organization_id: ORG_B, id: { in: createdIdsB } },
              });
            }
            await tx.locations.deleteMany({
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
            const rows = await tx.locations.findMany({
              where: { organization_id: ORG_A, deleted_at: null },
              select: { code: true },
            });
            assert.deepEqual(
              rows.map((r) => r.code).sort(),
              orgABaselineCodes,
              'Org A location baseline changed after suite',
            );
          },
        );
        await tenants.run(
          { organizationId: ORG_B, source: 'test_harness', userId: ADMIN_B },
          async (tx) => {
            const rows = await tx.locations.findMany({
              where: { organization_id: ORG_B, deleted_at: null },
              select: { code: true },
            });
            assert.deepEqual(
              rows.map((r) => r.code).sort(),
              orgBBaselineCodes,
              'Org B location baseline changed after suite',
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
        `P3-M2.1 postgres suite cleanup failed (${cleanupErrors.length} step(s))`,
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
        [HTTP_HEADERS.REQUEST_ID]: 'p3-m21-pg',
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
    createdIdsA.push(id);
  }
  function trackB(id: string): void {
    createdIdsB.push(id);
  }

  it('1. create + list pagination defaults + audit LOCATION_CREATE', async () => {
    const code = `${SUITE_PREFIX}-A1`;
    const created = await request('POST', '/api/v1/locations', {
      auth: adminA(),
      body: { code, name: 'Suite Loc A1' },
    });
    assert.equal(created.status, 200, JSON.stringify(created.body));
    const loc = created.body.data as Record<string, unknown>;
    assert.equal(loc.code, code);
    assert.equal(loc.organizationId, ORG_A);
    assert.ok(typeof loc.id === 'string');
    trackA(loc.id as string);
    assert.ok(audit.events.some((e) => e.category === 'LOCATION_CREATE'));

    const list = await request('GET', '/api/v1/locations', { auth: adminA() });
    assert.equal(list.status, 200, JSON.stringify(list.body));
    const data = list.body.data as Record<string, unknown>;
    assert.equal(data.page, 1);
    assert.equal(data.pageSize, 50);
    assert.ok(typeof data.total === 'number');
    const items = data.items as Array<Record<string, unknown>>;
    assert.ok(items.some((i) => i.id === loc.id));
  });

  it('2. duplicate code → 409 STATE_CONFLICT', async () => {
    const code = `${SUITE_PREFIX}-DUP`;
    const first = await request('POST', '/api/v1/locations', {
      auth: adminA(),
      body: { code, name: 'First' },
    });
    assert.equal(first.status, 200, JSON.stringify(first.body));
    trackA((first.body.data as Record<string, unknown>).id as string);

    const dup = await request('POST', '/api/v1/locations', {
      auth: adminA(),
      body: { code, name: 'Second' },
    });
    assert.equal(dup.status, 409, JSON.stringify(dup.body));
    assert.equal((dup.body.error as Record<string, unknown>).code, ERROR_CODES.STATE_CONFLICT);
  });

  it('3. get/patch update + LOCATION_UPDATE audit', async () => {
    const code = `${SUITE_PREFIX}-UPD`;
    const created = await request('POST', '/api/v1/locations', {
      auth: adminA(),
      body: { code, name: 'Before' },
    });
    assert.equal(created.status, 200);
    const id = (created.body.data as Record<string, unknown>).id as string;
    trackA(id);

    const get = await request('GET', `/api/v1/locations/${id}`, { auth: adminA() });
    assert.equal(get.status, 200);
    assert.equal((get.body.data as Record<string, unknown>).name, 'Before');

    const patch = await request('PATCH', `/api/v1/locations/${id}`, {
      auth: adminA(),
      body: { name: 'After' },
    });
    assert.equal(patch.status, 200, JSON.stringify(patch.body));
    assert.equal((patch.body.data as Record<string, unknown>).name, 'After');
    assert.ok(audit.events.some((e) => e.category === 'LOCATION_UPDATE'));
  });

  it('4. soft-delete excludes from list/get; repeat delete → 404; LOCATION_DELETE audit', async () => {
    const code = `${SUITE_PREFIX}-DEL`;
    const created = await request('POST', '/api/v1/locations', {
      auth: adminA(),
      body: { code, name: 'To Delete' },
    });
    assert.equal(created.status, 200);
    const id = (created.body.data as Record<string, unknown>).id as string;
    trackA(id);

    const del = await request('DELETE', `/api/v1/locations/${id}`, { auth: adminA() });
    assert.equal(del.status, 200, JSON.stringify(del.body));
    assert.equal((del.body.data as Record<string, unknown>).id, id);
    assert.ok(audit.events.some((e) => e.category === 'LOCATION_DELETE'));

    const get = await request('GET', `/api/v1/locations/${id}`, { auth: adminA() });
    assert.equal(get.status, 404);
    assert.equal((get.body.error as Record<string, unknown>).code, ERROR_CODES.RESOURCE_NOT_FOUND);

    const list = await request('GET', '/api/v1/locations', { auth: adminA() });
    const items = (list.body.data as Record<string, unknown>).items as Array<
      Record<string, unknown>
    >;
    assert.ok(!items.some((i) => i.id === id));

    const again = await request('DELETE', `/api/v1/locations/${id}`, { auth: adminA() });
    assert.equal(again.status, 404);
  });

  it('5. missing auth → 401; employee without manage → 403', async () => {
    const unauth = await request('GET', '/api/v1/locations', { auth: null });
    assert.equal(unauth.status, 401);
    assert.equal(
      (unauth.body.error as Record<string, unknown>).code,
      ERROR_CODES.UNAUTHENTICATED,
    );

    const denied = await request('GET', '/api/v1/locations', {
      auth: {
        organizationId: ORG_A,
        userId: EMPLOYEE_A,
        source: 'access_token',
      },
    });
    assert.equal(denied.status, 403);
    assert.equal(
      (denied.body.error as Record<string, unknown>).code,
      ERROR_CODES.PERMISSION_DENIED,
    );
  });

  it('6. Org A cannot read/mutate Org B locations; Org B cannot read/mutate Org A', async () => {
    const createA = await request('POST', '/api/v1/locations', {
      auth: adminA(),
      body: { code: `${SUITE_PREFIX}-ISO-A`, name: 'Iso A' },
    });
    assert.equal(createA.status, 200, JSON.stringify(createA.body));
    const idA = (createA.body.data as Record<string, unknown>).id as string;
    trackA(idA);

    const createB = await request('POST', '/api/v1/locations', {
      auth: adminB(),
      body: { code: `${SUITE_PREFIX}-ISO-B`, name: 'Iso B' },
    });
    assert.equal(createB.status, 200, JSON.stringify(createB.body));
    const idB = (createB.body.data as Record<string, unknown>).id as string;
    trackB(idB);

    // A cannot get B
    const aGetB = await request('GET', `/api/v1/locations/${idB}`, { auth: adminA() });
    assert.equal(aGetB.status, 404);

    // B cannot get A
    const bGetA = await request('GET', `/api/v1/locations/${idA}`, { auth: adminB() });
    assert.equal(bGetA.status, 404);

    // A cannot patch B
    const aPatchB = await request('PATCH', `/api/v1/locations/${idB}`, {
      auth: adminA(),
      body: { name: 'Hacked' },
    });
    assert.equal(aPatchB.status, 404);

    // B cannot delete A
    const bDelA = await request('DELETE', `/api/v1/locations/${idA}`, { auth: adminB() });
    assert.equal(bDelA.status, 404);

    // Lists stay tenant-scoped
    const listA = await request('GET', '/api/v1/locations', { auth: adminA() });
    const itemsA = (listA.body.data as Record<string, unknown>).items as Array<
      Record<string, unknown>
    >;
    assert.ok(itemsA.some((i) => i.id === idA));
    assert.ok(!itemsA.some((i) => i.id === idB));

    const listB = await request('GET', '/api/v1/locations', { auth: adminB() });
    const itemsB = (listB.body.data as Record<string, unknown>).items as Array<
      Record<string, unknown>
    >;
    assert.ok(itemsB.some((i) => i.id === idB));
    assert.ok(!itemsB.some((i) => i.id === idA));
  });

  it('7. spoofed client organization identifier does not change tenant scope', async () => {
    const code = `${SUITE_PREFIX}-SPOOF`;
    const created = await request('POST', '/api/v1/locations', {
      auth: adminA(),
      body: { code, name: 'Spoof Guard' },
    });
    assert.equal(created.status, 200);
    const id = (created.body.data as Record<string, unknown>).id as string;
    trackA(id);

    const spoofList = await request('GET', '/api/v1/locations', {
      auth: adminA(),
      spoofOrg: ORG_B,
    });
    assert.equal(spoofList.status, 403);

    const spoofGet = await request('GET', `/api/v1/locations/${id}`, {
      auth: adminA(),
      spoofOrg: ORG_B,
    });
    assert.equal(spoofGet.status, 403);

    // Still owned by A when accessed without spoof
    const ok = await request('GET', `/api/v1/locations/${id}`, { auth: adminA() });
    assert.equal(ok.status, 200);
    assert.equal((ok.body.data as Record<string, unknown>).organizationId, ORG_A);
  });

  it('8. deterministic sort tie-breaker uses id ASC; pageSize max enforced', async () => {
    const over = await request('GET', '/api/v1/locations?pageSize=101', { auth: adminA() });
    assert.equal(over.status, 400);

    // Seed two rows with identical name so id ASC decides order
    const name = 'Tie Sort';
    const code1 = `${SUITE_PREFIX}-T1`;
    const code2 = `${SUITE_PREFIX}-T2`;
    const c1 = await request('POST', '/api/v1/locations', {
      auth: adminA(),
      body: { code: code1, name },
    });
    const c2 = await request('POST', '/api/v1/locations', {
      auth: adminA(),
      body: { code: code2, name },
    });
    assert.equal(c1.status, 200);
    assert.equal(c2.status, 200);
    const id1 = (c1.body.data as Record<string, unknown>).id as string;
    const id2 = (c2.body.data as Record<string, unknown>).id as string;
    trackA(id1);
    trackA(id2);

    const list = await request(
      'GET',
      `/api/v1/locations?sortBy=name&sortOrder=asc&pageSize=100`,
      { auth: adminA() },
    );
    assert.equal(list.status, 200);
    const items = (list.body.data as Record<string, unknown>).items as Array<
      Record<string, unknown>
    >;
    const tied = items.filter((i) => i.name === name);
    assert.ok(tied.length >= 2);
    for (let i = 1; i < tied.length; i++) {
      assert.ok(
        String(tied[i - 1]!.id) <= String(tied[i]!.id),
        'id ASC tie-breaker violated',
      );
    }

    // unused uuid still 404
    const missing = await request('GET', `/api/v1/locations/${randomUUID()}`, {
      auth: adminA(),
    });
    assert.equal(missing.status, 404);
  });
});
