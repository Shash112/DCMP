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

const role = await c.query(`
  SELECT rolname, rolcanlogin, rolbypassrls, rolsuper
  FROM pg_roles WHERE rolname = 'dcmp_sec_definer'`);

const colPrivs = await c.query(`
  SELECT privilege_type, column_name
  FROM information_schema.column_privileges
  WHERE table_schema = 'public'
    AND table_name = 'refresh_idempotency_records'
    AND grantee = 'dcmp_sec_definer'
  ORDER BY privilege_type, column_name`);

const tablePrivs = await c.query(`
  SELECT privilege_type
  FROM information_schema.table_privileges
  WHERE table_schema = 'public'
    AND table_name = 'refresh_idempotency_records'
    AND grantee = 'dcmp_sec_definer'
  ORDER BY 1`);

const policies = await c.query(`
  SELECT polname, polcmd, polroles::regrole[] AS roles
  FROM pg_policy
  WHERE polrelid = 'public.refresh_idempotency_records'::regclass
  ORDER BY polname`);

const exec = await c.query(`
  SELECT has_function_privilege(
    'dcmp_sec_definer',
    'public.invalidate_refresh_idempotency(uuid,uuid)',
    'EXECUTE'
  ) AS definer_exec,
  has_function_privilege(
    'dcmp_app',
    'public.invalidate_refresh_idempotency(uuid,uuid)',
    'EXECUTE'
  ) AS app_exec`);

const membership = await c.query(`
  SELECT COUNT(*)::int AS n
  FROM pg_auth_members m
  JOIN pg_roles r ON r.oid = m.roleid
  JOIN pg_roles u ON u.oid = m.member
  WHERE r.rolname = 'dcmp_sec_definer'
    AND u.rolname IN ('dcmp_app','dcmp_platform_admin','dcmp_audit_writer','dcmp_cleanup')`);

const appExtra = await c.query(`
  SELECT privilege_type, column_name
  FROM information_schema.column_privileges
  WHERE table_schema='public' AND table_name='refresh_idempotency_records'
    AND grantee='dcmp_app'
    AND privilege_type IN ('SELECT','UPDATE')
    AND column_name = 'invalidated_at'
  LIMIT 5`);

// Probe: SET SESSION AUTHORIZATION dcmp_sec_definer cannot login as session user from app,
// but we can test privileges via has_* functions above.

const protectedInv = {};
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
  protectedInv[db] = { public_tables: t.rows[0].n, ledger_rows: ledgerN };
  await c2.end();
}

console.log(
  JSON.stringify(
    {
      database: DB,
      ledger_count: ledger.rows[0].n,
      stages: stages.rows.map((r) => r.filename),
      dcmp_sec_definer: role.rows[0],
      column_privileges: colPrivs.rows,
      table_privileges_for_definer: tablePrivs.rows,
      policies: policies.rows,
      execute: exec.rows[0],
      runtime_members_of_definer: membership.rows[0].n,
      dcmp_app_invalidated_at_sample: appExtra.rows,
      protectedInventory: protectedInv,
    },
    null,
    2,
  ),
);
await c.end();
