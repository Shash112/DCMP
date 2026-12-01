/**
 * C2.2-S3 RolesService unit tests — no PostgreSQL.
 * Run: node --import tsx --test src/modules/roles/__tests__/roles.service.unit.spec.ts
 */
import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import { RolesService } from '../roles.service';
import type { TenantTransactionService, TrustedTenantContext } from '../../../database';

const ORG = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function makeTenants(rows: Array<{ id: string; name: string; description: string | null }>) {
  const findMany = mock.fn(
    async (args: { where?: { organization_id?: string }; orderBy?: unknown; select?: unknown }) => {
      assert.equal(args.where?.organization_id, ORG);
      assert.deepEqual(args.orderBy, { name: 'asc' });
      assert.deepEqual(args.select, { id: true, name: true, description: true });
      return rows;
    },
  );
  const run = mock.fn(
    async (_tenant: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
      fn({ roles: { findMany } }),
  );
  return {
    tenants: { run } as unknown as TenantTransactionService,
    findMany,
    run,
  };
}

describe('RolesService (unit)', () => {
  it('lists only approved DTO fields sorted by name', async () => {
    const { tenants, run } = makeTenants([
      { id: 'r1', name: 'EMPLOYEE', description: null },
      { id: 'r2', name: 'ORG_ADMIN', description: 'Organization administrator' },
    ]);
    const svc = new RolesService(tenants);
    const tenant: TrustedTenantContext = {
      organizationId: ORG,
      source: 'test_harness',
      userId: 'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001',
    };
    process.env.NODE_ENV = 'test';
    const result = await svc.listRolesForTenant(tenant);
    assert.equal(run.mock.callCount(), 1);
    assert.deepEqual(result, [
      { id: 'r1', name: 'EMPLOYEE', description: null },
      { id: 'r2', name: 'ORG_ADMIN', description: 'Organization administrator' },
    ]);
    for (const row of result) {
      assert.deepEqual(Object.keys(row).sort(), ['description', 'id', 'name']);
    }
  });

  it('maps undefined description to null', async () => {
    const findMany = mock.fn(async () => [{ id: 'r1', name: 'ORG_OWNER', description: undefined }]);
    const tenants = {
      run: async (_t: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
        fn({ roles: { findMany } }),
    } as unknown as TenantTransactionService;
    process.env.NODE_ENV = 'test';
    const svc = new RolesService(tenants);
    const result = await svc.listRolesForTenant({
      organizationId: ORG,
      source: 'test_harness',
    });
    assert.equal(result[0].description, null);
  });
});
