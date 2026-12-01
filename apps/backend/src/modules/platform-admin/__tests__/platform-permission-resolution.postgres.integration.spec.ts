/**
 * C2.2-S5-A read-only PostgreSQL verification against dcmp_c2_rbac as dcmp_app.
 *
 * Intentionally does NOT claim live allow-path proof:
 * - dcmp_app has no SELECT grants on platform_* tables (C2.1a/C2.1b posture; D-C22-S5-04 forbids grant expansion).
 * - No platform-admin fixtures were authorized for creation.
 *
 * Run:
 *   node --import ./src/modules/roles/__tests__/set-c22-rbac-env.ts --import tsx --test \
 *     src/modules/platform-admin/__tests__/platform-permission-resolution.postgres.integration.spec.ts
 */
import assert from 'node:assert/strict';
import { describe, it, before, after } from 'node:test';
import { PrismaService } from '../../../database/prisma.service';
import { PlatformPermissionResolutionService } from '../platform-permission-resolution.service';
import { PlatformPermissionResolutionException } from '../platform-permission-resolution.errors';

const UNKNOWN_ADMIN = 'c22fffff-ffff-4fff-8fff-ffffffffffff';

describe('C2.2-S5-A platform permission resolution (postgres)', () => {
  let prisma: PrismaService;
  let resolver: PlatformPermissionResolutionService;

  before(async () => {
    assert.equal(process.env.NODE_ENV, 'test');
    assert.equal(process.env.DCMP_PRISMA_RUNTIME, 'true');
    const url = process.env.DATABASE_URL || '';
    assert.match(url, /dcmp_app/);
    assert.match(url, /dcmp_c2_rbac/);
    assert.doesNotMatch(
      url,
      /dcmp_validation|dcmp_full_schema_b2|dcmp_b5_tenant_isolation|dcmp_c11_password_recovery|dcmp_ci_placeholder/,
    );

    prisma = new PrismaService();
    resolver = new PlatformPermissionResolutionService(prisma);
    await prisma.onModuleInit();
  });

  after(async () => {
    if (prisma) await prisma.onModuleDestroy();
  });

  it('authenticates as dcmp_app', async () => {
    const id = await prisma.assertRuntimeIdentity();
    assert.equal(id.currentUser, 'dcmp_app');
    assert.equal(id.sessionUser, 'dcmp_app');
  });

  it('dcmp_app lacks SELECT on platform RBAC tables (fail-closed privilege posture)', async () => {
    const rows = await prisma.$queryRaw<
      Array<{
        platform_admins: boolean;
        platform_roles: boolean;
        platform_permissions: boolean;
        platform_role_permissions: boolean;
        platform_admin_role_assignments: boolean;
      }>
    >`
      SELECT
        has_table_privilege('dcmp_app', 'public.platform_admins', 'SELECT') AS platform_admins,
        has_table_privilege('dcmp_app', 'public.platform_roles', 'SELECT') AS platform_roles,
        has_table_privilege('dcmp_app', 'public.platform_permissions', 'SELECT') AS platform_permissions,
        has_table_privilege('dcmp_app', 'public.platform_role_permissions', 'SELECT') AS platform_role_permissions,
        has_table_privilege('dcmp_app', 'public.platform_admin_role_assignments', 'SELECT') AS platform_admin_role_assignments
    `;
    const row = rows[0];
    assert.ok(row);
    assert.equal(row.platform_admins, false);
    assert.equal(row.platform_roles, false);
    assert.equal(row.platform_permissions, false);
    assert.equal(row.platform_role_permissions, false);
    assert.equal(row.platform_admin_role_assignments, false);
  });

  it('rejects invalid admin id without opening a successful resolution', async () => {
    await assert.rejects(
      () => resolver.resolveEffectivePlatformPermissions({ adminId: 'bad' }),
      (err: unknown) =>
        err instanceof PlatformPermissionResolutionException &&
        err.resolutionCode === 'INVALID_ADMIN',
    );
  });

  it('live resolve fails closed (DATABASE_FAILURE) under dcmp_app platform_* deny', async () => {
    // Without SELECT grants, Prisma cannot distinguish missing vs inactive admin.
    // Fail-closed DATABASE_FAILURE is required; empty allow is forbidden.
    await assert.rejects(
      () =>
        resolver.resolveEffectivePlatformPermissions({ adminId: UNKNOWN_ADMIN }),
      (err: unknown) =>
        err instanceof PlatformPermissionResolutionException &&
        err.resolutionCode === 'DATABASE_FAILURE' &&
        err.getStatus() === 503,
    );
  });

  it('does not mutate customer role graph counts (read-only session)', async () => {
    const before = await prisma.$queryRaw<Array<{ c: bigint }>>`
      SELECT COUNT(*)::bigint AS c FROM public.user_roles
    `;
    await assert.rejects(() =>
      resolver.resolveEffectivePlatformPermissions({ adminId: UNKNOWN_ADMIN }),
    );
    const after = await prisma.$queryRaw<Array<{ c: bigint }>>`
      SELECT COUNT(*)::bigint AS c FROM public.user_roles
    `;
    assert.equal(String(after[0]?.c), String(before[0]?.c));
  });

  it('documents absence of live allow-path proof (no platform-admin fixtures / no grants)', async () => {
    // Explicit limitation marker for the execution report — not an allow-path claim.
    assert.ok(
      true,
      'S5-A postgres suite verifies privilege deny + fail-closed only; unit tests cover allow-path logic',
    );
  });
});
