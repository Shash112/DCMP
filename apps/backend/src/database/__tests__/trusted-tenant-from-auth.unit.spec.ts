import assert from 'node:assert/strict';
import { describe, it, before, after } from 'node:test';
import type { VerifiedAuthContext } from '../../common/middleware/tenant.middleware';
import {
  trustedTenantFromTestHarness,
  trustedTenantFromVerifiedAuth,
} from '../tenant-context/trusted-tenant-from-auth';

const ORG_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const USER_A = '11111111-1111-4111-8111-111111111111';

const verifiedA: VerifiedAuthContext = {
  organizationId: ORG_A,
  userId: USER_A,
  sessionId: '22222222-2222-4222-8222-222222222222',
  source: 'access_token',
};

describe('trustedTenantFromVerifiedAuth (B5)', () => {
  it('maps verified auth to TrustedTenantContext with source verified_auth', () => {
    const ctx = trustedTenantFromVerifiedAuth(verifiedA);
    assert.equal(ctx.organizationId, ORG_A);
    assert.equal(ctx.userId, USER_A);
    assert.equal(ctx.source, 'verified_auth');
  });

  it('rejects missing verified auth', () => {
    assert.throws(() => trustedTenantFromVerifiedAuth(undefined), /required/);
  });

  it('fails closed when X-Organization-Id spoofs another org', () => {
    assert.throws(
      () =>
        trustedTenantFromVerifiedAuth(verifiedA, {
          tenantClaim: { claimedOrganizationId: ORG_B },
        }),
      /does not match verified/,
    );
  });

  it('allows matching claimed org (no override)', () => {
    const ctx = trustedTenantFromVerifiedAuth(verifiedA, {
      tenantClaim: { claimedOrganizationId: ORG_A, claimedTenantSlug: 'acme' },
    });
    assert.equal(ctx.organizationId, ORG_A);
    assert.equal(ctx.source, 'verified_auth');
  });

  it('fails closed on body/query organization override', () => {
    assert.throws(
      () =>
        trustedTenantFromVerifiedAuth(verifiedA, {
          requestedOrganizationId: ORG_B,
        }),
      /does not match verified/,
    );
  });

  it('ignores tenant slug alone (no org id claim)', () => {
    const ctx = trustedTenantFromVerifiedAuth(verifiedA, {
      tenantClaim: { claimedTenantSlug: 'other-tenant' },
    });
    assert.equal(ctx.organizationId, ORG_A);
  });
});

describe('trustedTenantFromTestHarness (B5)', () => {
  let prevNodeEnv: string | undefined;

  before(() => {
    prevNodeEnv = process.env.NODE_ENV;
  });

  after(() => {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
  });

  it('allows test_harness when NODE_ENV=test', () => {
    process.env.NODE_ENV = 'test';
    const ctx = trustedTenantFromTestHarness({ organizationId: ORG_A, userId: USER_A });
    assert.equal(ctx.source, 'test_harness');
    assert.equal(ctx.organizationId, ORG_A);
  });

  it('forbids test_harness outside NODE_ENV=test even if override env is set', () => {
    process.env.NODE_ENV = 'production';
    process.env.DCMP_ALLOW_TEST_HARNESS_TENANT = 'true';
    assert.throws(
      () => trustedTenantFromTestHarness({ organizationId: ORG_A }),
      /forbidden outside NODE_ENV=test/,
    );
    delete process.env.DCMP_ALLOW_TEST_HARNESS_TENANT;
  });
});
