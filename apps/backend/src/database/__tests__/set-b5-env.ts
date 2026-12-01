/**
 * Preload for B5 two-tenant isolation tests.
 * Forces NODE_ENV=test (required for test_harness TrustedTenantContext).
 * Targets approved isolated DB only.
 */
process.env.NODE_ENV = 'test';
process.env.DCMP_PRISMA_RUNTIME = 'true';
process.env.DATABASE_URL =
  process.env.DCMP_B5_DATABASE_URL ||
  'postgresql://dcmp_app@127.0.0.1:55432/dcmp_b5_tenant_isolation';
