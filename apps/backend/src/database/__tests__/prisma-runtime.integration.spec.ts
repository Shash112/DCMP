import assert from 'node:assert/strict';
import { describe, it, before, after } from 'node:test';
import { PrismaService } from '../prisma.service';
import { TenantTransactionService } from '../tenant-context/tenant-transaction.service';

const ORG_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

/**
 * Requires local PG 16 validation instance + dcmp_full_schema_b2 + dcmp_app login.
 * Does not seed organizations. Does not mutate business data beyond read/GUC probes.
 */
describe('Prisma runtime integration (B4)', () => {
  let prisma: PrismaService;
  let tenants: TenantTransactionService;

  before(async () => {
    const url = process.env.DATABASE_URL;
    assert.ok(url, 'DATABASE_URL required');
    assert.match(url, /dcmp_app/, 'DATABASE_URL must use dcmp_app');
    assert.match(url, /dcmp_full_schema_b2/, 'Expected dcmp_full_schema_b2 target');

    // Manual wiring avoids Nest metadata issues with PrismaClient subclasses in tests.
    prisma = new PrismaService();
    tenants = new TenantTransactionService(prisma);
    await prisma.onModuleInit();
  });

  after(async () => {
    if (prisma) await prisma.onModuleDestroy();
  });

  it('authenticates directly as dcmp_app (current_user and session_user)', async () => {
    const id = await prisma.assertRuntimeIdentity();
    assert.equal(id.currentUser, 'dcmp_app');
    assert.equal(id.sessionUser, 'dcmp_app');
  });

  it('sets tenant GUC transaction-locally on the same tx client', async () => {
    const inside = await tenants.run(
      { organizationId: ORG_A, source: 'test_harness' },
      async (tx) => {
        const guc = await tenants.readTenantGuc(tx);
        // Representative tenant-owned read through the same client (empty table OK)
        const count = await tx.users.count();
        return { guc, count };
      },
    );
    assert.equal(inside.guc, ORG_A);
    assert.equal(typeof inside.count, 'number');
  });

  it('does not leave tenant GUC on the pooled connection after commit', async () => {
    await tenants.run({ organizationId: ORG_A, source: 'test_harness' }, async (tx) => {
      assert.equal(await tenants.readTenantGuc(tx), ORG_A);
      return true;
    });
    const rows = await prisma.$queryRaw<Array<{ v: string | null }>>`
      SELECT NULLIF(current_setting('app.current_organization_id', true), '') AS v
    `;
    assert.equal(rows[0]?.v ?? '', '');
  });

  it('does not leak GUC across sequential tenant transactions', async () => {
    await tenants.run({ organizationId: ORG_A, source: 'test_harness' }, async (tx) => {
      assert.equal(await tenants.readTenantGuc(tx), ORG_A);
    });
    await tenants.run({ organizationId: ORG_B, source: 'test_harness' }, async (tx) => {
      assert.equal(await tenants.readTenantGuc(tx), ORG_B);
    });
    const rows = await prisma.$queryRaw<Array<{ v: string | null }>>`
      SELECT NULLIF(current_setting('app.current_organization_id', true), '') AS v
    `;
    assert.equal(rows[0]?.v ?? '', '');
  });

  it('clears GUC after rollback (callback error)', async () => {
    await assert.rejects(
      () =>
        tenants.run({ organizationId: ORG_A, source: 'test_harness' }, async (tx) => {
          assert.equal(await tenants.readTenantGuc(tx), ORG_A);
          throw new Error('forced_rollback');
        }),
      /forced_rollback/,
    );
    const rows = await prisma.$queryRaw<Array<{ v: string | null }>>`
      SELECT NULLIF(current_setting('app.current_organization_id', true), '') AS v
    `;
    assert.equal(rows[0]?.v ?? '', '');
  });
});
