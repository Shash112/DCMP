import pg from 'pg';

const { Client } = pg;
const DB = 'dcmp_c11_password_recovery';
const c = new Client({
  host: '127.0.0.1',
  port: 55432,
  user: 'dcmp_val_super',
  database: DB,
  connectionTimeoutMillis: 5000,
});
await c.connect();
const ledger = await c.query(
  `SELECT count(*)::int AS n FROM dcmp_migration.schema_migrations`,
);
const stages = await c.query(
  `SELECT filename FROM dcmp_migration.schema_migrations ORDER BY filename`,
);
const table = await c.query(
  `SELECT to_regclass('public.password_recovery_tokens') IS NOT NULL AS exists`,
);
const fns = await c.query(`
  SELECT p.proname
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'dcmp_security'
    AND p.proname IN (
      'create_password_recovery_token',
      'consume_password_recovery_and_reset'
    )
  ORDER BY 1`);
const rls = await c.query(`
  SELECT c.relrowsecurity, c.relforcerowsecurity
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname='public' AND c.relname='password_recovery_tokens'`);
const appId = await c.query(`
  SELECT current_user AS before;
`);
await c.query(`SET SESSION AUTHORIZATION dcmp_app`);
const asApp = await c.query(`
  SELECT current_user, session_user,
         NOT EXISTS (
           SELECT 1 FROM pg_roles WHERE rolname=current_user AND rolbypassrls
         ) AS no_bypass`);
await c.query(`RESET SESSION AUTHORIZATION`);
const protectedInventory = {};
for (const db of [
  'dcmp_validation',
  'dcmp_full_schema_b2',
  'dcmp_full_schema_validation',
  'dcmp_b5_tenant_isolation',
]) {
  const c2 = new Client({
    host: '127.0.0.1',
    port: 55432,
    user: 'dcmp_val_super',
    database: db,
    connectionTimeoutMillis: 5000,
  });
  await c2.connect();
  const t = await c2.query(
    `SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='public'`,
  );
  let ledgerN = 'n/a';
  try {
    const l = await c2.query(`SELECT count(*)::int AS n FROM dcmp_migration.schema_migrations`);
    ledgerN = l.rows[0].n;
  } catch {
    /* ignore */
  }
  protectedInventory[db] = { public_tables: t.rows[0].n, ledger_rows: ledgerN };
  await c2.end();
}
console.log(
  JSON.stringify(
    {
      database: DB,
      ledger_count: ledger.rows[0].n,
      stages: stages.rows.map((r) => r.filename),
      password_recovery_tokens: table.rows[0].exists,
      definer_functions: fns.rows.map((r) => r.proname),
      rls: rls.rows[0],
      dcmp_app: asApp.rows[0],
      protectedInventory,
    },
    null,
    2,
  ),
);
await c.end();
