import type { Prisma, PrismaClient } from '@dcmp/database';

/**
 * Interactive-transaction client: same connection as the GUC set_config call.
 * Domain code must use this client inside TenantTransactionService callbacks.
 */
export type TenantPrismaClient = Prisma.TransactionClient;

export type { Prisma, PrismaClient };
