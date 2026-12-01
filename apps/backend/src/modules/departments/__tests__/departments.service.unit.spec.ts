/**
 * P3-M2.2 DepartmentsService unit tests — no PostgreSQL.
 * Run: node --import tsx --test src/modules/departments/__tests__/departments.service.unit.spec.ts
 */
import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import { Prisma } from '@dcmp/database';
import { ERROR_CODES } from '@dcmp/api-contracts';
import { DepartmentsService } from '../departments.service';
import { DepartmentsHttpException } from '../departments.errors';
import { AuthAuditService } from '../../auth/audit/auth-audit.service';
import type { TenantTransactionService, TrustedTenantContext } from '../../../database';

const ORG = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER = 'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001';
const DEPT_ID = 'c21de001-aaaa-4aaa-8aaa-aaaaaaaa0001';
const PARENT_ID = 'c21de000-aaaa-4aaa-8aaa-aaaaaaaa0000';
const CHILD_ID = 'c21de002-aaaa-4aaa-8aaa-aaaaaaaa0002';
const CREATED = new Date('2026-01-15T12:00:00.000Z');

function tenant(): TrustedTenantContext {
  process.env.NODE_ENV = 'test';
  return {
    organizationId: ORG,
    source: 'test_harness',
    userId: USER,
  };
}

function row(
  overrides: Partial<{
    id: string;
    organization_id: string;
    code: string;
    name: string;
    parent_id: string | null;
    created_at: Date;
  }> = {},
) {
  return {
    id: DEPT_ID,
    organization_id: ORG,
    code: 'ENG',
    name: 'Engineering',
    parent_id: null as string | null,
    created_at: CREATED,
    ...overrides,
  };
}

describe('DepartmentsService (unit)', () => {
  it('list applies defaults page=1 pageSize=50 and excludes deleted', async () => {
    const findMany = mock.fn(async (args: { where: unknown; skip: number; take: number }) => {
      assert.deepEqual(args.where, { organization_id: ORG, deleted_at: null });
      assert.equal(args.skip, 0);
      assert.equal(args.take, 50);
      return [row()];
    });
    const count = mock.fn(async () => 1);
    const run = mock.fn(async (_t: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
      fn({ departments: { findMany, count } }),
    );
    const svc = new DepartmentsService(
      { run } as unknown as TenantTransactionService,
      new AuthAuditService(),
    );
    const result = await svc.list(tenant(), {});
    assert.equal(result.page, 1);
    assert.equal(result.pageSize, 50);
    assert.equal(result.total, 1);
    assert.equal(result.items[0]?.parentId, null);
  });

  it('list rejects pageSize above 100 and unknown query fields', async () => {
    const svc = new DepartmentsService(
      { run: mock.fn() } as unknown as TenantTransactionService,
      new AuthAuditService(),
    );
    await assert.rejects(() => svc.list(tenant(), { pageSize: 101 }), (err: unknown) => {
      assert.ok(err instanceof DepartmentsHttpException);
      assert.equal(err.getStatus(), 400);
      return true;
    });
    await assert.rejects(() => svc.list(tenant(), { search: 'x' }), (err: unknown) => {
      assert.ok(err instanceof DepartmentsHttpException);
      return true;
    });
  });

  it('list uses allowlisted sort then id ASC tie-breaker', async () => {
    const findMany = mock.fn(async (args: { orderBy: unknown[] }) => {
      assert.deepEqual(args.orderBy, [{ name: 'desc' }, { id: 'asc' }]);
      return [];
    });
    const run = mock.fn(async (_t: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
      fn({ departments: { findMany, count: async () => 0 } }),
    );
    const svc = new DepartmentsService(
      { run } as unknown as TenantTransactionService,
      new AuthAuditService(),
    );
    await svc.list(tenant(), { sortBy: 'name', sortOrder: 'desc' });
  });

  it('create with valid parent audits DEPARTMENT_CREATE', async () => {
    const findFirst = mock.fn(async () => row({ id: PARENT_ID, code: 'ROOT' }));
    const create = mock.fn(async (args: { data: Record<string, unknown> }) => {
      assert.equal(args.data.parent_id, PARENT_ID);
      return row({ parent_id: PARENT_ID });
    });
    const run = mock.fn(async (_t: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
      fn({ departments: { findFirst, create } }),
    );
    const audit = new AuthAuditService();
    const svc = new DepartmentsService(
      { run } as unknown as TenantTransactionService,
      audit,
    );
    const result = await svc.create(tenant(), {
      code: 'ENG',
      name: 'Engineering',
      parentId: PARENT_ID,
    });
    assert.equal(result.parentId, PARENT_ID);
    assert.ok(audit.events.some((e) => e.category === 'DEPARTMENT_CREATE'));
  });

  it('create rejects missing/cross-tenant parent with 400', async () => {
    const findFirst = mock.fn(async () => null);
    const run = mock.fn(async (_t: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
      fn({ departments: { findFirst, create: mock.fn() } }),
    );
    const svc = new DepartmentsService(
      { run } as unknown as TenantTransactionService,
      new AuthAuditService(),
    );
    await assert.rejects(
      () =>
        svc.create(tenant(), {
          code: 'X',
          name: 'Y',
          parentId: PARENT_ID,
        }),
      (err: unknown) => {
        assert.ok(err instanceof DepartmentsHttpException);
        assert.equal(err.getStatus(), 400);
        return true;
      },
    );
  });

  it('create maps unique violation to 409 STATE_CONFLICT', async () => {
    const run = mock.fn(async () => {
      throw new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      });
    });
    const svc = new DepartmentsService(
      { run } as unknown as TenantTransactionService,
      new AuthAuditService(),
    );
    await assert.rejects(
      () => svc.create(tenant(), { code: 'DUP', name: 'Dup' }),
      (err: unknown) => {
        assert.ok(err instanceof DepartmentsHttpException);
        assert.equal(err.getStatus(), 409);
        assert.equal((err.getResponse() as { code: string }).code, ERROR_CODES.STATE_CONFLICT);
        return true;
      },
    );
  });

  it('patch rejects self-parent', async () => {
    const findFirst = mock.fn(async () => row());
    const run = mock.fn(async (_t: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
      fn({ departments: { findFirst, update: mock.fn() } }),
    );
    const svc = new DepartmentsService(
      { run } as unknown as TenantTransactionService,
      new AuthAuditService(),
    );
    await assert.rejects(
      () => svc.patch(tenant(), DEPT_ID, { parentId: DEPT_ID }),
      (err: unknown) => {
        assert.ok(err instanceof DepartmentsHttpException);
        assert.equal(err.getStatus(), 400);
        return true;
      },
    );
  });

  it('patch rejects cycle (parent is descendant)', async () => {
    // DEPT_ID -> CHILD_ID currently; patching CHILD to have parent DEPT is ok;
    // patching DEPT to have parent CHILD creates cycle.
    const findFirst = mock.fn(async (args: { where: { id: string } }) => {
      if (args.where.id === DEPT_ID) {
        return row({ id: DEPT_ID, parent_id: null });
      }
      if (args.where.id === CHILD_ID) {
        return row({ id: CHILD_ID, parent_id: DEPT_ID, code: 'CHILD' });
      }
      return null;
    });
    const run = mock.fn(async (_t: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
      fn({ departments: { findFirst, update: mock.fn() } }),
    );
    const svc = new DepartmentsService(
      { run } as unknown as TenantTransactionService,
      new AuthAuditService(),
    );
    await assert.rejects(
      () => svc.patch(tenant(), DEPT_ID, { parentId: CHILD_ID }),
      (err: unknown) => {
        assert.ok(err instanceof DepartmentsHttpException);
        assert.equal(err.getStatus(), 400);
        const body = err.getResponse() as { message: string };
        assert.match(body.message, /cycle/i);
        return true;
      },
    );
  });

  it('patch updates allowlisted fields and audits DEPARTMENT_UPDATE', async () => {
    const findFirst = mock.fn(async () => row());
    const update = mock.fn(async () => row({ name: 'Renamed' }));
    const run = mock.fn(async (_t: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
      fn({ departments: { findFirst, update } }),
    );
    const audit = new AuthAuditService();
    const svc = new DepartmentsService(
      { run } as unknown as TenantTransactionService,
      audit,
    );
    const result = await svc.patch(tenant(), DEPT_ID, { name: 'Renamed' });
    assert.equal(result.name, 'Renamed');
    assert.ok(audit.events.some((e) => e.category === 'DEPARTMENT_UPDATE'));
  });

  it('softDelete blocked by active children → RESOURCE_HAS_DEPENDENCIES', async () => {
    const findFirst = mock.fn(async () => row());
    const deptCount = mock.fn(async () => 2);
    const run = mock.fn(async (_t: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        departments: { findFirst, count: deptCount, update: mock.fn() },
        teams: { count: mock.fn(async () => 0) },
      }),
    );
    const svc = new DepartmentsService(
      { run } as unknown as TenantTransactionService,
      new AuthAuditService(),
    );
    await assert.rejects(
      () => svc.softDelete(tenant(), DEPT_ID),
      (err: unknown) => {
        assert.ok(err instanceof DepartmentsHttpException);
        assert.equal(err.getStatus(), 400);
        assert.equal(
          (err.getResponse() as { code: string }).code,
          ERROR_CODES.RESOURCE_HAS_DEPENDENCIES,
        );
        return true;
      },
    );
  });

  it('softDelete blocked by referencing teams → RESOURCE_HAS_DEPENDENCIES', async () => {
    const findFirst = mock.fn(async () => row());
    const run = mock.fn(async (_t: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        departments: {
          findFirst,
          count: mock.fn(async () => 0),
          update: mock.fn(),
        },
        teams: { count: mock.fn(async () => 1) },
      }),
    );
    const svc = new DepartmentsService(
      { run } as unknown as TenantTransactionService,
      new AuthAuditService(),
    );
    await assert.rejects(
      () => svc.softDelete(tenant(), DEPT_ID),
      (err: unknown) => {
        assert.ok(err instanceof DepartmentsHttpException);
        assert.equal(err.getStatus(), 400);
        assert.equal(
          (err.getResponse() as { code: string }).code,
          ERROR_CODES.RESOURCE_HAS_DEPENDENCIES,
        );
        assert.match((err.getResponse() as { message: string }).message, /team/i);
        return true;
      },
    );
  });

  it('softDelete succeeds when no deps and audits; repeat → 404', async () => {
    let active = true;
    const findFirst = mock.fn(async () => (active ? row() : null));
    const update = mock.fn(async () => {
      active = false;
      return row();
    });
    const run = mock.fn(async (_t: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        departments: {
          findFirst,
          count: mock.fn(async () => 0),
          update,
        },
        teams: { count: mock.fn(async () => 0) },
      }),
    );
    const audit = new AuthAuditService();
    const svc = new DepartmentsService(
      { run } as unknown as TenantTransactionService,
      audit,
    );
    const ack = await svc.softDelete(tenant(), DEPT_ID);
    assert.equal(ack.id, DEPT_ID);
    assert.ok(audit.events.some((e) => e.category === 'DEPARTMENT_DELETE'));

    await assert.rejects(
      () => svc.softDelete(tenant(), DEPT_ID),
      (err: unknown) => {
        assert.ok(err instanceof DepartmentsHttpException);
        assert.equal(err.getStatus(), 404);
        return true;
      },
    );
  });

  it('getById returns 404 when missing', async () => {
    const run = mock.fn(async (_t: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
      fn({ departments: { findFirst: async () => null } }),
    );
    const svc = new DepartmentsService(
      { run } as unknown as TenantTransactionService,
      new AuthAuditService(),
    );
    await assert.rejects(
      () => svc.getById(tenant(), DEPT_ID),
      (err: unknown) => {
        assert.ok(err instanceof DepartmentsHttpException);
        assert.equal(err.getStatus(), 404);
        return true;
      },
    );
  });
});
