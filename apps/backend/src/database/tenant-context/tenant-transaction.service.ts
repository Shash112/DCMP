import { Injectable } from '@nestjs/common';
import { Prisma } from '@dcmp/database';
import { PrismaService } from '../prisma.service';
import type { TenantPrismaClient } from '../prisma.types';
import {
  assertTrustedTenantContext,
  type TrustedTenantContext,
} from './tenant-context.types';

export type TenantTransactionFn<T> = (tx: TenantPrismaClient) => Promise<T>;

/**
 * Transaction-scoped tenant context for Prisma + PostgreSQL RLS.
 *
 * Sets app.current_organization_id with set_config(..., true) on the same
 * interactive-transaction client used for subsequent tenant queries.
 */
@Injectable()
export class TenantTransactionService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Run `fn` inside an interactive transaction with tenant GUC applied.
   * Does not accept raw organization UUIDs without a TrustedTenantContext.
   */
  async run<T>(
    tenant: TrustedTenantContext,
    fn: TenantTransactionFn<T>,
    options?: {
      maxWait?: number;
      timeout?: number;
      isolationLevel?: Prisma.TransactionIsolationLevel;
    },
  ): Promise<T> {
    assertTrustedTenantContext(tenant);

    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`
          SELECT set_config(
            'app.current_organization_id',
            ${tenant.organizationId},
            true
          )
        `;
        return fn(tx);
      },
      {
        maxWait: options?.maxWait ?? 5_000,
        timeout: options?.timeout ?? 15_000,
        isolationLevel: options?.isolationLevel,
      },
    );
  }

  /**
   * Read current GUC via the provided transaction client (for tests / diagnostics).
   * Never invents a tenant id.
   */
  async readTenantGuc(tx: TenantPrismaClient): Promise<string> {
    const rows = await tx.$queryRaw<Array<{ v: string | null }>>`
      SELECT NULLIF(current_setting('app.current_organization_id', true), '') AS v
    `;
    return rows[0]?.v ?? '';
  }
}
