import pg from 'pg';

const { Client } = pg;
const host = '127.0.0.1';
const port = 55432;
const user = 'dcmp_val_super';
const c = new Client({ host, port, user, database: 'postgres', connectionTimeoutMillis: 5000 });
await c.connect();
const v = await c.query('SHOW server_version');
const dbs = await c.query(`SELECT datname FROM pg_database WHERE datname LIKE 'dcmp%' ORDER BY 1`);
const names = dbs.rows.map((r) => r.datname);
const roles = await c.query(`SELECT rolname FROM pg_roles WHERE rolname LIKE 'dcmp%' ORDER BY 1`);
const protectedCounts = {};
for (const db of [
  'dcmp_validation',
  'dcmp_full_schema_b2',
  'dcmp_full_schema_validation',
  'dcmp_b5_tenant_isolation',
]) {
  if (!names.includes(db)) continue;
  const c2 = new Client({ host, port, user, database: db, connectionTimeoutMillis: 5000 });
  await c2.connect();
  const t = await c2.query(
    `SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='public'`,
  );
  let ledger = 'n/a';
  try {
    const l = await c2.query(`SELECT count(*)::int AS n FROM dcmp_migration.schema_migrations`);
    ledger = l.rows[0].n;
  } catch {
    /* ignore */
  }
  protectedCounts[db] = { public_tables: t.rows[0].n, ledger_rows: ledger };
  await c2.end();
}
console.log(
  JSON.stringify(
    {
      server_version: v.rows[0].server_version,
      host,
      port,
      databases: names,
      c11_exists: names.includes('dcmp_c11_password_recovery'),
      roles: roles.rows.map((r) => r.rolname),
      protected: protectedCounts,
    },
    null,
    2,
  ),
);
await c.end();
