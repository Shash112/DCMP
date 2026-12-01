/**
 * B5 two-tenant isolation matrix against dcmp_b5_tenant_isolation.
 * Application role: dcmp_app (direct login). Fixtures provisioned separately.
 */
import assert from 'node:assert/strict';
import { describe, it, before, after } from 'node:test';
import { PrismaService } from '../prisma.service';
import { TenantTransactionService } from '../tenant-context/tenant-transaction.service';
import { trustedTenantFromTestHarness } from '../tenant-context/trusted-tenant-from-auth';
import { trustedTenantFromVerifiedAuth } from '../tenant-context/trusted-tenant-from-auth';

const ORG_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const USER_A = 'a1111111-1111-4111-8111-111111111111';
const USER_B = 'b2222222-2222-4222-8222-222222222222';
const LOC_A = 'a3333333-3333-4333-8333-333333333333';
const LOC_B = 'b4444444-4444-4444-8444-444444444444';

describe('B5 two-tenant isolation', () => {
  let prisma: PrismaService;
  let tenants: TenantTransactionService;

  before(async () => {
    assert.equal(process.env.NODE_ENV, 'test');
    const url = process.env.DATABASE_URL || '';
    assert.match(url, /dcmp_app/);
    assert.match(url, /dcmp_b5_tenant_isolation/);
    assert.doesNotMatch(url, /dcmp_validation|dcmp_full_schema_b2|dcmp_full_schema_validation/);

    prisma = new PrismaService();
    tenants = new TenantTransactionService(prisma);
    await prisma.onModuleInit();
  });

  after(async () => {
    if (prisma) await prisma.onModuleDestroy();
  });

  it('A1: authenticates as dcmp_app (current_user and session_user)', async () => {
    const id = await prisma.assertRuntimeIdentity();
    assert.equal(id.currentUser, 'dcmp_app');
    assert.equal(id.sessionUser, 'dcmp_app');
  });

  it('A2: Org A reads own location; not Org B', async () => {
    const ctx = trustedTenantFromTestHarness({ organizationId: ORG_A, userId: USER_A });
    const rows = await tenants.run(ctx, async (tx) =>
      tx.locations.findMany({ where: { deleted_at: null }, orderBy: { code: 'asc' } }),
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.id, LOC_A);
    assert.equal(rows[0]?.organization_id, ORG_A);
    const cross = await tenants.run(ctx, async (tx) =>
      tx.locations.findUnique({ where: { id: LOC_B } }),
    );
    assert.equal(cross, null);
  });

  it('B2: Org B reads own location; not Org A', async () => {
    const ctx = trustedTenantFromTestHarness({ organizationId: ORG_B, userId: USER_B });
    const rows = await tenants.run(ctx, async (tx) =>
      tx.locations.findMany({ where: { deleted_at: null } }),
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.id, LOC_B);
    const cross = await tenants.run(ctx, async (tx) =>
      tx.locations.findUnique({ where: { id: LOC_A } }),
    );
    assert.equal(cross, null);
  });

  it('C1: missing tenant GUC (root client) returns no tenant locations', async () => {
    const guc = await prisma.$queryRaw<Array<{ v: string | null }>>`
      SELECT NULLIF(current_setting('app.current_organization_id', true), '') AS v
    `;
    assert.equal(guc[0]?.v ?? '', '');
    const rows = await prisma.locations.findMany();
    assert.equal(rows.length, 0);
  });

  it('C2: malformed / untrusted tenant context rejected before SQL', async () => {
    await assert.rejects(
      () =>
        tenants.run(
          { organizationId: 'not-a-uuid', source: 'test_harness' },
          async (tx) => tx.locations.findMany(),
        ),
      /UUID/,
    );
  });

  it('D1: spoofed X-Organization-Id cannot override verified auth mapping', () => {
    assert.throws(
      () =>
        trustedTenantFromVerifiedAuth(
          {
            organizationId: ORG_A,
            userId: USER_A,
            source: 'access_token',
          },
          { tenantClaim: { claimedOrganizationId: ORG_B } },
        ),
      /does not match verified/,
    );
  });

  it('D2: body organization override cannot change verified tenant', () => {
    assert.throws(
      () =>
        trustedTenantFromVerifiedAuth(
          {
            organizationId: ORG_A,
            userId: USER_A,
            source: 'access_token',
          },
          { requestedOrganizationId: ORG_B },
        ),
      /does not match verified/,
    );
  });

  it('E1: direct RLS — Org A GUC cannot read Org B location', async () => {
    const ctx = trustedTenantFromTestHarness({ organizationId: ORG_A, userId: USER_A });
    const found = await tenants.run(ctx, async (tx) => {
      const guc = await tenants.readTenantGuc(tx);
      assert.equal(guc, ORG_A);
      return tx.locations.findMany({ where: { organization_id: ORG_B } });
    });
    assert.equal(found.length, 0);
  });

  it('E2: insert with mismatched organization_id is denied by RLS WITH CHECK', async () => {
    const ctx = trustedTenantFromTestHarness({ organizationId: ORG_A, userId: USER_A });
    await assert.rejects(
      () =>
        tenants.run(ctx, async (tx) =>
          tx.locations.create({
            data: {
              id: 'a5555555-5555-4555-8555-555555555555',
              organization_id: ORG_B,
              code: 'B5_SPOOF_INSERT',
              name: 'Should Fail',
            },
          }),
        ),
      /./,
    );
  });

  it('E3: update of other org location affects zero rows under RLS', async () => {
    const ctx = trustedTenantFromTestHarness({ organizationId: ORG_A, userId: USER_A });
    const result = await tenants.run(ctx, async (tx) =>
      tx.locations.updateMany({
        where: { id: LOC_B },
        data: { name: 'Hacked By A' },
      }),
    );
    assert.equal(result.count, 0);
    // Verify B row unchanged via Org B context
    const ctxB = trustedTenantFromTestHarness({ organizationId: ORG_B, userId: USER_B });
    const loc = await tenants.run(ctxB, async (tx) =>
      tx.locations.findUnique({ where: { id: LOC_B } }),
    );
    assert.equal(loc?.name, 'B5 Location B');
  });

  it('E4: delete of other org location affects zero rows under RLS', async () => {
    const ctx = trustedTenantFromTestHarness({ organizationId: ORG_A, userId: USER_A });
    const result = await tenants.run(ctx, async (tx) =>
      tx.locations.deleteMany({ where: { id: LOC_B } }),
    );
    assert.equal(result.count, 0);
  });

  it('E5: Org A can insert and read own location then soft-cleanup', async () => {
    const ctx = trustedTenantFromTestHarness({ organizationId: ORG_A, userId: USER_A });
    const newId = 'a6666666-6666-4666-8666-666666666666';
    await tenants.run(ctx, async (tx) => {
      await tx.locations.create({
        data: {
          id: newId,
          organization_id: ORG_A,
          code: 'B5_LOC_A_TMP',
          name: 'Temp A',
        },
      });
      const mine = await tx.locations.findUnique({ where: { id: newId } });
      assert.equal(mine?.organization_id, ORG_A);
      await tx.locations.delete({ where: { id: newId } });
    });
  });

  it('F1: concurrent Org A and Org B transactions remain isolated', async () => {
    const ctxA = trustedTenantFromTestHarness({ organizationId: ORG_A, userId: USER_A });
    const ctxB = trustedTenantFromTestHarness({ organizationId: ORG_B, userId: USER_B });
    const [a, b] = await Promise.all([
      tenants.run(ctxA, async (tx) => {
        const guc = await tenants.readTenantGuc(tx);
        const rows = await tx.locations.findMany();
        return { guc, ids: rows.map((r) => r.id).sort() };
      }),
      tenants.run(ctxB, async (tx) => {
        const guc = await tenants.readTenantGuc(tx);
        const rows = await tx.locations.findMany();
        return { guc, ids: rows.map((r) => r.id).sort() };
      }),
    ]);
    assert.equal(a.guc, ORG_A);
    assert.equal(b.guc, ORG_B);
    assert.deepEqual(a.ids, [LOC_A]);
    assert.deepEqual(b.ids, [LOC_B]);
  });

  it('F2: after concurrent work, root client has empty GUC and sees no locations', async () => {
    const guc = await prisma.$queryRaw<Array<{ v: string | null }>>`
      SELECT NULLIF(current_setting('app.current_organization_id', true), '') AS v
    `;
    assert.equal(guc[0]?.v ?? '', '');
    assert.equal((await prisma.locations.findMany()).length, 0);
  });

  it('F3: rollback does not leak GUC or persist failed insert', async () => {
    const ctx = trustedTenantFromTestHarness({ organizationId: ORG_A, userId: USER_A });
    const failId = 'a7777777-7777-4777-8777-777777777777';
    await assert.rejects(
      () =>
        tenants.run(ctx, async (tx) => {
          await tx.locations.create({
            data: {
              id: failId,
              organization_id: ORG_A,
              code: 'B5_ROLLBACK',
              name: 'Rollback Me',
            },
          });
          throw new Error('forced_b5_rollback');
        }),
      /forced_b5_rollback/,
    );
    const guc = await prisma.$queryRaw<Array<{ v: string | null }>>`
      SELECT NULLIF(current_setting('app.current_organization_id', true), '') AS v
    `;
    assert.equal(guc[0]?.v ?? '', '');
    const still = await tenants.run(ctx, async (tx) =>
      tx.locations.findUnique({ where: { id: failId } }),
    );
    assert.equal(still, null);
  });
});
