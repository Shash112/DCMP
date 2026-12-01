/**
 * C2.2-S5-A unit tests — no PostgreSQL.
 * Run: node --import tsx --test src/modules/platform-admin/__tests__/platform-permission-resolution.unit.spec.ts
 */
import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import type { PrismaService } from '../../../database/prisma.service';
import { PlatformPermissionResolutionService } from '../platform-permission-resolution.service';
import {
  PlatformPermissionResolutionErrors,
  PlatformPermissionResolutionException,
} from '../platform-permission-resolution.errors';

const ADMIN = 'c22f0001-aaaa-4aaa-8aaa-aaaaaaaa0001';

function assignmentRows(
  entries: Array<{ roleName: string; keys: string[] }>,
) {
  return entries.map(({ roleName, keys }) => ({
    platform_roles: {
      name: roleName,
      platform_role_permissions: keys.map((key) => ({
        platform_permissions: { key },
      })),
    },
  }));
}

function mockPrisma(handlers: {
  findAdmin?: () => Promise<{ id: string; is_active: boolean } | null>;
  findAssignments?: () => Promise<ReturnType<typeof assignmentRows>>;
  transactionImpl?: PrismaService['$transaction'];
}) {
  const tx = {
    platform_admins: {
      findFirst: mock.fn(async () =>
        handlers.findAdmin
          ? handlers.findAdmin()
          : { id: ADMIN, is_active: true },
      ),
    },
    platform_admin_role_assignments: {
      findMany: mock.fn(async () =>
        handlers.findAssignments
          ? handlers.findAssignments()
          : assignmentRows([
              {
                roleName: 'PLATFORM_OPS_ADMIN',
                keys: ['platform.dashboard.read', 'platform.organizations.read'],
              },
            ]),
      ),
    },
  };

  const $transaction =
    handlers.transactionImpl ||
    (async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx));

  const prisma = {
    $transaction: mock.fn($transaction),
  } as unknown as PrismaService;

  return { prisma, tx };
}

describe('PlatformPermissionResolutionService (unit)', () => {
  describe('admin id validation', () => {
    it('rejects missing admin id', async () => {
      const { prisma } = mockPrisma({});
      const svc = new PlatformPermissionResolutionService(prisma);
      await assert.rejects(
        () => svc.resolveEffectivePlatformPermissions({ adminId: '' }),
        (err: unknown) =>
          err instanceof PlatformPermissionResolutionException &&
          err.resolutionCode === 'MISSING_ADMIN',
      );
      assert.equal(
        (prisma.$transaction as unknown as ReturnType<typeof mock.fn>).mock.callCount(),
        0,
      );
    });

    it('rejects invalid admin id', async () => {
      const { prisma } = mockPrisma({});
      const svc = new PlatformPermissionResolutionService(prisma);
      await assert.rejects(
        () => svc.resolveEffectivePlatformPermissions({ adminId: 'not-a-uuid' }),
        (err: unknown) =>
          err instanceof PlatformPermissionResolutionException &&
          err.resolutionCode === 'INVALID_ADMIN',
      );
    });
  });

  describe('admin existence and activity', () => {
    it('resolves for active admin with one platform role', async () => {
      const { prisma } = mockPrisma({
        findAssignments: async () =>
          assignmentRows([
            {
              roleName: 'PLATFORM_OPS_ADMIN',
              keys: ['platform.dashboard.read', 'platform.organizations.read'],
            },
          ]),
      });
      const svc = new PlatformPermissionResolutionService(prisma);
      const result = await svc.resolveEffectivePlatformPermissions({ adminId: ADMIN });
      assert.deepEqual(result.roles, ['PLATFORM_OPS_ADMIN']);
      assert.deepEqual(result.permissions, [
        'platform.dashboard.read',
        'platform.organizations.read',
      ]);
    });

    it('unions multiple platform roles and permissions', async () => {
      const { prisma } = mockPrisma({
        findAssignments: async () =>
          assignmentRows([
            {
              roleName: 'PLATFORM_AUDITOR',
              keys: ['platform.audit.read', 'platform.dashboard.read'],
            },
            {
              roleName: 'PLATFORM_OPS_ADMIN',
              keys: ['platform.dashboard.read', 'platform.organizations.read'],
            },
          ]),
      });
      const svc = new PlatformPermissionResolutionService(prisma);
      const result = await svc.resolveEffectivePlatformPermissions({ adminId: ADMIN });
      assert.deepEqual(result.roles, ['PLATFORM_AUDITOR', 'PLATFORM_OPS_ADMIN']);
      assert.deepEqual(result.permissions, [
        'platform.audit.read',
        'platform.dashboard.read',
        'platform.organizations.read',
      ]);
    });

    it('returns empty arrays for active admin with no role assignments', async () => {
      const { prisma } = mockPrisma({
        findAssignments: async () => [],
      });
      const svc = new PlatformPermissionResolutionService(prisma);
      const result = await svc.resolveEffectivePlatformPermissions({ adminId: ADMIN });
      assert.deepEqual(result.roles, []);
      assert.deepEqual(result.permissions, []);
    });

    it('fails closed for missing admin', async () => {
      const { prisma } = mockPrisma({
        findAdmin: async () => null,
      });
      const svc = new PlatformPermissionResolutionService(prisma);
      await assert.rejects(
        () => svc.resolveEffectivePlatformPermissions({ adminId: ADMIN }),
        (err: unknown) =>
          err instanceof PlatformPermissionResolutionException &&
          err.resolutionCode === 'ADMIN_NOT_FOUND',
      );
    });

    it('fails closed for inactive admin', async () => {
      const { prisma } = mockPrisma({
        findAdmin: async () => ({ id: ADMIN, is_active: false }),
      });
      const svc = new PlatformPermissionResolutionService(prisma);
      await assert.rejects(
        () => svc.resolveEffectivePlatformPermissions({ adminId: ADMIN }),
        (err: unknown) =>
          err instanceof PlatformPermissionResolutionException &&
          err.resolutionCode === 'ADMIN_INACTIVE',
      );
    });
  });

  describe('namespace and ordering', () => {
    it('returns only platform.* permission keys', async () => {
      const { prisma } = mockPrisma({
        findAssignments: async () =>
          assignmentRows([
            {
              roleName: 'PLATFORM_OPS_ADMIN',
              keys: [
                'platform.dashboard.read',
                'customer.roles.read',
                'platform.audit.read',
              ],
            },
          ]),
      });
      const svc = new PlatformPermissionResolutionService(prisma);
      const result = await svc.resolveEffectivePlatformPermissions({ adminId: ADMIN });
      assert.deepEqual(result.permissions, [
        'platform.audit.read',
        'platform.dashboard.read',
      ]);
      assert.equal(
        result.permissions.some((k) => k.startsWith('customer.')),
        false,
      );
    });

    it('never returns customer permission keys', async () => {
      const { prisma } = mockPrisma({
        findAssignments: async () =>
          assignmentRows([
            {
              roleName: 'PLATFORM_SUPPORT',
              keys: ['customer.users.read', 'customer.roles.read'],
            },
          ]),
      });
      const svc = new PlatformPermissionResolutionService(prisma);
      const result = await svc.resolveEffectivePlatformPermissions({ adminId: ADMIN });
      assert.deepEqual(result.permissions, []);
      assert.deepEqual(result.roles, ['PLATFORM_SUPPORT']);
    });

    it('sorts roles and permissions deterministically', async () => {
      const { prisma } = mockPrisma({
        findAssignments: async () =>
          assignmentRows([
            { roleName: 'PLATFORM_SUPPORT', keys: ['platform.zebra', 'platform.alpha'] },
            { roleName: 'PLATFORM_AUDITOR', keys: ['platform.mid'] },
          ]),
      });
      const svc = new PlatformPermissionResolutionService(prisma);
      const result = await svc.resolveEffectivePlatformPermissions({ adminId: ADMIN });
      assert.deepEqual(result.roles, ['PLATFORM_AUDITOR', 'PLATFORM_SUPPORT']);
      assert.deepEqual(result.permissions, [
        'platform.alpha',
        'platform.mid',
        'platform.zebra',
      ]);
    });
  });

  describe('transaction and failure behavior', () => {
    it('uses Prisma $transaction (not tenant GUC path)', async () => {
      const { prisma } = mockPrisma({});
      const svc = new PlatformPermissionResolutionService(prisma);
      await svc.resolveEffectivePlatformPermissions({ adminId: ADMIN });
      assert.equal(
        (prisma.$transaction as unknown as ReturnType<typeof mock.fn>).mock.callCount(),
        1,
      );
    });

    it('admin and assignment queries use the same transaction client', async () => {
      const clients: unknown[] = [];
      const { prisma } = mockPrisma({
        transactionImpl: (async (
          fn: (client: unknown) => Promise<unknown>,
        ) => {
          const tx = {
            platform_admins: {
              findFirst: mock.fn(async () => {
                clients.push(tx);
                return { id: ADMIN, is_active: true };
              }),
            },
            platform_admin_role_assignments: {
              findMany: mock.fn(async () => {
                clients.push(tx);
                return assignmentRows([
                  {
                    roleName: 'PLATFORM_OPS_ADMIN',
                    keys: ['platform.dashboard.read'],
                  },
                ]);
              }),
            },
          };
          return fn(tx);
        }) as PrismaService['$transaction'],
      });
      const svc = new PlatformPermissionResolutionService(prisma);
      await svc.resolveEffectivePlatformPermissions({ adminId: ADMIN });
      assert.equal(clients.length, 2);
      assert.equal(clients[0], clients[1]);
    });

    it('database failures are not converted to empty success', async () => {
      const { prisma } = mockPrisma({
        transactionImpl: async () => {
          throw new Error('ECONNREFUSED');
        },
      });
      const svc = new PlatformPermissionResolutionService(prisma);
      await assert.rejects(
        () => svc.resolveEffectivePlatformPermissions({ adminId: ADMIN }),
        (err: unknown) =>
          err instanceof PlatformPermissionResolutionException &&
          err.resolutionCode === 'DATABASE_FAILURE' &&
          err.getStatus() === 503,
      );
    });

    it('does not introduce a cross-request permission cache', async () => {
      const { prisma } = mockPrisma({
        findAssignments: async () =>
          assignmentRows([
            {
              roleName: 'PLATFORM_OPS_ADMIN',
              keys: ['platform.dashboard.read'],
            },
          ]),
      });
      const svc = new PlatformPermissionResolutionService(prisma);
      const a = await svc.resolveEffectivePlatformPermissions({ adminId: ADMIN });
      const b = await svc.resolveEffectivePlatformPermissions({ adminId: ADMIN });
      assert.deepEqual(a, b);
      assert.equal(
        (prisma.$transaction as unknown as ReturnType<typeof mock.fn>).mock.callCount(),
        2,
      );
      assert.equal(
        Object.getOwnPropertyNames(svc).some((n) => /cache|memo|store/i.test(n)),
        false,
      );
    });

    it('adminNotFound is not wrapped as DATABASE_FAILURE', async () => {
      const { prisma } = mockPrisma({
        findAdmin: async () => null,
      });
      const svc = new PlatformPermissionResolutionService(prisma);
      await assert.rejects(
        () => svc.resolveEffectivePlatformPermissions({ adminId: ADMIN }),
        (err: unknown) =>
          err instanceof PlatformPermissionResolutionException &&
          err.resolutionCode === 'ADMIN_NOT_FOUND' &&
          err !== PlatformPermissionResolutionErrors.databaseFailure(),
      );
    });

    it('does not accept organizationId as an authorization input', async () => {
      const { prisma } = mockPrisma({});
      const svc = new PlatformPermissionResolutionService(prisma);
      const result = await svc.resolveEffectivePlatformPermissions({
        adminId: ADMIN,
        // @ts-expect-error — org/tenant must not be part of the platform contract
        organizationId: 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      });
      assert.ok(Array.isArray(result.roles));
      assert.ok(Array.isArray(result.permissions));
      // Only admin id is validated; extra org fields are ignored and unused.
    });
  });
});
