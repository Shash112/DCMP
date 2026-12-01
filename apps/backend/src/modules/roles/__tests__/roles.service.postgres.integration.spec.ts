/**
 * C2.2-S3 RolesService postgres integration against dcmp_c2_rbac.
 *
 * Run:
 *   node --import ./src/modules/roles/__tests__/set-c22-rbac-env.ts --import tsx --test \
 *     src/modules/roles/__tests__/roles.service.postgres.integration.spec.ts
 */
import assert from 'node:assert/strict';
import { describe, it, before, after } from 'node:test';
import { PrismaService } from '../../../database/prisma.service';
import { TenantTransactionService } from '../../../database/tenant-context/tenant-transaction.service';
import { trustedTenantFromTestHarness } from '../../../database/tenant-context/trusted-tenant-from-auth';
import { RolesService } from '../roles.service';

const ORG_A = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ADMIN_A = 'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001';
const ADMIN_B = 'c22b0001-bbbb-4bbb-8bbb-bbbbbbbb0001';

describe('RolesService (postgres integration)', () => {
  let prisma: PrismaService;
  let svc: RolesService;

  before(async () => {
    assert.equal(process.env.NODE_ENV, 'test');
    assert.equal(process.env.DCMP_PRISMA_RUNTIME, 'true');
    const url = process.env.DATABASE_URL || '';
    assert.match(url, /dcmp_app/);
    assert.match(url, /dcmp_c2_rbac/);

    prisma = new PrismaService();
    const tenants = new TenantTransactionService(prisma);
    svc = new RolesService(tenants);
    await prisma.onModuleInit();
  });

  after(async () => {
    if (prisma) await prisma.onModuleDestroy();
  });

  it('Org A list contains only Org A roles, sorted by name, approved fields only', async () => {
    const tenant = trustedTenantFromTestHarness({
      organizationId: ORG_A,
      userId: ADMIN_A,
    });
    const roles = await svc.listRolesForTenant(tenant);
    assert.ok(roles.length >= 1);
    const names = roles.map((r) => r.name);
    assert.deepEqual(names, [...names].sort());
    for (const role of roles) {
      assert.deepEqual(Object.keys(role).sort(), ['description', 'id', 'name']);
      assert.match(role.id, /^[0-9a-f-]{36}$/i);
      assert.equal(typeof role.name, 'string');
      assert.ok(role.description === null || typeof role.description === 'string');
    }

    const orgB = await svc.listRolesForTenant(
      trustedTenantFromTestHarness({ organizationId: ORG_B, userId: ADMIN_B }),
    );
    const orgAIds = new Set(roles.map((r) => r.id));
    const orgBIds = new Set(orgB.map((r) => r.id));
    for (const id of orgAIds) {
      assert.equal(orgBIds.has(id), false);
    }
  });

  it('Org B list contains only Org B roles', async () => {
    const roles = await svc.listRolesForTenant(
      trustedTenantFromTestHarness({ organizationId: ORG_B, userId: ADMIN_B }),
    );
    assert.ok(roles.length >= 1);
    const names = roles.map((r) => r.name);
    assert.deepEqual(names, [...names].sort());
  });
});
