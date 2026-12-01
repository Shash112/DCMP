import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  assertTrustedTenantContext,
  type TrustedTenantContext,
} from '../tenant-context/tenant-context.types';

const ORG = '11111111-1111-4111-8111-111111111111';

describe('TrustedTenantContext (B4)', () => {
  it('accepts verified_auth and test_harness with UUID', () => {
    for (const source of ['verified_auth', 'test_harness'] as const) {
      const ctx: TrustedTenantContext = { organizationId: ORG, source };
      assert.doesNotThrow(() => assertTrustedTenantContext(ctx));
    }
  });

  it('rejects missing or invalid organization UUID', () => {
    assert.throws(
      () => assertTrustedTenantContext({ organizationId: '', source: 'test_harness' }),
      /required|UUID/,
    );
    assert.throws(
      () =>
        assertTrustedTenantContext({
          organizationId: 'not-a-uuid',
          source: 'test_harness',
        }),
      /UUID/,
    );
  });

  it('rejects untrusted sources (header spoof simulation)', () => {
    assert.throws(
      () =>
        assertTrustedTenantContext({
          organizationId: ORG,
          source: 'x-organization-id' as TrustedTenantContext['source'],
        }),
      /Untrusted/,
    );
  });
});
