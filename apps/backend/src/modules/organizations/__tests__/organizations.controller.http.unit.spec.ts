/**
 * P3-M1 organizations Nest HTTP wiring — mocked PermissionsGuard resolution + service.
 * No PostgreSQL. Distinguishes from live RLS evidence in the postgres suite.
 *
 * Run:
 *   node --import tsx --test src/modules/organizations/__tests__/organizations.controller.http.unit.spec.ts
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
import { OrganizationsController } from '../organizations.controller';
import { OrganizationsService } from '../organizations.service';
import { OrganizationsErrors } from '../organizations.errors';
import type { VerifiedAuthContext } from '../../../common/middleware/tenant.middleware';
import type { TrustedTenantContext } from '../../../database';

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
    req.requestId = req.requestId || 'p3-m1-http-unit';
    return true;
  }
}

describe('Organizations controller (HTTP unit / mocked)', () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let baseUrl: string;
  let audit: AuthAuditService;
  let permissionKeys: string[];

  const profile = {
    id: ORG_A,
    orgCode: 'ORG-A',
    displayName: 'Org A',
    timezone: 'UTC',
    locale: 'en-US',
    status: 'ACTIVE',
  };

  before(async () => {
    process.env.NODE_ENV = 'test';
    permissionKeys = [
      PermissionKey.CUSTOMER_SETTINGS_READ,
      PermissionKey.CUSTOMER_SETTINGS_UPDATE,
    ];
    audit = new AuthAuditService();

    const resolver = {
      resolveEffectivePermissionKeys: async (input: {
        tenant: TrustedTenantContext;
        userId: string;
      }) => {
        assert.equal(input.tenant.organizationId, ORG_A);
        if (input.userId === EMPLOYEE_A) {
          return [] as string[];
        }
        return permissionKeys;
      },
    };

    const orgsService = {
      getCurrent: mock.fn(async (tenant: TrustedTenantContext) => {
        assert.equal(tenant.organizationId, ORG_A);
        return { ...profile };
      }),
      getBranding: mock.fn(async () => ({
        primaryColor: null,
        secondaryColor: null,
        accentColor: null,
        logoUrl: null,
        faviconUrl: null,
        supportEmail: null,
      })),
      patchCurrent: mock.fn(async (tenant: TrustedTenantContext, body: unknown) => {
        const { PatchOrganizationCurrentSchema } = await import('@dcmp/validation-schemas');
        const parsed = PatchOrganizationCurrentSchema.safeParse(body ?? {});
        if (!parsed.success) {
          throw OrganizationsErrors.validation('Invalid organization profile update');
        }
        assert.equal(tenant.organizationId, ORG_A);
        return {
          ...profile,
          displayName: parsed.data.displayName ?? profile.displayName,
          timezone: parsed.data.timezone ?? profile.timezone,
          locale: parsed.data.locale ?? profile.locale,
        };
      }),
      patchBranding: mock.fn(async (tenant: TrustedTenantContext, body: unknown) => {
        const { PatchOrganizationBrandingSchema } = await import('@dcmp/validation-schemas');
        const parsed = PatchOrganizationBrandingSchema.safeParse(body ?? {});
        if (!parsed.success) {
          throw OrganizationsErrors.validation('Invalid organization branding update');
        }
        assert.equal(tenant.organizationId, ORG_A);
        return {
          primaryColor: parsed.data.primaryColor ?? null,
          secondaryColor: parsed.data.secondaryColor ?? null,
          accentColor: parsed.data.accentColor ?? null,
          logoUrl: parsed.data.logoUrl ?? null,
          faviconUrl: parsed.data.faviconUrl ?? null,
          supportEmail: parsed.data.supportEmail ?? null,
        };
      }),
    };

    const reflector = new Reflector();
    const permissionsGuard = new PermissionsGuard(
      reflector,
      resolver as unknown as CustomerPermissionResolutionService,
      audit,
    );

    const moduleRef = await Test.createTestingModule({
      controllers: [OrganizationsController],
      providers: [
        { provide: OrganizationsService, useValue: orgsService },
        {
          provide: CustomerPermissionResolutionService,
          useValue: resolver,
        },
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
        [HTTP_HEADERS.REQUEST_ID]: 'p3-m1-http-unit',
        ...(opts?.body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: opts?.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  }

  it('authorized read current succeeds', async () => {
    const { status, body } = await request('GET', '/api/v1/organizations/current', {
      auth: { organizationId: ORG_A, userId: ADMIN_A, source: 'access_token' },
    });
    assert.equal(status, 200);
    assert.equal((body.data as Record<string, unknown>).id, ORG_A);
  });

  it('authorized patch current allowlist succeeds', async () => {
    const { status, body } = await request('PATCH', '/api/v1/organizations/current', {
      auth: { organizationId: ORG_A, userId: ADMIN_A, source: 'access_token' },
      body: { displayName: 'Renamed Org' },
    });
    assert.equal(status, 200, JSON.stringify(body));
    assert.equal((body.data as Record<string, unknown>).displayName, 'Renamed Org');
  });

  it('missing auth → 401', async () => {
    const { status, body } = await request('GET', '/api/v1/organizations/current', {
      auth: null,
    });
    assert.equal(status, 401);
    assert.equal((body.error as Record<string, unknown>).code, ERROR_CODES.UNAUTHENTICATED);
  });

  it('missing permission → 403', async () => {
    const { status, body } = await request('GET', '/api/v1/organizations/current', {
      auth: { organizationId: ORG_A, userId: EMPLOYEE_A, source: 'access_token' },
    });
    assert.equal(status, 403);
    assert.equal((body.error as Record<string, unknown>).code, ERROR_CODES.PERMISSION_DENIED);
  });

  it('spoofed tenant claim → 403', async () => {
    const { status } = await request('GET', '/api/v1/organizations/current', {
      auth: { organizationId: ORG_A, userId: ADMIN_A, source: 'access_token' },
      spoofOrg: ORG_B,
    });
    assert.equal(status, 403);
  });

  it('disallowed status field → 400', async () => {
    const { status } = await request('PATCH', '/api/v1/organizations/current', {
      auth: { organizationId: ORG_A, userId: ADMIN_A, source: 'access_token' },
      body: { status: 'SUSPENDED' },
    });
    assert.equal(status, 400);
  });

  it('disallowed branding customCss → 400', async () => {
    const { status } = await request('PATCH', '/api/v1/organizations/branding', {
      auth: { organizationId: ORG_A, userId: ADMIN_A, source: 'access_token' },
      body: { primaryColor: '#FFFFFF', customCss: 'x' },
    });
    assert.equal(status, 400);
  });
});
