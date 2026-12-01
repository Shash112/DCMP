/**
 * Milestone D-lite dual-connection env preload for MP-P2-08 HTTP proof.
 *
 * Must load via `node --import` BEFORE AppModule / AuthModule evaluate drivers.
 *
 * AuthStore → PostgreSQL dcmp_validation (DCMP_VALIDATION_*).
 * Prisma    → dcmp_app @ dcmp_c2_rbac (DATABASE_URL).
 * Prisma runtime ON (unlike set-postgres-env.ts which forces false).
 *
 * Does not modify set-postgres-env.ts or weaken auth regression protection.
 * Credentials are never embedded; trust-auth local URL only.
 */
process.env.NODE_ENV = 'test';
process.env.AUTH_STORE_DRIVER = 'postgres';
process.env.AUTH_ALLOW_LOCAL_KEYS = 'true';
process.env.DCMP_PRISMA_RUNTIME = 'true';
delete process.env.DCMP_PUBLIC_ORIGIN;

process.env.DCMP_VALIDATION_PGHOST = process.env.DCMP_VALIDATION_PGHOST || '127.0.0.1';
process.env.DCMP_VALIDATION_PGPORT = process.env.DCMP_VALIDATION_PGPORT || '55432';
process.env.DCMP_VALIDATION_PGDATABASE = 'dcmp_validation';
process.env.DCMP_VALIDATION_PGUSER = process.env.DCMP_VALIDATION_PGUSER || 'dcmp_val_super';

const APPROVED_PRISMA_URL = 'postgresql://dcmp_app@127.0.0.1:55432/dcmp_c2_rbac';
process.env.DATABASE_URL = process.env.DCMP_D_LITE_DATABASE_URL || APPROVED_PRISMA_URL;

const authDb = process.env.DCMP_VALIDATION_PGDATABASE || '';
if (authDb !== 'dcmp_validation') {
  throw new Error(
    `D-lite env refused: auth database must be dcmp_validation (got '${authDb}')`,
  );
}

const dLitePrismaUrl = process.env.DATABASE_URL || '';
if (!dLitePrismaUrl.includes('dcmp_app') || !dLitePrismaUrl.includes('dcmp_c2_rbac')) {
  throw new Error(
    'D-lite env refused: DATABASE_URL must use dcmp_app and dcmp_c2_rbac',
  );
}
if (
  /dcmp_full_schema_b2|dcmp_full_schema_validation|dcmp_b5_tenant_isolation|dcmp_c11_password_recovery|dcmp_ci_placeholder/.test(
    dLitePrismaUrl,
  )
) {
  throw new Error('D-lite env refused: protected or placeholder database in DATABASE_URL');
}
if (dLitePrismaUrl.includes('dcmp_validation')) {
  throw new Error(
    'D-lite env refused: Prisma DATABASE_URL must not point at dcmp_validation',
  );
}
if (process.env.DCMP_PRISMA_RUNTIME !== 'true') {
  throw new Error('D-lite env refused: DCMP_PRISMA_RUNTIME must be true');
}
if (process.env.AUTH_STORE_DRIVER !== 'postgres') {
  throw new Error('D-lite env refused: AUTH_STORE_DRIVER must be postgres');
}
