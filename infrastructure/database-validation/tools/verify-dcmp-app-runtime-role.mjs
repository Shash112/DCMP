#!/usr/bin/env node
/**
 * DCMP Phase 2.2 B3 — Read-only runtime role verification for dcmp_app.
 *
 * Target only: dcmp_full_schema_b2
 * Never mutates roles, grants, ownership, or RLS.
 * Never prints passwords.
 *
 * Usage:
 *   node verify-dcmp-app-runtime-role.mjs --database dcmp_full_schema_b2 --confirm-database dcmp_full_schema_b2
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const VALIDATION_ROOT = resolve(__dirname, '..');
const ONLY_DB = 'dcmp_full_schema_b2';

const RESULTS = [];

function fail(msg) {
  console.error(`ERROR: ${msg}`);
  process.exit(1);
}

function parseArgs(argv) {
  const out = {
    database: null,
    confirmDatabase: null,
    host: process.env.DCMP_FULLSCHEMA_PGHOST || process.env.PGHOST || '127.0.0.1',
    port: process.env.DCMP_FULLSCHEMA_PGPORT || process.env.PGPORT || '55432',
    inspectorUser: process.env.DCMP_FULLSCHEMA_PGUSER || process.env.PGUSER || 'dcmp_val_super',
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    switch (a) {
      case '--database':
        out.database = next();
        break;
      case '--confirm-database':
        out.confirmDatabase = next();
        break;
      case '--host':
        out.host = next();
        break;
      case '--port':
        out.port = next();
        break;
      case '--user':
        out.inspectorUser = next();
        break;
      case '--help':
      case '-h':
        console.log(`verify-dcmp-app-runtime-role.mjs
Required: --database ${ONLY_DB} --confirm-database ${ONLY_DB}
Read-only. Never prints passwords.`);
        process.exit(0);
        break;
      default:
        fail(`Unknown argument: ${a}`);
    }
  }
  return out;
}

function resolvePsql() {
  const pgrootFile = join(VALIDATION_ROOT, '.tools', 'pgroot.txt');
  let pgroot = process.env.PGROOT;
  if (!pgroot && existsSync(pgrootFile)) pgroot = readFileSync(pgrootFile, 'utf8').trim();
  if (!pgroot) pgroot = join(VALIDATION_ROOT, '.tools', 'pgsql16', 'pgsql');
  const psql = join(pgroot, 'bin', process.platform === 'win32' ? 'psql.exe' : 'psql');
  if (!existsSync(psql)) fail(`psql not found at ${psql}`);
  return psql;
}

function runPsql(psql, cfg, user, database, args) {
  const env = { ...process.env, PGHOST: cfg.host, PGPORT: String(cfg.port), PGUSER: user };
  delete env.PGDATABASE;
  // Do not invent or log passwords; rely on local validation trust or caller env.
  const r = spawnSync(
    psql,
    ['-h', cfg.host, '-p', String(cfg.port), '-U', user, '-d', database, '-v', 'ON_ERROR_STOP=1', ...args],
    { env, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 },
  );
  return { status: r.status ?? 1, stdout: r.stdout || '', stderr: r.stderr || '' };
}

function scalar(psql, cfg, user, database, sql) {
  const r = runPsql(psql, cfg, user, database, ['-Atc', sql]);
  if (r.status !== 0) {
    return { ok: false, value: '', err: (r.stderr || r.stdout).trim() };
  }
  return { ok: true, value: (r.stdout || '').trim(), err: '' };
}

function record(name, status, detail = '') {
  RESULTS.push({ name, status, detail });
  console.log(`[${status}] ${name}${detail ? ` — ${detail}` : ''}`);
}

function assertPass(name, cond, detail = '') {
  record(name, cond ? 'PASS' : 'FAIL', detail);
  return !!cond;
}

function main() {
  const cfg = parseArgs(process.argv.slice(2));
  if (!cfg.database || !cfg.confirmDatabase) fail('--database and --confirm-database are required');
  if (cfg.database !== cfg.confirmDatabase) {
    fail(`--confirm-database (${cfg.confirmDatabase}) must equal --database (${cfg.database})`);
  }
  if (cfg.database !== ONLY_DB) fail(`Refusing database '${cfg.database}'. Only ${ONLY_DB} is permitted for B3.`);
  if (cfg.database === 'dcmp_validation' || cfg.database === 'dcmp_full_schema_validation') {
    fail(`Refusing forbidden database: ${cfg.database}`);
  }

  const psql = resolvePsql();
  console.log('--- DCMP B3 dcmp_app runtime role verification (read-only) ---');
  console.log(`host=${cfg.host} port=${cfg.port} database=${cfg.database} inspector=${cfg.inspectorUser}`);
  console.log('(passwords never logged; no mutations)');

  const ver = scalar(psql, cfg, cfg.inspectorUser, 'postgres', 'SELECT version();');
  if (!ver.ok || !/PostgreSQL 16\./.test(ver.value)) {
    fail(`Expected PostgreSQL 16.x: ${ver.err || ver.value}`);
  }
  console.log(ver.value);

  const id = scalar(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    `SELECT current_database() || '|' || (SELECT count(*)::text FROM dcmp_migration.schema_migrations)`,
  );
  if (!id.ok) fail(`Cannot identify target DB: ${id.err}`);
  const [dbName, ledgerCount] = id.value.split('|');
  if (dbName !== ONLY_DB) fail(`current_database()=${dbName}, expected ${ONLY_DB}`);
  if (Number(ledgerCount) !== 21) {
    record(
      'Target DB ledger row count',
      'FAIL',
      `expected 21 schema_migrations rows (S00–S20), found ${ledgerCount}`,
    );
  } else {
    record('Target DB identity + full-schema ledger present', 'PASS', `${dbName} ledger=${ledgerCount}`);
  }

  // 1. Role exists + attributes
  const attrs = scalar(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    `SELECT rolname
      ||'|'|| (NOT rolsuper)::int
      ||'|'|| (NOT rolcreatedb)::int
      ||'|'|| (NOT rolcreaterole)::int
      ||'|'|| (NOT rolreplication)::int
      ||'|'|| (NOT rolbypassrls)::int
      ||'|'|| rolcanlogin::int
      ||'|'|| (NOT rolinherit)::int
     FROM pg_roles WHERE rolname='dcmp_app'`,
  );
  assertPass('1. dcmp_app exists', attrs.ok && attrs.value.startsWith('dcmp_app|'), attrs.err || attrs.value);
  if (attrs.ok && attrs.value) {
    // Encoded as 1/0 flags: NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOREPLICATION, NOBYPASSRLS, LOGIN, NOINHERIT
    const parts = attrs.value.split('|');
    assertPass(
      '2. Least-privilege attributes (NOSUPERUSER/NOCREATEDB/NOCREATEROLE/NOREPLICATION/NOBYPASSRLS, LOGIN, NOINHERIT)',
      parts.slice(1).join('|') === '1|1|1|1|1|1|1',
      attrs.value,
    );
  }

  // 3. No elevated memberships
  const mem = scalar(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    `SELECT coalesce(string_agg(r.rolname, ',' ORDER BY r.rolname), '')
     FROM pg_auth_members am
     JOIN pg_roles m ON m.oid=am.member
     JOIN pg_roles r ON r.oid=am.roleid
     WHERE m.rolname='dcmp_app'`,
  );
  assertPass('3. No elevated role membership', mem.ok && mem.value === '', mem.value || mem.err);

  // 4. No table/schema ownership by dcmp_app
  const own = scalar(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    `SELECT count(*)::int
     FROM pg_class c
     JOIN pg_roles r ON r.oid=c.relowner
     WHERE r.rolname='dcmp_app' AND c.relkind IN ('r','S','v','m')`,
  );
  assertPass('5. dcmp_app owns no relations', own.ok && own.value === '0', own.value || own.err);

  // 5/6 RLS coverage on tenant tables (organization_id present)
  const rlsGap = scalar(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    `SELECT coalesce(string_agg(c.relname, ',' ORDER BY c.relname), '')
     FROM pg_class c
     JOIN pg_namespace n ON n.oid=c.relnamespace
     WHERE n.nspname='public' AND c.relkind='r'
       AND EXISTS (
         SELECT 1 FROM information_schema.columns col
         WHERE col.table_schema='public' AND col.table_name=c.relname AND col.column_name='organization_id'
       )
       AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity)`,
  );
  assertPass(
    '6. Tenant tables with organization_id have RLS+FORCE RLS',
    rlsGap.ok && rlsGap.value === '',
    rlsGap.value || rlsGap.err,
  );

  const orgRoot = scalar(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    `SELECT relrowsecurity::text||'|'||relforcerowsecurity::text
     FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
     WHERE n.nspname='public' AND c.relname='organizations'`,
  );
  assertPass(
    '6b. organizations (tenant root) has RLS+FORCE RLS',
    orgRoot.ok && orgRoot.value === 'true|true',
    orgRoot.value || orgRoot.err,
  );

  // 7 Migration privileges
  const mig = scalar(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    `SELECT has_schema_privilege('dcmp_app','public','CREATE')::text
      ||'|'|| has_schema_privilege('dcmp_app','dcmp_migration','USAGE')::text
      ||'|'|| has_schema_privilege('dcmp_app','dcmp_migration','CREATE')::text
      ||'|'|| has_database_privilege('dcmp_app', current_database(), 'CREATE')::text`,
  );
  assertPass(
    '7. No migration/schema CREATE privileges for dcmp_app',
    mig.ok && mig.value === 'false|false|false|false',
    mig.value || mig.err,
  );

  const ledger = scalar(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    `SELECT has_table_privilege('dcmp_app','dcmp_migration.schema_migrations','SELECT')::text
      ||'|'|| has_table_privilege('dcmp_app','dcmp_migration.schema_migrations','INSERT')::text
      ||'|'|| has_table_privilege('dcmp_app','dcmp_migration.schema_migrations','UPDATE')::text
      ||'|'|| has_table_privilege('dcmp_app','dcmp_migration.schema_migrations','DELETE')::text`,
  );
  assertPass(
    '8. No migration-ledger privileges for dcmp_app',
    ledger.ok && ledger.value === 'false|false|false|false',
    ledger.value || ledger.err,
  );

  // 9 Runtime grant snapshot (informational + partial asserts)
  const tenantCrud = scalar(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    `SELECT count(*)::int FROM information_schema.role_table_grants
     WHERE grantee='dcmp_app' AND table_schema='public' AND privilege_type='SELECT'`,
  );
  assertPass(
    '9. Runtime SELECT grants present on tenant-facing tables',
    tenantCrud.ok && Number(tenantCrud.value) >= 50,
    `select_grants=${tenantCrud.value}`,
  );

  const noOrgInsert = scalar(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    `SELECT has_table_privilege('dcmp_app','public.organizations','INSERT')::text
      ||'|'|| has_table_privilege('dcmp_app','public.organizations','DELETE')::text`,
  );
  assertPass(
    '9b. organizations INSERT/DELETE denied to dcmp_app',
    noOrgInsert.ok && noOrgInsert.value === 'false|false',
    noOrgInsert.value || noOrgInsert.err,
  );

  // 10 Direct login
  const login = scalar(
    psql,
    cfg,
    'dcmp_app',
    cfg.database,
    `SELECT current_user||'|'||session_user||'|'||current_database()`,
  );
  if (!login.ok) {
    record(
      '10. Direct dcmp_app login',
      'BLOCKED',
      login.err || 'authentication failed; set local trust or DCMP_APP credentials without printing them',
    );
  } else {
    assertPass(
      '10. Direct dcmp_app login (current_user=session_user=dcmp_app)',
      login.value === `dcmp_app|dcmp_app|${ONLY_DB}`,
      login.value,
    );
    const emptyGuc = scalar(
      psql,
      cfg,
      'dcmp_app',
      cfg.database,
      `SELECT coalesce(current_setting('app.current_organization_id', true), '')`,
    );
    record(
      '10b. Tenant GUC unset by default (no invented org)',
      emptyGuc.ok && emptyGuc.value === '' ? 'PASS' : emptyGuc.ok ? 'FAIL' : 'BLOCKED',
      emptyGuc.value || emptyGuc.err,
    );
    const deniedCreate = runPsql(psql, cfg, 'dcmp_app', cfg.database, [
      '-c',
      'CREATE TABLE public.b3_verify_should_fail(id int);',
    ]);
    assertPass(
      '10c. Direct login cannot CREATE TABLE in public',
      deniedCreate.status !== 0,
      (deniedCreate.stderr || deniedCreate.stdout).split(/\r?\n/)[0],
    );
    const deniedLedger = runPsql(psql, cfg, 'dcmp_app', cfg.database, [
      '-c',
      `INSERT INTO dcmp_migration.schema_migrations(filename,sha256,git_sha,environment,applied_by,duration_ms)
       VALUES('b3_probe', repeat('0',64), 'x', 'local-validation', 'dcmp_app', 0);`,
    ]);
    assertPass(
      '10d. Direct login cannot write migration ledger',
      deniedLedger.status !== 0,
      (deniedLedger.stderr || deniedLedger.stdout).split(/\r?\n/)[0],
    );
  }

  console.log('\n=== Summary ===');
  const failed = RESULTS.filter((r) => r.status === 'FAIL');
  const blocked = RESULTS.filter((r) => r.status === 'BLOCKED');
  const passed = RESULTS.filter((r) => r.status === 'PASS');
  console.log(`PASS=${passed.length} FAIL=${failed.length} BLOCKED=${blocked.length} TOTAL=${RESULTS.length}`);
  if (failed.length) {
    for (const f of failed) console.log(`FAIL: ${f.name} — ${f.detail}`);
    process.exit(1);
  }
  if (blocked.length) {
    for (const b of blocked) console.log(`BLOCKED: ${b.name} — ${b.detail}`);
    process.exit(2);
  }
  console.log('All executable B3 assertions passed.');
}

try {
  main();
} catch (e) {
  fail(e instanceof Error ? e.message : String(e));
}
