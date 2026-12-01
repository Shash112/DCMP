#!/usr/bin/env node
/**
 * C1.1 fixture provisioning — dcmp_c11_password_recovery ONLY.
 * Bootstrap identity: dcmp_val_super. Application tests run as dcmp_app.
 */
import { randomBytes, scryptSync } from 'node:crypto';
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
const INITIAL_PASSWORD = 'C11InitialPass!';

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 32).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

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
  const identity = psql(`SELECT current_database() || '|' || version()`);
  if (!identity.startsWith(`${DB}|`) || !/PostgreSQL 16\./.test(identity)) {
    fail(`Unexpected target: ${identity}`);
  }
  const passwordHash = hashPassword(INITIAL_PASSWORD);
  // Never log passwordHash or plaintext password.
  console.log(`Provisioning C1.1 fixtures in ${DB} as ${USER}`);

  psql(`
INSERT INTO public.organizations (id, org_code, display_name, status, data_region)
VALUES
  ('${ORG_A}', 'C11_ORG_A', 'C11 Organization A', 'ACTIVE', 'us-east-1'),
  ('${ORG_B}', 'C11_ORG_B', 'C11 Organization B', 'ACTIVE', 'us-east-1')
ON CONFLICT (id) DO UPDATE SET display_name = EXCLUDED.display_name, status = 'ACTIVE', deleted_at = NULL;

INSERT INTO public.users (id, organization_id, email, display_name, password_hash, roles, deleted_at)
VALUES
  ('${USER_A}', '${ORG_A}', 'c11-user-a@example.test', 'C11 User A', '${passwordHash.replace(/'/g, "''")}', ARRAY['inspector']::text[], NULL),
  ('${USER_B}', '${ORG_B}', 'c11-user-b@example.test', 'C11 User B', '${passwordHash.replace(/'/g, "''")}', ARRAY['inspector']::text[], NULL)
ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email,
      display_name = EXCLUDED.display_name,
      password_hash = EXCLUDED.password_hash,
      deleted_at = NULL;
`);

  const counts = psql(`
SELECT
  (SELECT count(*)::text FROM public.organizations WHERE id IN ('${ORG_A}','${ORG_B}')) || '|' ||
  (SELECT count(*)::text FROM public.users WHERE id IN ('${USER_A}','${USER_B}'));
`);
  if (counts !== '2|2') fail(`Unexpected fixture counts: ${counts}`);
  console.log('SUCCESS: C1.1 fixtures provisioned (password material not logged)');
  console.log(
    JSON.stringify({
      database: DB,
      orgA: ORG_A,
      orgB: ORG_B,
      userA: USER_A,
      userB: USER_B,
      emailA: 'c11-user-a@example.test',
      emailB: 'c11-user-b@example.test',
      initialPasswordHint: 'see test constants C11_INITIAL_PASSWORD',
    }),
  );
}

main();
