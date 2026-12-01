/**
 * @dcmp/database — convenience re-export of the generated Prisma Client.
 *
 * Package exports resolve to `src/generated/client` (see package.json).
 * Regenerate with `pnpm --filter @dcmp/database prisma:generate` before use.
 *
 * Staged SQL remains authoritative (ADR-034). Prisma does not enforce RLS.
 */

export { PrismaClient, Prisma } from './generated/client';
export type { PrismaClient as DatabaseClient } from './generated/client';
