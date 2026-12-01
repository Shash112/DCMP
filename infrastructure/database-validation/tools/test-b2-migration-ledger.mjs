#!/usr/bin/env node
/**
 * DCMP Phase 2.2 B2 — automated safety tests for migration ledger + apply runner.
 * Uses disposable allowlisted databases only. Never touches dcmp_validation.
 */

import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const VALIDATION_ROOT = resolve(__dirname, '..');
const REPO_ROOT = resolve(VALIDATION_ROOT, '..', '..');
const RUNNER = join(__dirname, 'apply-full-schema-migrations.mjs');
const MIG_DIR = join(VALIDATION_ROOT, 'full-schema', 'migrations');
const BOOTSTRAP = join(VALIDATION_ROOT, 'full-schema', 'bootstrap', '00_migration_ledger.sql');

const HOST = process.env.DCMP_FULLSCHEMA_PGHOST || '127.0.0.1';
const PORT = process.env.DCMP_FULLSCHEMA_PGPORT || '55432';
const USER = process.env.DCMP_FULLSCHEMA_PGUSER || 'dcmp_val_super';

const RESULTS = [];

function resolvePsql() {
  const pgrootFile = join(VALIDATION_ROOT, '.tools', 'pgroot.txt');
  let pgroot = process.env.PGROOT;
  if (!pgroot && existsSync(pgrootFile)) pgroot = readFileSync(pgrootFile, 'utf8').trim();
  if (!pgroot) pgroot = join(VALIDATION_ROOT, '.tools', 'pgsql16', 'pgsql');
  return join(pgroot, 'bin', process.platform === 'win32' ? 'psql.exe' : 'psql');
}

const PSQL = resolvePsql();

function psql(database, args, input) {
  const env = { ...process.env, PGHOST: HOST, PGPORT: String(PORT), PGUSER: USER };
  delete env.PGDATABASE;
  return spawnSync(
    PSQL,
    ['-h', HOST, '-p', String(PORT), '-U', USER, '-d', database, '-v', 'ON_ERROR_STOP=1', ...args],
    { env, encoding: 'utf8', input, maxBuffer: 20 * 1024 * 1024 },
  );
}

function psqlAt(database, sql) {
  const r = psql(database, ['-Atc', sql]);
  return { status: r.status ?? 1, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}

function dropDb(name) {
  psql('postgres', [
    '-c',
    `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='${name}' AND pid <> pg_backend_pid();`,
  ]);
  psql('postgres', ['-c', `DROP DATABASE IF EXISTS ${name};`]);
}

function createDb(name) {
  dropDb(name);
  const r = psql('postgres', ['-c', `CREATE DATABASE ${name} OWNER ${USER};`]);
  if ((r.status ?? 1) !== 0) throw new Error(`CREATE DATABASE ${name} failed: ${r.stderr}`);
}

function runApply(database, extraArgs = [], envExtra = {}) {
  const args = [
    RUNNER,
    '--database',
    database,
    '--confirm-database',
    database,
    '--host',
    HOST,
    '--port',
    String(PORT),
    '--user',
    USER,
    ...extraArgs,
  ];
  const env = { ...process.env, ...envExtra };
  // Ensure secrets that might exist are not echoed by our assertions later
  const r = spawnSync(process.execPath, args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    env,
    maxBuffer: 20 * 1024 * 1024,
  });
  const combined = `${r.stdout || ''}\n${r.stderr || ''}`;
  return {
    status: r.status ?? 1,
    stdout: r.stdout || '',
    stderr: r.stderr || '',
    combined,
  };
}

function record(name, pass, detail = '') {
  RESULTS.push({ name, pass, detail });
  const mark = pass ? 'PASS' : 'FAIL';
  console.log(`[${mark}] ${name}${detail ? ` — ${detail}` : ''}`);
}

function assert(name, cond, detail = '') {
  record(name, !!cond, detail);
  return !!cond;
}

function copyMigrations(dest) {
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });
  cpSync(MIG_DIR, dest, { recursive: true });
}

function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function main() {
  console.log('=== B2 migration ledger tests ===');
  console.log(`host=${HOST} port=${PORT} user=${USER}`);
  console.log('(passwords never logged)');

  const ver = psqlAt('postgres', 'SELECT version();');
  if (ver.status !== 0 || !/PostgreSQL 16\./.test(ver.out)) {
    console.error('PostgreSQL 16 required:', ver.out || ver.err);
    process.exit(2);
  }

  // Preserve auth DB identity
  const authTables = psqlAt(
    'dcmp_validation',
    `SELECT count(*)::int FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r'`,
  );
  const authCountBefore = Number(authTables.out);

  const DB = 'dcmp_full_schema_b2';
  const DB_FAIL = 'dcmp_b2_mig_test_fail';
  const DB_EMPTY = 'dcmp_b2_mig_test_empty';
  const DB_TEST = 'dcmp_b2_mig_test';

  // --- 1+2 Bootstrap ---
  createDb(DB_EMPTY);
  let r = runApply(DB_EMPTY, ['--create-database']); // db exists; bootstrap only path via dry? need apply that stops on empty pending after bootstrap
  // Fresh empty: apply will try S00–S14. For bootstrap-only check, run bootstrap SQL directly first.
  dropDb(DB_EMPTY);
  createDb(DB_EMPTY);
  let br = psql(DB_EMPTY, ['-f', BOOTSTRAP]);
  assert('1. Fresh database bootstrap creates the ledger', br.status === 0, br.stderr || '');
  let le = psqlAt(
    DB_EMPTY,
    `SELECT count(*) FROM information_schema.columns WHERE table_schema='dcmp_migration' AND table_name='schema_migrations'`,
  );
  assert('1b. Ledger table has expected columns present', Number(le.out) >= 7, le.out);

  br = psql(DB_EMPTY, ['-f', BOOTSTRAP]);
  assert('2. Bootstrap is repeatable', br.status === 0, br.stderr || '');

  // --- 3 Unexpected ledger structure ---
  psql(DB_EMPTY, [
    '-c',
    `DROP TABLE dcmp_migration.schema_migrations; CREATE TABLE dcmp_migration.schema_migrations (id int PRIMARY KEY);`,
  ]);
  br = psql(DB_EMPTY, ['-f', BOOTSTRAP]);
  assert(
    '3. Unexpected existing ledger structure causes failure',
    br.status !== 0 && /unexpected structure/i.test(`${br.stdout}\n${br.stderr}`),
    (br.stderr || br.stdout || '').slice(0, 200),
  );

  // --- 4+5+6 Fresh apply S00–S14 ---
  createDb(DB);
  r = runApply(DB, ['--create-database']);
  assert('4. Fresh database applies S00–S14', r.status === 0, r.stderr.slice(0, 300));

  const ledgerCount = psqlAt(DB, `SELECT count(*)::int FROM dcmp_migration.schema_migrations`);
  assert('5. All 15 migration records present', Number(ledgerCount.out) === 15, ledgerCount.out);

  const rows = psqlAt(
    DB,
    `SELECT filename || '=' || sha256 FROM dcmp_migration.schema_migrations ORDER BY filename`,
  );
  let checksumOk = true;
  for (const line of rows.out.split(/\r?\n/).filter(Boolean)) {
    const [fn, hash] = line.split('=');
    const fileHash = sha256(join(MIG_DIR, fn));
    if (fileHash !== hash) {
      checksumOk = false;
      console.log(`  mismatch ${fn}`);
    }
  }
  assert('6. Every ledger checksum matches file', checksumOk);

  // --- 7 Idempotent second run ---
  r = runApply(DB);
  assert(
    '7. Second execution performs no migration SQL',
    r.status === 0 && /Database is current/i.test(r.combined),
    r.stderr.slice(0, 200),
  );

  // --- 8 Checksum mismatch (fixture copy; do not modify historical files) ---
  const fixtureDir = join(tmpdir(), `dcmp-b2-mig-fixture-${Date.now()}`);
  copyMigrations(fixtureDir);
  const targetFile = join(fixtureDir, 'S14_prisma_compat_uniques.sql');
  writeFileSync(targetFile, `${readFileSync(targetFile, 'utf8')}\n-- fixture checksum change\n`, 'utf8');
  r = runApply(DB, ['--migrations-dir', fixtureDir]);
  assert(
    '8. Checksum mismatch fails closed',
    r.status !== 0 && /Checksum mismatch/i.test(r.combined),
    r.stderr.slice(0, 250),
  );

  // --- 9 Unknown ledger entry ---
  createDb(DB_TEST);
  // bootstrap + insert unknown then try apply with real migrations
  psql(DB_TEST, ['-f', BOOTSTRAP]);
  psql(DB_TEST, [
    '-c',
    `INSERT INTO dcmp_migration.schema_migrations
      (filename, sha256, applied_at, git_sha, environment, applied_by, duration_ms)
     VALUES ('ZZ_unknown.sql', repeat('a', 64), now(), 'test', 'local-validation', 'test', 0);`,
  ]);
  r = runApply(DB_TEST);
  assert(
    '9. Unknown ledger entry fails closed',
    r.status !== 0 && /Unknown ledger entry/i.test(r.combined),
    r.stderr.slice(0, 250),
  );

  // --- 10 Missing stage file ---
  const missingDir = join(tmpdir(), `dcmp-b2-mig-missing-${Date.now()}`);
  copyMigrations(missingDir);
  rmSync(join(missingDir, 'S05_stage5_inspections.sql'), { force: true });
  createDb(DB_FAIL);
  r = runApply(DB_FAIL, ['--migrations-dir', missingDir, '--create-database']);
  assert(
    '10. Missing stage file fails before applying',
    r.status !== 0 && /Missing expected stage file/i.test(r.combined),
    r.stderr.slice(0, 250),
  );
  const earlyLedger = psqlAt(DB_FAIL, `SELECT count(*)::int FROM dcmp_migration.schema_migrations`);
  // bootstrap may have run only if discoverStages runs before bootstrap — discover is before ensure/bootstrap in main
  // Looking at main: discoverStages before ensureDatabase — so missing file fails before any SQL. Ledger may not exist.
  const earlyExists = psqlAt(
    DB_FAIL,
    `SELECT COALESCE((SELECT 1 FROM information_schema.tables WHERE table_schema='dcmp_migration' AND table_name='schema_migrations'), 0)`,
  );
  assert(
    '10b. Missing stage aborts before ledger/migrations applied',
    earlyExists.out === '0' || Number(earlyLedger.out) === 0,
    `ledger_exists=${earlyExists.out} rows=${earlyLedger.out}`,
  );

  // --- 11 Existing schema objects + empty ledger ---
  createDb(DB_EMPTY);
  psql(DB_EMPTY, ['-c', `CREATE TABLE public.preexisting_obj (id int);`]);
  r = runApply(DB_EMPTY);
  assert(
    '11. Existing schema objects with empty ledger cause failure',
    r.status !== 0 && /empty migration ledger/i.test(r.combined),
    r.stderr.slice(0, 250),
  );

  // --- 12+13 Failed migration: no ledger row; stop subsequent ---
  const failDir = join(tmpdir(), `dcmp-b2-mig-failstage-${Date.now()}`);
  copyMigrations(failDir);
  // Make S02 fail with a hard error after S00/S01 would succeed — use empty DB and poison S02
  writeFileSync(
    join(failDir, 'S02_stage2_licensing_devices.sql'),
    `-- fixture fail stage\n\\set ON_ERROR_STOP on\nDO $$ BEGIN RAISE EXCEPTION 'B2_FIXTURE_FAIL_S02'; END $$;\n`,
    'utf8',
  );
  createDb(DB_FAIL);
  r = runApply(DB_FAIL, ['--migrations-dir', failDir, '--create-database']);
  assert(
    '12/13. Failed migration stops and reports stage',
    r.status !== 0 && /S02_stage2_licensing_devices\.sql/i.test(r.combined),
    r.stderr.slice(0, 300),
  );
  const failRows = psqlAt(
    DB_FAIL,
    `SELECT coalesce(string_agg(filename, ',' ORDER BY filename), '') FROM dcmp_migration.schema_migrations`,
  );
  assert(
    '12. Failed migration does not receive successful ledger record',
    !failRows.out.includes('S02_stage2_licensing_devices.sql'),
    failRows.out,
  );
  assert(
    '13. Failed stage stops subsequent execution',
    !failRows.out.includes('S03_stage3_checklists.sql') &&
      failRows.out.includes('S00_roles_and_schemas.sql') &&
      failRows.out.includes('S01_stage1_foundation.sql'),
    failRows.out,
  );

  // --- 14 Refuse dcmp_validation ---
  r = runApply('dcmp_validation');
  assert(
    '14. dcmp_validation is rejected as a target',
    r.status !== 0 && /dcmp_validation/i.test(r.combined),
    r.stderr.slice(0, 200),
  );

  // --- 15 Credentials never in logs (scan successful apply output) ---
  r = runApply(DB);
  const secretPatterns = [
    /dcmp_val_migrator/i,
    /dcmp_val_app/i,
    /dcmp_val_padmin/i,
    /dcmp_val_audit/i,
    /dcmp_val_cleanup/i,
    /password\s*=\s*\S+/i,
    /PGPASSWORD=/i,
  ];
  const leaked = secretPatterns.some((re) => re.test(r.combined));
  assert('15. Database credentials never appear in logs', !leaked);

  // Auth DB preserved
  const authAfter = psqlAt(
    'dcmp_validation',
    `SELECT count(*)::int FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r'`,
  );
  assert(
    'Auth DB dcmp_validation preserved (table count unchanged)',
    Number(authAfter.out) === authCountBefore,
    `before=${authCountBefore} after=${authAfter.out}`,
  );

  // Cleanup disposable fixtures (keep dcmp_full_schema_b2 as successful validation evidence)
  dropDb(DB_TEST);
  dropDb(DB_EMPTY);
  dropDb(DB_FAIL);
  rmSync(fixtureDir, { recursive: true, force: true });
  rmSync(missingDir, { recursive: true, force: true });
  rmSync(failDir, { recursive: true, force: true });

  const failed = RESULTS.filter((x) => !x.pass);
  console.log('\n=== Summary ===');
  console.log(`Passed: ${RESULTS.filter((x) => x.pass).length}/${RESULTS.length}`);
  if (failed.length) {
    for (const f of failed) console.log(`FAIL: ${f.name} — ${f.detail}`);
    process.exit(1);
  }
  console.log('All B2 tests passed.');
}

try {
  main();
} catch (e) {
  console.error(e);
  process.exit(1);
}
