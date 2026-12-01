/**
 * P3-M1 organizations HTTP + PermissionsGuard integration (dcmp_c2_rbac).
 *
 * DpopBoundAuthGuard overridden (fixtures may not be login-ready).
 * PermissionsGuard + OrganizationsService use live S1/DB + RLS.
 *
 * Run:
 *   node --import ./src/modules/roles/__tests__/set-c22-rbac-env.ts --import tsx --test \
 *     src/modules/organizations/__tests__/organizations.controller.postgres.integration.spec.ts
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
import { ERROR_CODES, HTTP_HEADERS } from '@dcmp/api-contracts';
import { Prisma } from '@dcmp/database';
import { PrismaService } from '../../../database/prisma.service';
import { TenantTransactionService } from '../../../database/tenant-context/tenant-transaction.service';
import { ResponseTransformInterceptor } from '../../../common/interceptors/response.interceptor';
import { GlobalHttpExceptionFilter } from '../../../common/filters/http-exception.filter';
import { PermissionsGuard } from '../../../common/guards/permissions.guard';
import { AuthAuditService } from '../../auth/audit/auth-audit.service';
import { DpopBoundAuthGuard } from '../../auth/guards/dpop-bound-auth.guard';
import { CustomerPermissionResolutionService } from '../../roles/customer-permission-resolution.service';
import { OrganizationsController } from '../organizations.controller';
import { OrganizationsService } from '../organizations.service';
import type { VerifiedAuthContext } from '../../../common/middleware/tenant.middleware';

const ORG_A = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ADMIN_A = 'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001';
const EMPLOYEE_A = 'c22a0002-aaaa-4aaa-8aaa-aaaaaaaa0002';
const ADMIN_B = 'c22b0001-bbbb-4bbb-8bbb-bbbbbbbb0001';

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
    req.requestId = req.requestId || 'p3-m1-test-request';
    return true;
  }
}

type SettingsSnapshot = { existed: false } | { existed: true; settings: unknown };

describe('Organizations controller (postgres integration)', () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let baseUrl: string;
  let audit: AuthAuditService;
  let prisma: PrismaService;
  let tenants: TenantTransactionService;
  let originalOrgA: {
    display_name: string;
    timezone: string;
    locale: string;
    logo_url: string | null;
  };
  let originalOrgASettings: SettingsSnapshot = { existed: false };
  let originalOrgBLogo: string | null = null;
  let originalOrgBSettings: SettingsSnapshot = { existed: false };
  let orgBBrandingSeeded = false;
  let ownerRoleAssigned = false;

  async function snapshotSettings(
    tx: {
      organization_settings: {
        findFirst: (args: {
          where: { organization_id: string };
          select: { settings: true };
        }) => Promise<{ settings: unknown } | null>;
      };
    },
    organizationId: string,
  ): Promise<SettingsSnapshot> {
    const row = await tx.organization_settings.findFirst({
      where: { organization_id: organizationId },
      select: { settings: true },
    });
    return row ? { existed: true, settings: row.settings } : { existed: false };
  }

  async function restoreSettings(
    tx: {
      organization_settings: {
        deleteMany: (args: { where: { organization_id: string } }) => Promise<unknown>;
        upsert: (args: {
          where: { organization_id: string };
          create: { organization_id: string; settings: object };
          update: { settings: object; updated_at: Date };
        }) => Promise<unknown>;
      };
    },
    organizationId: string,
    snap: SettingsSnapshot,
  ): Promise<void> {
    if (snap.existed) {
      const settings =
        snap.settings && typeof snap.settings === 'object' ? (snap.settings as object) : {};
      await tx.organization_settings.upsert({
        where: { organization_id: organizationId },
        create: { organization_id: organizationId, settings },
        update: { settings, updated_at: new Date() },
      });
      return;
    }
    await tx.organization_settings.deleteMany({
      where: { organization_id: organizationId },
    });
  }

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
    const orgsService = new OrganizationsService(tenants, audit);
    const reflector = new Reflector();
    const permissionsGuard = new PermissionsGuard(reflector, resolver, audit);

    // Snapshot Org A profile + settings for restore. Assign ORG_OWNER to ADMIN_A for update tests
    // (role mapping grants customer.settings.update only to ORG_OWNER; product APIs stay consume-only).
    await tenants.run(
      { organizationId: ORG_A, source: 'test_harness', userId: ADMIN_A },
      async (tx) => {
        const org = await tx.organizations.findFirst({
          where: { id: ORG_A },
          select: {
            display_name: true,
            timezone: true,
            locale: true,
            logo_url: true,
          },
        });
        assert.ok(org, 'Org A missing in dcmp_c2_rbac');
        originalOrgA = org;
        originalOrgASettings = await snapshotSettings(tx, ORG_A);

        const owner = await tx.roles.findFirst({
          where: { organization_id: ORG_A, name: 'ORG_OWNER' },
          select: { id: true },
        });
        assert.ok(owner, 'ORG_OWNER role missing');
        const existing = await tx.user_roles.findFirst({
          where: { organization_id: ORG_A, user_id: ADMIN_A, role_id: owner.id },
        });
        if (!existing) {
          await tx.user_roles.create({
            data: {
              organization_id: ORG_A,
              user_id: ADMIN_A,
              role_id: owner.id,
            },
          });
          ownerRoleAssigned = true;
        }
      },
    );

    const moduleRef = await Test.createTestingModule({
      controllers: [OrganizationsController],
      providers: [
        { provide: OrganizationsService, useValue: orgsService },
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

    // Independent steps so one failure (e.g. logo_url privilege) cannot abort role/settings restore.
    if (prisma && tenants && originalOrgA) {
      await runCleanup('orgA.profile', async () => {
        await tenants.run(
          { organizationId: ORG_A, source: 'test_harness', userId: ADMIN_A },
          async (tx) => {
            await tx.organizations.update({
              where: { id: ORG_A },
              data: {
                display_name: originalOrgA.display_name,
                timezone: originalOrgA.timezone,
                locale: originalOrgA.locale,
                updated_at: new Date(),
              },
            });
          },
        );
      });

      await runCleanup('orgA.logo_url', async () => {
        await tenants.run(
          { organizationId: ORG_A, source: 'test_harness', userId: ADMIN_A },
          async (tx) => {
            await tx.organizations.update({
              where: { id: ORG_A },
              data: {
                logo_url: originalOrgA.logo_url,
                updated_at: new Date(),
              },
            });
          },
        );
      });

      await runCleanup('orgA.settings', async () => {
        await tenants.run(
          { organizationId: ORG_A, source: 'test_harness', userId: ADMIN_A },
          async (tx) => {
            await restoreSettings(tx, ORG_A, originalOrgASettings);
          },
        );
      });

      await runCleanup('orgA.ownerRole', async () => {
        if (!ownerRoleAssigned) return;
        await tenants.run(
          { organizationId: ORG_A, source: 'test_harness', userId: ADMIN_A },
          async (tx) => {
            const owner = await tx.roles.findFirst({
              where: { organization_id: ORG_A, name: 'ORG_OWNER' },
              select: { id: true },
            });
            if (owner) {
              await tx.user_roles.deleteMany({
                where: {
                  organization_id: ORG_A,
                  user_id: ADMIN_A,
                  role_id: owner.id,
                },
              });
            }
          },
        );
      });
    }

    if (prisma && tenants && orgBBrandingSeeded) {
      await runCleanup('orgB.logo_url', async () => {
        await tenants.run(
          { organizationId: ORG_B, source: 'test_harness', userId: ADMIN_B },
          async (tx) => {
            await tx.organizations.update({
              where: { id: ORG_B },
              data: {
                logo_url: originalOrgBLogo,
                updated_at: new Date(),
              },
            });
          },
        );
      });

      await runCleanup('orgB.settings', async () => {
        await tenants.run(
          { organizationId: ORG_B, source: 'test_harness', userId: ADMIN_B },
          async (tx) => {
            await restoreSettings(tx, ORG_B, originalOrgBSettings);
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
        `P3-M1 postgres suite cleanup failed (${cleanupErrors.length} step(s))`,
      );
    }
  });

  async function request(
    method: 'GET' | 'PATCH',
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
        [HTTP_HEADERS.REQUEST_ID]: 'p3-m1-http',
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

  it('1. authorized customer can read its own organization', async () => {
    const { status, body } = await request('GET', '/api/v1/organizations/current', {
      auth: adminA(),
    });
    assert.equal(status, 200, JSON.stringify(body));
    assert.equal(body.success, true);
    const data = body.data as Record<string, unknown>;
    assert.equal(data.id, ORG_A);
    assert.equal(typeof data.displayName, 'string');
    assert.equal(typeof data.status, 'string');
    assert.ok(!('suspendedAt' in data));
    assert.ok(!('billingAccountId' in data));
  });

  it('2. authorized customer can update permitted profile fields', async () => {
    const { status, body } = await request('PATCH', '/api/v1/organizations/current', {
      auth: adminA(),
      body: { displayName: 'Org A P3-M1', timezone: 'Europe/London', locale: 'en-GB' },
    });
    assert.equal(status, 200, JSON.stringify(body));
    const data = body.data as Record<string, unknown>;
    assert.equal(data.displayName, 'Org A P3-M1');
    assert.equal(data.timezone, 'Europe/London');
    assert.equal(data.locale, 'en-GB');
    assert.ok(audit.events.some((e) => e.category === 'ORG_PROFILE_UPDATE'));
  });

  it('3. authorized customer can read and update branding', async () => {
    const patch = await request('PATCH', '/api/v1/organizations/branding', {
      auth: adminA(),
      body: {
        primaryColor: '#0B5FFF',
        logoUrl: 'https://cdn.example.test/logo-a.png',
        supportEmail: 'support-a@example.test',
      },
    });
    assert.equal(patch.status, 200, JSON.stringify(patch.body));
    const patched = patch.body.data as Record<string, unknown>;
    assert.equal(patched.primaryColor, '#0B5FFF');
    assert.equal(patched.logoUrl, 'https://cdn.example.test/logo-a.png');
    assert.equal(patched.supportEmail, 'support-a@example.test');

    const get = await request('GET', '/api/v1/organizations/branding', { auth: adminA() });
    assert.equal(get.status, 200);
    const data = get.body.data as Record<string, unknown>;
    assert.equal(data.primaryColor, '#0B5FFF');
    assert.equal(data.logoUrl, 'https://cdn.example.test/logo-a.png');
  });

  it('4. missing authentication is denied', async () => {
    const { status, body } = await request('GET', '/api/v1/organizations/current', {
      auth: null,
    });
    assert.equal(status, 401);
    assert.equal(body.success, false);
    assert.equal((body.error as Record<string, unknown>).code, ERROR_CODES.UNAUTHENTICATED);
  });

  it('5. missing read/update permission is denied', async () => {
    const read = await request('GET', '/api/v1/organizations/current', {
      auth: {
        organizationId: ORG_A,
        userId: EMPLOYEE_A,
        source: 'access_token',
      },
    });
    assert.equal(read.status, 403, JSON.stringify(read.body));
    assert.equal((read.body.error as Record<string, unknown>).code, ERROR_CODES.PERMISSION_DENIED);

    // Remove ORG_OWNER temporarily so only ORG_ADMIN remains → settings.update denied
    await tenants.run(
      { organizationId: ORG_A, source: 'test_harness', userId: ADMIN_A },
      async (tx) => {
        const owner = await tx.roles.findFirst({
          where: { organization_id: ORG_A, name: 'ORG_OWNER' },
          select: { id: true },
        });
        assert.ok(owner);
        await tx.user_roles.deleteMany({
          where: { organization_id: ORG_A, user_id: ADMIN_A, role_id: owner.id },
        });
      },
    );
    try {
      const upd = await request('PATCH', '/api/v1/organizations/current', {
        auth: adminA(),
        body: { displayName: 'Should Fail' },
      });
      assert.equal(upd.status, 403, JSON.stringify(upd.body));
      assert.equal((upd.body.error as Record<string, unknown>).code, ERROR_CODES.PERMISSION_DENIED);
    } finally {
      // Restore the temporary delete only. Do not set ownerRoleAssigned — that flag
      // means the suite before-hook originally created ORG_OWNER (absent at start).
      await tenants.run(
        { organizationId: ORG_A, source: 'test_harness', userId: ADMIN_A },
        async (tx) => {
          const owner = await tx.roles.findFirst({
            where: { organization_id: ORG_A, name: 'ORG_OWNER' },
            select: { id: true },
          });
          assert.ok(owner);
          const existing = await tx.user_roles.findFirst({
            where: { organization_id: ORG_A, user_id: ADMIN_A, role_id: owner.id },
          });
          if (!existing) {
            await tx.user_roles.create({
              data: {
                organization_id: ORG_A,
                user_id: ADMIN_A,
                role_id: owner.id,
              },
            });
          }
        },
      );
    }
  });

  it('6. Org A cannot read or update Org B organization or branding', async () => {
    const adminB = (): VerifiedAuthContext => ({
      organizationId: ORG_B,
      userId: ADMIN_B,
      source: 'access_token',
    });

    const bProfile = await request('GET', '/api/v1/organizations/current', { auth: adminB() });
    assert.equal(bProfile.status, 200);
    const bName = (bProfile.body.data as Record<string, unknown>).displayName;

    // Snapshot Org B logo/settings before suite seed so after() can restore exactly.
    await tenants.run(
      { organizationId: ORG_B, source: 'test_harness', userId: ADMIN_B },
      async (tx) => {
        const org = await tx.organizations.findFirst({
          where: { id: ORG_B },
          select: { logo_url: true },
        });
        assert.ok(org, 'Org B missing in dcmp_c2_rbac');
        originalOrgBLogo = org.logo_url;
        originalOrgBSettings = await snapshotSettings(tx, ORG_B);
      },
    );

    // Seed a distinct Org B logo/color for isolation assertions.
    const bBrandSeed = await request('PATCH', '/api/v1/organizations/branding', {
      auth: adminB(),
      body: {
        primaryColor: '#B0B0B0',
        logoUrl: 'https://cdn.example.test/logo-b-isolation.png',
        supportEmail: 'org-b@example.test',
      },
    });
    // Org B admin may lack settings.update (ORG_OWNER only). Fall back to direct tenant TX seed.
    let bBrandBefore: Record<string, unknown>;
    if (bBrandSeed.status === 200) {
      orgBBrandingSeeded = true;
      bBrandBefore = bBrandSeed.body.data as Record<string, unknown>;
    } else {
      assert.equal(
        bBrandSeed.status,
        403,
        `unexpected Org B branding seed status: ${JSON.stringify(bBrandSeed.body)}`,
      );
      await tenants.run(
        { organizationId: ORG_B, source: 'test_harness', userId: ADMIN_B },
        async (tx) => {
          await tx.organizations.update({
            where: { id: ORG_B },
            data: {
              logo_url: 'https://cdn.example.test/logo-b-isolation.png',
              updated_at: new Date(),
            },
          });
          const existing = await tx.organization_settings.findFirst({
            where: { organization_id: ORG_B },
            select: { settings: true },
          });
          const priorSettings =
            existing?.settings !== null &&
            typeof existing?.settings === 'object' &&
            !Array.isArray(existing.settings)
              ? existing.settings
              : {};
          const root: Prisma.InputJsonObject = {
            ...priorSettings,
            branding: {
              primaryColor: '#B0B0B0',
              supportEmail: 'org-b@example.test',
            },
          };
          if (existing) {
            await tx.organization_settings.update({
              where: { organization_id: ORG_B },
              data: { settings: root, updated_at: new Date() },
            });
          } else {
            await tx.organization_settings.create({
              data: { organization_id: ORG_B, settings: root },
            });
          }
        },
      );
      orgBBrandingSeeded = true;
      const seeded = await request('GET', '/api/v1/organizations/branding', { auth: adminB() });
      assert.equal(seeded.status, 200, JSON.stringify(seeded.body));
      bBrandBefore = seeded.body.data as Record<string, unknown>;
    }
    assert.equal(bBrandBefore.primaryColor, '#B0B0B0');
    assert.equal(bBrandBefore.logoUrl, 'https://cdn.example.test/logo-b-isolation.png');

    const aRead = await request('GET', '/api/v1/organizations/current', { auth: adminA() });
    assert.equal(aRead.status, 200);
    assert.notEqual((aRead.body.data as Record<string, unknown>).id, ORG_B);
    assert.notEqual((aRead.body.data as Record<string, unknown>).displayName, bName);

    const aBrand = await request('GET', '/api/v1/organizations/branding', { auth: adminA() });
    assert.equal(aBrand.status, 200);
    assert.notEqual((aBrand.body.data as Record<string, unknown>).logoUrl, bBrandBefore.logoUrl);

    // Org A profile patch must not alter Org B profile.
    await request('PATCH', '/api/v1/organizations/current', {
      auth: adminA(),
      body: { displayName: 'Org A Isolation Check' },
    });
    const bAfterProfile = await request('GET', '/api/v1/organizations/current', {
      auth: adminB(),
    });
    assert.equal((bAfterProfile.body.data as Record<string, unknown>).displayName, bName);

    // Org A branding patch must not alter Org B branding/logo.
    const aBrandPatch = await request('PATCH', '/api/v1/organizations/branding', {
      auth: adminA(),
      body: {
        primaryColor: '#0A0A0A',
        logoUrl: 'https://cdn.example.test/logo-a-isolation.png',
        supportEmail: 'org-a@example.test',
      },
    });
    assert.equal(aBrandPatch.status, 200, JSON.stringify(aBrandPatch.body));

    const bAfterBrand = await request('GET', '/api/v1/organizations/branding', {
      auth: adminB(),
    });
    assert.equal(bAfterBrand.status, 200, JSON.stringify(bAfterBrand.body));
    const bBrandAfter = bAfterBrand.body.data as Record<string, unknown>;
    assert.equal(bBrandAfter.primaryColor, bBrandBefore.primaryColor);
    assert.equal(bBrandAfter.logoUrl, bBrandBefore.logoUrl);
    assert.equal(bBrandAfter.supportEmail, bBrandBefore.supportEmail);
    assert.notEqual(bBrandAfter.logoUrl, 'https://cdn.example.test/logo-a-isolation.png');
    assert.notEqual(bBrandAfter.primaryColor, '#0A0A0A');

    // In-test restore of Org B seed (after() repeats independently if this fails).
    await tenants.run(
      { organizationId: ORG_B, source: 'test_harness', userId: ADMIN_B },
      async (tx) => {
        await tx.organizations.update({
          where: { id: ORG_B },
          data: { logo_url: originalOrgBLogo, updated_at: new Date() },
        });
        await restoreSettings(tx, ORG_B, originalOrgBSettings);
      },
    );
  });

  it('7. spoofed X-Organization-Id / tenantClaim does not change tenant context', async () => {
    const { status, body } = await request('GET', '/api/v1/organizations/current', {
      auth: adminA(),
      spoofOrg: ORG_B,
    });
    assert.equal(status, 403, JSON.stringify(body));
  });

  it('8. disallowed fields and malformed settings are rejected', async () => {
    const statusPatch = await request('PATCH', '/api/v1/organizations/current', {
      auth: adminA(),
      body: { status: 'SUSPENDED' },
    });
    assert.equal(statusPatch.status, 400, JSON.stringify(statusPatch.body));

    const billing = await request('PATCH', '/api/v1/organizations/current', {
      auth: adminA(),
      body: { displayName: 'Ok', billingAccountId: 'x' },
    });
    assert.equal(billing.status, 400);

    const badColor = await request('PATCH', '/api/v1/organizations/branding', {
      auth: adminA(),
      body: { primaryColor: 'blue' },
    });
    assert.equal(badColor.status, 400);

    const customCss = await request('PATCH', '/api/v1/organizations/branding', {
      auth: adminA(),
      body: { primaryColor: '#ABCDEF', customCss: 'body{}' },
    });
    assert.equal(customCss.status, 400);
  });

  it('9. organization status and privileged fields cannot be changed', async () => {
    const before = await request('GET', '/api/v1/organizations/current', { auth: adminA() });
    const beforeStatus = (before.body.data as Record<string, unknown>).status;
    const rejected = await request('PATCH', '/api/v1/organizations/current', {
      auth: adminA(),
      body: {
        status: 'SUSPENDED',
        orgCode: 'HACKED',
        deletedAt: new Date().toISOString(),
      },
    });
    assert.equal(rejected.status, 400);
    const after = await request('GET', '/api/v1/organizations/current', { auth: adminA() });
    assert.equal((after.body.data as Record<string, unknown>).status, beforeStatus);
    assert.notEqual((after.body.data as Record<string, unknown>).orgCode, 'HACKED');
  });

  it('10. database/transaction failures fail closed (503)', async () => {
    const originalTx = prisma.$transaction.bind(prisma);
    (prisma as { $transaction: typeof prisma.$transaction }).$transaction = (async () => {
      throw new Error('p3-m1 simulated database failure');
    }) as typeof prisma.$transaction;
    try {
      const { status, body } = await request('GET', '/api/v1/organizations/current', {
        auth: adminA(),
      });
      // PermissionsGuard resolves first — also uses $transaction → 503
      assert.equal(status, 503, JSON.stringify(body));
      assert.notEqual(body.success, true);
    } finally {
      (prisma as { $transaction: typeof prisma.$transaction }).$transaction = originalTx;
    }
  });
});
