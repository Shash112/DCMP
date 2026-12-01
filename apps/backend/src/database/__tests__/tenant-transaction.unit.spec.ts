import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import { TenantTransactionService } from '../tenant-context/tenant-transaction.service';
import type { PrismaService } from '../prisma.service';

const ORG = '22222222-2222-4222-8222-222222222222';

describe('TenantTransactionService (B4 unit)', () => {
  it('sets GUC with is_local=true on the transaction client before callback', async () => {
    const executeRawCalls: unknown[] = [];
    const tx = {
      $executeRaw: mock.fn(async (...args: unknown[]) => {
        executeRawCalls.push(args);
        return 0;
      }),
      $queryRaw: mock.fn(async () => [{ v: ORG }]),
    };

    let callbackSawTx: unknown;
    const prisma = {
      $transaction: mock.fn(async (fn: (client: typeof tx) => Promise<unknown>) => {
        return fn(tx);
      }),
    };

    const svc = new TenantTransactionService(prisma as unknown as PrismaService);
    const result = await svc.run(
      { organizationId: ORG, source: 'test_harness' },
      async (client) => {
        callbackSawTx = client;
        return 'ok';
      },
    );

    assert.equal(result, 'ok');
    assert.equal(callbackSawTx, tx);
    assert.equal(prisma.$transaction.mock.callCount(), 1);
    assert.equal(tx.$executeRaw.mock.callCount(), 1);
    // Tagged template first arg is TemplateStringsArray containing set_config + true
    const firstCall = executeRawCalls[0] as unknown[];
    assert.ok(Array.isArray(firstCall) && firstCall.length >= 2);
    const strings = firstCall[0] as TemplateStringsArray;
    const joined = Array.from(strings).join('?');
    assert.match(joined, /set_config/);
    assert.match(joined, /app\.current_organization_id/);
    assert.match(joined, /true/);
    assert.equal(firstCall[1], ORG);
  });

  it('rejects untrusted tenant context before opening a transaction', async () => {
    const prisma = {
      $transaction: mock.fn(async () => {
        throw new Error('should not open transaction');
      }),
    };
    const svc = new TenantTransactionService(prisma as unknown as PrismaService);
    await assert.rejects(
      () =>
        svc.run(
          { organizationId: ORG, source: 'header' as 'test_harness' },
          async () => null,
        ),
      /Untrusted/,
    );
    assert.equal(prisma.$transaction.mock.callCount(), 0);
  });

  it('propagates callback errors (transaction rollback is Prisma responsibility)', async () => {
    const prisma = {
      $transaction: mock.fn(async (fn: (client: { $executeRaw: () => Promise<number> }) => Promise<unknown>) => {
        return fn({
          $executeRaw: async () => 0,
        });
      }),
    };
    const svc = new TenantTransactionService(prisma as unknown as PrismaService);
    await assert.rejects(
      () =>
        svc.run({ organizationId: ORG, source: 'test_harness' }, async () => {
          throw new Error('boom');
        }),
      /boom/,
    );
  });
});
