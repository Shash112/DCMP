/**
 * C2.2-S1 unit tests — no PostgreSQL.
 * Run: node --import tsx --test src/modules/roles/__tests__/customer-permission-resolution.unit.spec.ts
 */
import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import type { TrustedTenantContext } from '../../../database';
import type { TenantTransactionService } from '../../../database';
import { CustomerPermissionResolutionService } from '../customer-permission-resolution.service';
import {
  CustomerPermissionResolutionErrors,
  CustomerPermissionResolutionException,
} from '../customer-permission-resolution.errors';

const ORG = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER = 'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001';

function tenant(overrides: Partial<TrustedTenantContext> = {}): TrustedTenantContext {
  return {
    organizationId: ORG,
    userId: USER,
    source: 'test_harness',
    ...overrides,
  };
}

function assignmentRows(keys: string[], roleName = 'ORG_ADMIN') {
  return [
    {
      roles: {
        name: roleName,
        role_permissions: keys.map((key) => ({
          permissions: { key },
        })),
      },
    },
  ];
}

function mockTenants(handlers: {
  findUser?: () => Promise<{ id: string } | null>;
  findAssignments?: () => Promise<ReturnType<typeof assignmentRows>>;
  runImpl?: TenantTransactionService['run'];
}) {
  const tx = {
    users: {
      findFirst: mock.fn(async () =>
        handlers.findUser ? handlers.findUser() : { id: USER },
      ),
    },
    user_roles: {
      findMany: mock.fn(async () =>
        handlers.findAssignments
          ? handlers.findAssignments()
          : assignmentRows(['customer.roles.read', 'customer.users.read']),
      ),
    },
  };

  const run =
    handlers.runImpl ||
    (async (_t: TrustedTenantContext, fn: (client: typeof tx) => Promise<unknown>) => fn(tx));

  const tenants = {
    run: mock.fn(run),
  } as unknown as TenantTransactionService;

  return { tenants, tx };
}

describe('CustomerPermissionResolutionService (unit)', () => {
  describe('context validation', () => {
    it('rejects missing tenant context', async () => {
      const { tenants } = mockTenants({});
      const svc = new CustomerPermissionResolutionService(tenants);
      await assert.rejects(
        () =>
          svc.resolveEffectivePermissionKeys({
            tenant: undefined as unknown as TrustedTenantContext,
            userId: USER,
          }),
        (err: unknown) =>
          err instanceof CustomerPermissionResolutionException &&
          err.resolutionCode === 'MISSING_TENANT',
      );
      assert.equal((tenants.run as unknown as ReturnType<typeof mock.fn>).mock.callCount(), 0);
    });

    it('rejects untrusted tenant source', async () => {
      const { tenants } = mockTenants({});
      const svc = new CustomerPermissionResolutionService(tenants);
      await assert.rejects(
        () =>
          svc.resolveEffectivePermissionKeys({
            tenant: { organizationId: ORG, source: 'header' as 'test_harness' },
            userId: USER,
          }),
        (err: unknown) =>
          err instanceof CustomerPermissionResolutionException &&
          err.resolutionCode === 'UNTRUSTED_TENANT',
      );
    });

    it('rejects invalid organization id', async () => {
      const { tenants } = mockTenants({});
      const svc = new CustomerPermissionResolutionService(tenants);
      await assert.rejects(
        () =>
          svc.resolveEffectivePermissionKeys({
            tenant: { organizationId: 'not-a-uuid', source: 'test_harness' },
            userId: USER,
          }),
        (err: unknown) =>
          err instanceof CustomerPermissionResolutionException &&
          err.resolutionCode === 'INVALID_ORGANIZATION',
      );
    });

    it('rejects missing user id', async () => {
      const { tenants } = mockTenants({});
      const svc = new CustomerPermissionResolutionService(tenants);
      await assert.rejects(
        () =>
          svc.resolveEffectivePermissionKeys({
            tenant: tenant({ userId: undefined }),
            userId: '',
          }),
        (err: unknown) =>
          err instanceof CustomerPermissionResolutionException &&
          err.resolutionCode === 'MISSING_USER',
      );
    });

    it('rejects invalid user id', async () => {
      const { tenants } = mockTenants({});
      const svc = new CustomerPermissionResolutionService(tenants);
      await assert.rejects(
        () =>
          svc.resolveEffectivePermissionKeys({
            tenant: tenant({ userId: undefined }),
            userId: 'bad-id',
          }),
        (err: unknown) =>
          err instanceof CustomerPermissionResolutionException &&
          err.resolutionCode === 'INVALID_USER',
      );
    });

    it('rejects tenant user id mismatch', async () => {
      const { tenants } = mockTenants({});
      const svc = new CustomerPermissionResolutionService(tenants);
      await assert.rejects(
        () =>
          svc.resolveEffectivePermissionKeys({
            tenant: tenant({ userId: 'c22a0002-aaaa-4aaa-8aaa-aaaaaaaa0002' }),
            userId: USER,
          }),
        (err: unknown) =>
          err instanceof CustomerPermissionResolutionException &&
          err.resolutionCode === 'USER_MISMATCH',
      );
    });
  });

  describe('membership', () => {
    it('resolves for existing active user', async () => {
      const { tenants } = mockTenants({
        findUser: async () => ({ id: USER }),
        findAssignments: async () => assignmentRows(['customer.roles.read']),
      });
      const svc = new CustomerPermissionResolutionService(tenants);
      const keys = await svc.resolveEffectivePermissionKeys({
        tenant: tenant(),
        userId: USER,
      });
      assert.deepEqual(keys, ['customer.roles.read']);
    });

    it('fails closed when user missing from organization', async () => {
      const { tenants } = mockTenants({
        findUser: async () => null,
      });
      const svc = new CustomerPermissionResolutionService(tenants);
      await assert.rejects(
        () => svc.resolveEffectivePermissionKeys({ tenant: tenant(), userId: USER }),
        (err: unknown) =>
          err instanceof CustomerPermissionResolutionException &&
          err.resolutionCode === 'USER_NOT_IN_TENANT',
      );
    });

    it('fails closed for soft-deleted user (deleted_at filter → null membership)', async () => {
      const { tenants } = mockTenants({
        findUser: async () => null,
      });
      const svc = new CustomerPermissionResolutionService(tenants);
      await assert.rejects(
        () => svc.resolveEffectivePermissionKeys({ tenant: tenant(), userId: USER }),
        (err: unknown) =>
          err instanceof CustomerPermissionResolutionException &&
          err.resolutionCode === 'USER_NOT_IN_TENANT',
      );
    });

    it('returns [] when user has no role assignments', async () => {
      const { tenants } = mockTenants({
        findAssignments: async () => [],
      });
      const svc = new CustomerPermissionResolutionService(tenants);
      const keys = await svc.resolveEffectivePermissionKeys({
        tenant: tenant(),
        userId: USER,
      });
      assert.deepEqual(keys, []);
    });
  });

  describe('permission resolution', () => {
    it('returns correct customer permissions including customer.roles.read', async () => {
      const { tenants } = mockTenants({
        findAssignments: async () =>
          assignmentRows([
            'customer.users.read',
            'customer.roles.read',
            'customer.dashboard.read',
          ]),
      });
      const svc = new CustomerPermissionResolutionService(tenants);
      const keys = await svc.resolveEffectivePermissionKeys({
        tenant: tenant(),
        userId: USER,
      });
      assert.ok(keys.includes('customer.roles.read'));
      assert.deepEqual(keys, [...keys].sort((a, b) => a.localeCompare(b)));
    });

    it('employee fixture shape does not receive customer.roles.read', async () => {
      const { tenants } = mockTenants({
        findAssignments: async () =>
          assignmentRows(['customer.inspections.execute', 'customer.checklists.read']),
      });
      const svc = new CustomerPermissionResolutionService(tenants);
      const keys = await svc.resolveEffectivePermissionKeys({
        tenant: tenant(),
        userId: USER,
      });
      assert.equal(keys.includes('customer.roles.read'), false);
    });

    it('deduplicates duplicate permission keys', async () => {
      const { tenants } = mockTenants({
        findAssignments: async () => [
          ...assignmentRows(['customer.roles.read', 'customer.users.read']),
          ...assignmentRows(['customer.roles.read', 'customer.audit.read']),
        ],
      });
      const svc = new CustomerPermissionResolutionService(tenants);
      const keys = await svc.resolveEffectivePermissionKeys({
        tenant: tenant(),
        userId: USER,
      });
      assert.equal(keys.filter((k) => k === 'customer.roles.read').length, 1);
      assert.deepEqual(keys, [
        'customer.audit.read',
        'customer.roles.read',
        'customer.users.read',
      ]);
    });

    it('results are deterministically sorted', async () => {
      const { tenants } = mockTenants({
        findAssignments: async () =>
          assignmentRows(['customer.zebra', 'customer.alpha', 'customer.mid']),
      });
      const svc = new CustomerPermissionResolutionService(tenants);
      const keys = await svc.resolveEffectivePermissionKeys({
        tenant: tenant(),
        userId: USER,
      });
      assert.deepEqual(keys, ['customer.alpha', 'customer.mid', 'customer.zebra']);
    });

    it('users.roles cannot grant permissions (graph only)', async () => {
      const { tenants, tx } = mockTenants({
        findAssignments: async () => [],
      });
      const svc = new CustomerPermissionResolutionService(tenants);
      const keys = await svc.resolveEffectivePermissionKeys({
        tenant: tenant(),
        userId: USER,
      });
      assert.deepEqual(keys, []);
      // Never queried a denormalized roles column on users beyond membership id select
      const userArgs = tx.users.findFirst.mock.calls[0]?.arguments as unknown as [
        { select?: Record<string, unknown> },
      ];
      const userCall = userArgs?.[0];
      assert.deepEqual(userCall?.select, { id: true });
      assert.equal('roles' in (userCall?.select || {}), false);
    });

    it('never returns platform permission keys', async () => {
      const { tenants } = mockTenants({
        findAssignments: async () =>
          assignmentRows([
            'platform.admins.manage',
            'customer.roles.read',
            'platform.audit.read',
          ]),
      });
      const svc = new CustomerPermissionResolutionService(tenants);
      const keys = await svc.resolveEffectivePermissionKeys({
        tenant: tenant(),
        userId: USER,
      });
      assert.deepEqual(keys, ['customer.roles.read']);
      assert.equal(keys.some((k) => k.startsWith('platform.')), false);
    });
  });

  describe('transaction and failure behavior', () => {
    it('uses TenantTransactionService.run', async () => {
      const { tenants } = mockTenants({});
      const svc = new CustomerPermissionResolutionService(tenants);
      await svc.resolveEffectivePermissionKeys({ tenant: tenant(), userId: USER });
      assert.equal((tenants.run as unknown as ReturnType<typeof mock.fn>).mock.callCount(), 1);
    });

    it('membership and permission queries use the same transaction client', async () => {
      const clients: unknown[] = [];
      const { tenants } = mockTenants({
        runImpl: async (_t, fn) => {
          const tx = {
            users: {
              findFirst: mock.fn(async () => {
                clients.push(tx);
                return { id: USER };
              }),
            },
            user_roles: {
              findMany: mock.fn(async () => {
                clients.push(tx);
                return assignmentRows(['customer.roles.read']);
              }),
            },
          };
          return fn(tx as never);
        },
      });
      const svc = new CustomerPermissionResolutionService(tenants);
      await svc.resolveEffectivePermissionKeys({ tenant: tenant(), userId: USER });
      assert.equal(clients.length, 2);
      assert.equal(clients[0], clients[1]);
    });

    it('database failures are not converted to []', async () => {
      const { tenants } = mockTenants({
        runImpl: async () => {
          throw new Error('ECONNREFUSED');
        },
      });
      const svc = new CustomerPermissionResolutionService(tenants);
      await assert.rejects(
        () => svc.resolveEffectivePermissionKeys({ tenant: tenant(), userId: USER }),
        (err: unknown) =>
          err instanceof CustomerPermissionResolutionException &&
          err.resolutionCode === 'DATABASE_FAILURE',
      );
    });

    it('does not introduce a cross-request permission cache', async () => {
      const { tenants } = mockTenants({
        findAssignments: async () => assignmentRows(['customer.roles.read']),
      });
      const svc = new CustomerPermissionResolutionService(tenants);
      const a = await svc.resolveEffectivePermissionKeys({ tenant: tenant(), userId: USER });
      const b = await svc.resolveEffectivePermissionKeys({ tenant: tenant(), userId: USER });
      assert.deepEqual(a, b);
      assert.equal((tenants.run as unknown as ReturnType<typeof mock.fn>).mock.callCount(), 2);
      assert.equal(
        Object.getOwnPropertyNames(svc).some((n) => /cache|memo|store/i.test(n)),
        false,
      );
    });

    it('userNotInTenant is not wrapped as DATABASE_FAILURE', async () => {
      const { tenants } = mockTenants({
        findUser: async () => null,
      });
      const svc = new CustomerPermissionResolutionService(tenants);
      await assert.rejects(
        () => svc.resolveEffectivePermissionKeys({ tenant: tenant(), userId: USER }),
        (err: unknown) =>
          err instanceof CustomerPermissionResolutionException &&
          err.resolutionCode === 'USER_NOT_IN_TENANT' &&
          err !== CustomerPermissionResolutionErrors.databaseFailure(),
      );
    });
  });

  describe('C2.2-S4 resolveAssignedRolesAndEffectivePermissions', () => {
    it('returns sorted role names and permissions in one transaction', async () => {
      const { tenants } = mockTenants({
        findAssignments: async () => [
          ...assignmentRows(['customer.users.read', 'customer.roles.read'], 'ORG_ADMIN'),
        ],
      });
      const svc = new CustomerPermissionResolutionService(tenants);
      const result = await svc.resolveAssignedRolesAndEffectivePermissions({
        tenant: tenant(),
        userId: USER,
      });
      assert.deepEqual(result.roles, ['ORG_ADMIN']);
      assert.deepEqual(result.permissions, ['customer.roles.read', 'customer.users.read']);
      assert.equal((tenants.run as unknown as ReturnType<typeof mock.fn>).mock.callCount(), 1);
    });

    it('unions multiple assigned roles and sorts both arrays', async () => {
      const { tenants } = mockTenants({
        findAssignments: async () => [
          ...assignmentRows(['customer.users.read'], 'ORG_MANAGER'),
          ...assignmentRows(['customer.roles.read', 'customer.users.read'], 'ORG_ADMIN'),
        ],
      });
      const svc = new CustomerPermissionResolutionService(tenants);
      const result = await svc.resolveAssignedRolesAndEffectivePermissions({
        tenant: tenant(),
        userId: USER,
      });
      assert.deepEqual(result.roles, ['ORG_ADMIN', 'ORG_MANAGER']);
      assert.deepEqual(result.permissions, ['customer.roles.read', 'customer.users.read']);
    });

    it('returns empty arrays for active member with no user_roles', async () => {
      const { tenants } = mockTenants({
        findAssignments: async () => [],
      });
      const svc = new CustomerPermissionResolutionService(tenants);
      const result = await svc.resolveAssignedRolesAndEffectivePermissions({
        tenant: tenant(),
        userId: USER,
      });
      assert.deepEqual(result.roles, []);
      assert.deepEqual(result.permissions, []);
    });

    it('fails closed for missing membership (not empty success)', async () => {
      const { tenants } = mockTenants({
        findUser: async () => null,
      });
      const svc = new CustomerPermissionResolutionService(tenants);
      await assert.rejects(
        () =>
          svc.resolveAssignedRolesAndEffectivePermissions({
            tenant: tenant(),
            userId: USER,
          }),
        (err: unknown) =>
          err instanceof CustomerPermissionResolutionException &&
          err.resolutionCode === 'USER_NOT_IN_TENANT',
      );
    });

    it('propagates DATABASE_FAILURE as 503 semantics', async () => {
      const { tenants } = mockTenants({
        runImpl: async () => {
          throw new Error('connection reset');
        },
      });
      const svc = new CustomerPermissionResolutionService(tenants);
      await assert.rejects(
        () =>
          svc.resolveAssignedRolesAndEffectivePermissions({
            tenant: tenant(),
            userId: USER,
          }),
        (err: unknown) =>
          err instanceof CustomerPermissionResolutionException &&
          err.resolutionCode === 'DATABASE_FAILURE' &&
          err.getStatus() === 503,
      );
    });
  });
});
