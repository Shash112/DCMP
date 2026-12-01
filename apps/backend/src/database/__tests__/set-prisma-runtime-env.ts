/**
 * Preload for Prisma runtime integration tests.
 * Uses local validation trust auth as dcmp_app against dcmp_full_schema_b2.
 * Does not print secrets. Does not use elevated roles.
 *
 * Always targets dcmp_full_schema_b2 unless DCMP_PRISMA_INTEGRATION_DATABASE_URL is set
 * (explicit override for harnesses — must still be dcmp_app + allowlisted DB).
 */
process.env.DCMP_PRISMA_RUNTIME = 'true';
process.env.DATABASE_URL =
  process.env.DCMP_PRISMA_INTEGRATION_DATABASE_URL ||
  'postgresql://dcmp_app@127.0.0.1:55432/dcmp_full_schema_b2';
