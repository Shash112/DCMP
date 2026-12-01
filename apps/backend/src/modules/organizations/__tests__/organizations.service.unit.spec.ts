/**
 * P3-M1 OrganizationsService unit tests — no PostgreSQL.
 * Run: node --import tsx --test src/modules/organizations/__tests__/organizations.service.unit.spec.ts
 */
import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import { OrganizationsService } from '../organizations.service';
import { OrganizationsHttpException } from '../organizations.errors';
import { AuthAuditService } from '../../auth/audit/auth-audit.service';
import type { TenantTransactionService, TrustedTenantContext } from '../../../database';

const ORG = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER = 'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001';

function tenant(): TrustedTenantContext {
  process.env.NODE_ENV = 'test';
  return {
    organizationId: ORG,
    source: 'test_harness',
    userId: USER,
  };
}

describe('OrganizationsService (unit)', () => {
  it('getCurrent maps approved profile fields only', async () => {
    const findFirst = mock.fn(async () => ({
      id: ORG,
      org_code: 'ORG-A',
      display_name: 'Org A',
      timezone: 'UTC',
      locale: 'en-US',
      status: 'ACTIVE',
    }));
    const run = mock.fn(async (_t: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
      fn({ organizations: { findFirst } }),
    );
    const audit = new AuthAuditService();
    const svc = new OrganizationsService(
      { run } as unknown as TenantTransactionService,
      audit,
    );
    const result = await svc.getCurrent(tenant());
    assert.deepEqual(result, {
      id: ORG,
      orgCode: 'ORG-A',
      displayName: 'Org A',
      timezone: 'UTC',
      locale: 'en-US',
      status: 'ACTIVE',
    });
    assert.deepEqual(Object.keys(result).sort(), [
      'displayName',
      'id',
      'locale',
      'orgCode',
      'status',
      'timezone',
    ]);
  });

  it('patchCurrent rejects status and unknown fields', async () => {
    const svc = new OrganizationsService(
      { run: mock.fn() } as unknown as TenantTransactionService,
      new AuthAuditService(),
    );
    await assert.rejects(
      () => svc.patchCurrent(tenant(), { displayName: 'X', status: 'SUSPENDED' }),
      (err: unknown) => {
        assert.ok(err instanceof OrganizationsHttpException);
        assert.equal(err.getStatus(), 400);
        return true;
      },
    );
  });

  it('patchCurrent updates allowlisted fields and audits', async () => {
    const update = mock.fn(async () => ({
      id: ORG,
      org_code: 'ORG-A',
      display_name: 'Renamed',
      timezone: 'America/New_York',
      locale: 'en-US',
      status: 'ACTIVE',
    }));
    const findFirst = mock.fn(async () => ({ id: ORG }));
    const run = mock.fn(async (_t: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
      fn({ organizations: { findFirst, update } }),
    );
    const audit = new AuthAuditService();
    const svc = new OrganizationsService(
      { run } as unknown as TenantTransactionService,
      audit,
    );
    const result = await svc.patchCurrent(tenant(), {
      displayName: 'Renamed',
      timezone: 'America/New_York',
    });
    assert.equal(result.displayName, 'Renamed');
    assert.equal(result.timezone, 'America/New_York');
    assert.equal(result.status, 'ACTIVE');
    const evt = audit.events.find((e) => e.category === 'ORG_PROFILE_UPDATE');
    assert.ok(evt);
    assert.equal(evt.organizationId, ORG);
    assert.equal(evt.actorId, USER);
  });

  it('getBranding merges logo_url column with settings.branding allowlist', async () => {
    const run = mock.fn(async (_t: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        organizations: {
          findFirst: async () => ({ id: ORG, logo_url: 'https://cdn.example/logo.png' }),
        },
        organization_settings: {
          findFirst: async () => ({
            settings: {
              branding: {
                primaryColor: '#0B5FFF',
                customCss: 'body{display:none}',
                extra: 'nope',
              },
              other: { nested: true },
            },
          }),
        },
      }),
    );
    const svc = new OrganizationsService(
      { run } as unknown as TenantTransactionService,
      new AuthAuditService(),
    );
    const branding = await svc.getBranding(tenant());
    assert.equal(branding.logoUrl, 'https://cdn.example/logo.png');
    assert.equal(branding.primaryColor, '#0B5FFF');
    assert.ok(!('customCss' in branding));
    assert.deepEqual(Object.keys(branding).sort(), [
      'accentColor',
      'faviconUrl',
      'logoUrl',
      'primaryColor',
      'secondaryColor',
      'supportEmail',
    ]);
  });

  it('patchBranding rejects unrestricted JSON and customCss', async () => {
    const svc = new OrganizationsService(
      { run: mock.fn() } as unknown as TenantTransactionService,
      new AuthAuditService(),
    );
    await assert.rejects(
      () => svc.patchBranding(tenant(), { primaryColor: '#FFFFFF', customCss: 'x' }),
      (err: unknown) => err instanceof OrganizationsHttpException,
    );
    await assert.rejects(
      () => svc.patchBranding(tenant(), { branding: { primaryColor: '#FFFFFF' } }),
      (err: unknown) => err instanceof OrganizationsHttpException,
    );
  });

  it('patchBranding updates allowlisted fields, preserves sibling settings, stores logo on column, audits', async () => {
    let storedLogo: string | null = 'https://cdn.example/old-logo.png';
    let storedSettings: Record<string, unknown> = {
      other: { nested: true, keep: 'me' },
      branding: {
        primaryColor: '#111111',
        secondaryColor: '#222222',
        logoUrl: 'https://cdn.example/should-be-stripped.png',
      },
    };
    let orgUpdateData: Record<string, unknown> | undefined;
    let settingsUpdateData: Record<string, unknown> | undefined;

    const run = mock.fn(async (_t: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        organizations: {
          findFirst: async () => ({ id: ORG, logo_url: storedLogo }),
          update: async (args: { data: { logo_url?: string | null } }) => {
            orgUpdateData = args.data as Record<string, unknown>;
            if ('logo_url' in args.data) {
              storedLogo = args.data.logo_url ?? null;
            }
            return { id: ORG };
          },
        },
        organization_settings: {
          findFirst: async () => ({
            id: 'settings-1',
            settings: structuredClone(storedSettings),
          }),
          update: async (args: { data: { settings: Record<string, unknown> } }) => {
            settingsUpdateData = args.data as Record<string, unknown>;
            storedSettings = structuredClone(args.data.settings);
            return { id: 'settings-1' };
          },
          create: async () => {
            throw new Error('create should not run when settings row exists');
          },
        },
      }),
    );

    const audit = new AuthAuditService();
    const svc = new OrganizationsService(
      { run } as unknown as TenantTransactionService,
      audit,
    );
    const result = await svc.patchBranding(tenant(), {
      primaryColor: '#0B5FFF',
      logoUrl: 'https://cdn.example/new-logo.png',
      supportEmail: 'brand@example.test',
    });

    assert.equal(result.primaryColor, '#0B5FFF');
    assert.equal(result.logoUrl, 'https://cdn.example/new-logo.png');
    assert.equal(result.supportEmail, 'brand@example.test');
    assert.equal(result.secondaryColor, '#222222');

    assert.ok(orgUpdateData);
    assert.equal(orgUpdateData.logo_url, 'https://cdn.example/new-logo.png');
    assert.equal(storedLogo, 'https://cdn.example/new-logo.png');

    assert.ok(settingsUpdateData);
    const written = settingsUpdateData.settings as Record<string, unknown>;
    assert.deepEqual(written.other, { nested: true, keep: 'me' });
    const branding = written.branding as Record<string, unknown>;
    assert.equal(branding.primaryColor, '#0B5FFF');
    assert.equal(branding.supportEmail, 'brand@example.test');
    assert.equal(branding.secondaryColor, '#222222');
    assert.ok(!('logoUrl' in branding));

    const evt = audit.events.find((e) => e.category === 'ORG_BRANDING_UPDATE');
    assert.ok(evt);
    assert.equal(evt.organizationId, ORG);
    assert.equal(evt.actorId, USER);
    assert.match(evt.detail, /logoUrl/);
    assert.match(evt.detail, /primaryColor/);
  });

  it('audit sink failure after commit does not fail successful patchCurrent', async () => {
    const update = mock.fn(async () => ({
      id: ORG,
      org_code: 'ORG-A',
      display_name: 'Still Saved',
      timezone: 'UTC',
      locale: 'en-US',
      status: 'ACTIVE',
    }));
    const findFirst = mock.fn(async () => ({ id: ORG }));
    const run = mock.fn(async (_t: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
      fn({ organizations: { findFirst, update } }),
    );
    const audit = new AuthAuditService();
    audit.record = (() => {
      throw new Error('audit sink unavailable');
    }) as AuthAuditService['record'];

    const svc = new OrganizationsService(
      { run } as unknown as TenantTransactionService,
      audit,
    );
    const result = await svc.patchCurrent(tenant(), { displayName: 'Still Saved' });
    assert.equal(result.displayName, 'Still Saved');
    assert.equal(result.status, 'ACTIVE');
    assert.equal(run.mock.callCount(), 1);
    assert.equal(update.mock.callCount(), 1);
  });

  it('maps database failures to 503', async () => {
    const run = mock.fn(async () => {
      throw new Error('boom');
    });
    const svc = new OrganizationsService(
      { run } as unknown as TenantTransactionService,
      new AuthAuditService(),
    );
    await assert.rejects(
      () => svc.getCurrent(tenant()),
      (err: unknown) => {
        assert.ok(err instanceof OrganizationsHttpException);
        assert.equal(err.getStatus(), 503);
        return true;
      },
    );
  });
});
