#!/usr/bin/env node
/**
 * C1.1 cleanup — delete only deterministic fixture rows in dcmp_c11_password_recovery.
 * Does not truncate, drop DB, or remove migration ledger entries.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const VALIDATION_ROOT = resolve(__dirname, '..');
const DB = 'dcmp_c11_password_recovery';
const HOST = process.env.DCMP_FULLSCHEMA_PGHOST || '127.0.0.1';
const PORT = process.env.DCMP_FULLSCHEMA_PGPORT || '55432';
const USER = process.env.DCMP_FULLSCHEMA_PGUSER || 'dcmp_val_super';

const ORG_A = 'c11aaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'c11bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const USER_A = 'c11ccccc-cccc-4ccc-8ccc-cccccccccccc';
const USER_B = 'c11ddddd-dddd-4ddd-8ddd-dddddddddddd';

function resolvePsql() {
  const pgrootFile = join(VALIDATION_ROOT, '.tools', 'pgroot.txt');
  let pgroot = process.env.PGROOT;
  if (!pgroot && existsSync(pgrootFile)) pgroot = readFileSync(pgrootFile, 'utf8').trim();
  if (!pgroot) pgroot = join(VALIDATION_ROOT, '.tools', 'pgsql16', 'pgsql');
  return join(pgroot, 'bin', process.platform === 'win32' ? 'psql.exe' : 'psql');
}

function fail(msg) {
  console.error(`ERROR: ${msg}`);
  process.exit(1);
}

function psql(sql) {
  const psqlBin = resolvePsql();
  const env = { ...process.env, PGHOST: HOST, PGPORT: String(PORT), PGUSER: USER };
  delete env.PGDATABASE;
  const r = spawnSync(
    psqlBin,
    ['-h', HOST, '-p', String(PORT), '-U', USER, '-d', DB, '-v', 'ON_ERROR_STOP=1', '-Atc', sql],
    { env, encoding: 'utf8', maxBuffer: 5 * 1024 * 1024 },
  );
  if ((r.status ?? 1) !== 0) fail((r.stderr || r.stdout || 'psql failed').trim());
  return (r.stdout || '').trim();
}

function main() {
  const db = psql(`SELECT current_database()`);
  if (db !== DB) fail(`Refusing cleanup on ${db}`);

  psql(`
DELETE FROM public.password_recovery_tokens
 WHERE organization_id IN ('${ORG_A}','${ORG_B}')
    OR user_id IN ('${USER_A}','${USER_B}');

DELETE FROM public.refresh_idempotency_records
 WHERE organization_id IN ('${ORG_A}','${ORG_B}');

DELETE FROM public.user_session_tokens
 WHERE organization_id IN ('${ORG_A}','${ORG_B}');

DELETE FROM public.user_sessions
 WHERE organization_id IN ('${ORG_A}','${ORG_B}');

DELETE FROM public.users
 WHERE id IN ('${USER_A}','${USER_B}');

DELETE FROM public.organizations
 WHERE id IN ('${ORG_A}','${ORG_B}');
`);

  const remaining = psql(`
SELECT
  (SELECT count(*)::text FROM public.organizations WHERE id IN ('${ORG_A}','${ORG_B}')) || '|' ||
  (SELECT count(*)::text FROM public.users WHERE id IN ('${USER_A}','${USER_B}')) || '|' ||
  (SELECT count(*)::text FROM public.password_recovery_tokens
     WHERE organization_id IN ('${ORG_A}','${ORG_B}') OR user_id IN ('${USER_A}','${USER_B}'));
`);
  if (remaining !== '0|0|0') fail(`Cleanup incomplete: ${remaining}`);
  const ledger = psql(`SELECT count(*)::text FROM dcmp_migration.schema_migrations`);
  console.log(`SUCCESS: C1.1 fixtures deleted; ledger_rows=${ledger} (preserved)`);
}

main();
