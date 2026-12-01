/**
 * Read-only Prisma compatibility smoke against dcmp_full_schema_validation.
 * Does not use db push / migrate deploy.
 */
import { PrismaClient } from './generated/client/index.js';

const prisma = new PrismaClient();

async function main() {
  const orgCount = await prisma.organizations.count();
  const userCount = await prisma.users.count();
  const forceNote = 'RLS/FORCE not enforced by Prisma Client itself; app must SET LOCAL tenant GUC';
  const result = {
    status: 'PASSED',
    orgCount,
    userCount,
    modelsExpected: 63,
    notes: [forceNote, 'Read-only smoke; no writes performed'],
  };
  console.log(JSON.stringify(result, null, 2));
}

main()
  .catch((e) => {
    console.error(JSON.stringify({ status: 'FAILED', error: String(e) }));
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
