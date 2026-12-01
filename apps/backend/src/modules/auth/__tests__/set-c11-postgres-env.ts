/**
 * Must load via `node --import` BEFORE AuthModule evaluates AUTH_STORE_DRIVER.
 * Forces password-recovery Postgres tests onto the approved C1.1 disposable DB only.
 * Never falls back to dcmp_validation or other protected databases.
 */
const C11 = 'dcmp_c11_password_recovery';

process.env.AUTH_STORE_DRIVER = 'postgres';
process.env.NODE_ENV = 'test';
process.env.AUTH_ALLOW_LOCAL_KEYS = 'true';
process.env.DCMP_PASSWORD_RECOVERY_NOTIFIER = 'test_capture';
process.env.DCMP_VALIDATION_PGHOST = '127.0.0.1';
process.env.DCMP_VALIDATION_PGPORT = '55432';
process.env.DCMP_VALIDATION_PGDATABASE = C11;
process.env.DCMP_VALIDATION_PGUSER = 'dcmp_val_super';
delete process.env.DCMP_PUBLIC_ORIGIN;
process.env.DCMP_PRISMA_RUNTIME = 'false';

if (process.env.DCMP_VALIDATION_PGDATABASE !== C11) {
  throw new Error('C1.1 env refused: database must be dcmp_c11_password_recovery');
}
