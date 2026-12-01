/**
 * Read-only Prisma compatibility smoke against dcmp_full_schema_validation.
 * Does not use db push / migrate deploy.
 */
const { PrismaClient } = require('./generated/client');
const fs = require('fs');
const path = require('path');

const prisma = new PrismaClient();

async function main() {
  const orgCount = await prisma.organizations.count();
  const userCount = await prisma.users.count();
  const templates = await prisma.checklist_templates.findMany({ take: 3 });
  const result = {
    status: 'PASSED',
    database: 'dcmp_full_schema_validation',
    orgCount,
    userCount,
    sampleTemplateCodes: templates.map((t) => t.code),
    modelsExpected: 63,
    notes: [
      'RLS/FORCE not enforced by Prisma Client itself; app must SET LOCAL tenant GUC',
      'Read-only smoke; no writes performed',
      'Did not run prisma db push',
    ],
  };
  const out = path.resolve(
    __dirname,
    '../../../infrastructure/database-validation/evidence/phase-2.1.19/prisma_compat_smoke.json',
  );
  fs.writeFileSync(out, JSON.stringify(result, null, 2));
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
