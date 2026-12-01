/**
 * Preload for C2.2-S1 permission-resolution Postgres integration tests.
 * Forces NODE_ENV=test (required for test_harness TrustedTenantContext).
 * Targets approved isolated DB only: dcmp_c2_rbac as dcmp_app.
 * Explicitly overrides ambient DATABASE_URL — do not rely on .env alone.
 */
const DB = 'dcmp_c2_rbac';
const APPROVED_URL = 'postgresql://dcmp_app@127.0.0.1:55432/dcmp_c2_rbac';

process.env.NODE_ENV = 'test';
process.env.DCMP_PRISMA_RUNTIME = 'true';
process.env.DATABASE_URL = process.env.DCMP_C22_RBAC_DATABASE_URL || APPROVED_URL;

const url = process.env.DATABASE_URL || '';
if (!url.includes('dcmp_app') || !url.includes(DB)) {
  throw new Error(
    `C2.2-S1 env refused: DATABASE_URL must use dcmp_app and ${DB} (got redacted host check failure)`,
  );
}
if (
  /dcmp_validation|dcmp_full_schema_b2|dcmp_full_schema_validation|dcmp_b5_tenant_isolation|dcmp_c11_password_recovery|dcmp_ci_placeholder/.test(
    url,
  )
) {
  throw new Error('C2.2-S1 env refused: protected or placeholder database in DATABASE_URL');
}
