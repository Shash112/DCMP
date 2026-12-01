/**
 * P3-M2.1 LocationsService unit tests — no PostgreSQL.
 * Run: node --import tsx --test src/modules/locations/__tests__/locations.service.unit.spec.ts
 */
import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import { Prisma } from '@dcmp/database';
import { LocationsService } from '../locations.service';
import { LocationsHttpException } from '../locations.errors';
import { AuthAuditService } from '../../auth/audit/auth-audit.service';
import type { TenantTransactionService, TrustedTenantContext } from '../../../database';

const ORG = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER = 'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001';
const LOC_ID = 'c21f0ca1-aaaa-4aaa-8aaa-aaaaaaaa0001';
const CREATED = new Date('2026-01-15T12:00:00.000Z');

function tenant(): TrustedTenantContext {
  process.env.NODE_ENV = 'test';
  return {
    organizationId: ORG,
    source: 'test_harness',
    userId: USER,
  };
}

function row(overrides: Partial<{
  id: string;
  organization_id: string;
  code: string;
  name: string;
  created_at: Date;
}> = {}) {
  return {
    id: LOC_ID,
    organization_id: ORG,
    code: 'HQ',
    name: 'Headquarters',
    created_at: CREATED,
    ...overrides,
  };
}

describe('LocationsService (unit)', () => {
  it('list applies defaults page=1 pageSize=50 and excludes deleted via where', async () => {
    const findMany = mock.fn(async (args: { where: unknown; skip: number; take: number }) => {
      assert.deepEqual(args.where, { organization_id: ORG, deleted_at: null });
      assert.equal(args.skip, 0);
      assert.equal(args.take, 50);
      return [row()];
    });
    const count = mock.fn(async () => 1);
    const run = mock.fn(async (_t: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
      fn({ locations: { findMany, count } }),
    );
    const svc = new LocationsService(
      { run } as unknown as TenantTransactionService,
      new AuthAuditService(),
    );
    const result = await svc.list(tenant(), {});
    assert.equal(result.page, 1);
    assert.equal(result.pageSize, 50);
    assert.equal(result.total, 1);
    assert.equal(result.items[0]?.code, 'HQ');
    assert.equal(result.items[0]?.createdAt, CREATED.toISOString());
  });

  it('list rejects pageSize above 100 and unknown query fields', async () => {
    const svc = new LocationsService(
      { run: mock.fn() } as unknown as TenantTransactionService,
      new AuthAuditService(),
    );
    await assert.rejects(
      () => svc.list(tenant(), { pageSize: 101 }),
      (err: unknown) => {
        assert.ok(err instanceof LocationsHttpException);
        assert.equal(err.getStatus(), 400);
        return true;
      },
    );
    await assert.rejects(
      () => svc.list(tenant(), { search: 'hq' }),
      (err: unknown) => {
        assert.ok(err instanceof LocationsHttpException);
        assert.equal(err.getStatus(), 400);
        return true;
      },
    );
  });

  it('list uses allowlisted sort then id ASC tie-breaker', async () => {
    const findMany = mock.fn(async (args: { orderBy: unknown[] }) => {
      assert.deepEqual(args.orderBy, [{ name: 'desc' }, { id: 'asc' }]);
      return [];
    });
    const run = mock.fn(async (_t: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
      fn({ locations: { findMany, count: async () => 0 } }),
    );
    const svc = new LocationsService(
      { run } as unknown as TenantTransactionService,
      new AuthAuditService(),
    );
    await svc.list(tenant(), { sortBy: 'name', sortOrder: 'desc' });
  });

  it('create rejects parentId and unknown fields', async () => {
    const svc = new LocationsService(
      { run: mock.fn() } as unknown as TenantTransactionService,
      new AuthAuditService(),
    );
    await assert.rejects(
      () => svc.create(tenant(), { code: 'A1', name: 'A', parentId: LOC_ID }),
      (err: unknown) => {
        assert.ok(err instanceof LocationsHttpException);
        assert.equal(err.getStatus(), 400);
        return true;
      },
    );
  });

  it('create writes parent_id null, maps view, and audits LOCATION_CREATE', async () => {
    const create = mock.fn(async (args: { data: Record<string, unknown> }) => {
      assert.equal(args.data.organization_id, ORG);
      assert.equal(args.data.parent_id, null);
      assert.equal(args.data.code, 'A1');
      return row({ code: 'A1', name: 'Alpha' });
    });
    const run = mock.fn(async (_t: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
      fn({ locations: { create } }),
    );
    const audit = new AuthAuditService();
    const svc = new LocationsService(
      { run } as unknown as TenantTransactionService,
      audit,
    );
    const result = await svc.create(tenant(), { code: 'A1', name: 'Alpha' });
    assert.equal(result.code, 'A1');
    assert.equal(result.organizationId, ORG);
    const evt = audit.events.find((e) => e.category === 'LOCATION_CREATE');
    assert.ok(evt);
    assert.equal(evt.actorId, USER);
  });

  it('create maps unique violation to 409 STATE_CONFLICT', async () => {
    const run = mock.fn(async () => {
      throw new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      });
    });
    const svc = new LocationsService(
      { run } as unknown as TenantTransactionService,
      new AuthAuditService(),
    );
    await assert.rejects(
      () => svc.create(tenant(), { code: 'DUP', name: 'Dup' }),
      (err: unknown) => {
        assert.ok(err instanceof LocationsHttpException);
        assert.equal(err.getStatus(), 409);
        const body = err.getResponse() as { code: string };
        assert.equal(body.code, 'STATE_CONFLICT');
        return true;
      },
    );
  });

  it('getById returns 404 when missing or deleted', async () => {
    const findFirst = mock.fn(async () => null);
    const run = mock.fn(async (_t: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
      fn({ locations: { findFirst } }),
    );
    const svc = new LocationsService(
      { run } as unknown as TenantTransactionService,
      new AuthAuditService(),
    );
    await assert.rejects(
      () => svc.getById(tenant(), LOC_ID),
      (err: unknown) => {
        assert.ok(err instanceof LocationsHttpException);
        assert.equal(err.getStatus(), 404);
        return true;
      },
    );
  });

  it('patch updates allowlisted fields and audits LOCATION_UPDATE', async () => {
    const findFirst = mock.fn(async () => row());
    const update = mock.fn(async () => row({ name: 'Renamed' }));
    const run = mock.fn(async (_t: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
      fn({ locations: { findFirst, update } }),
    );
    const audit = new AuthAuditService();
    const svc = new LocationsService(
      { run } as unknown as TenantTransactionService,
      audit,
    );
    const result = await svc.patch(tenant(), LOC_ID, { name: 'Renamed' });
    assert.equal(result.name, 'Renamed');
    assert.ok(audit.events.some((e) => e.category === 'LOCATION_UPDATE'));
  });

  it('softDelete sets deleted_at, audits LOCATION_DELETE, repeat is 404', async () => {
    let active = true;
    const findFirst = mock.fn(async () => (active ? row() : null));
    const update = mock.fn(async () => {
      active = false;
      return row();
    });
    const run = mock.fn(async (_t: TrustedTenantContext, fn: (tx: unknown) => Promise<unknown>) =>
      fn({ locations: { findFirst, update } }),
    );
    const audit = new AuthAuditService();
    const svc = new LocationsService(
      { run } as unknown as TenantTransactionService,
      audit,
    );
    const ack = await svc.softDelete(tenant(), LOC_ID);
    assert.equal(ack.id, LOC_ID);
    assert.ok(typeof ack.deletedAt === 'string');
    assert.ok(audit.events.some((e) => e.category === 'LOCATION_DELETE'));

    await assert.rejects(
      () => svc.softDelete(tenant(), LOC_ID),
      (err: unknown) => {
        assert.ok(err instanceof LocationsHttpException);
        assert.equal(err.getStatus(), 404);
        return true;
      },
    );
  });
});
