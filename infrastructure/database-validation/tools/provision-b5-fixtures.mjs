#!/usr/bin/env node
/**
 * B5 fixture provisioning — dcmp_b5_tenant_isolation ONLY.
 * Uses bootstrap role for inserts (orgs require elevated path).
 * Application tests must run as dcmp_app separately.
 * Never targets dcmp_validation / dcmp_full_schema_b2 / dcmp_full_schema_validation.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const VALIDATION_ROOT = resolve(__dirname, '..');
const DB = 'dcmp_b5_tenant_isolation';
const HOST = process.env.DCMP_FULLSCHEMA_PGHOST || '127.0.0.1';
const PORT = process.env.DCMP_FULLSCHEMA_PGPORT || '55432';
const USER = process.env.DCMP_FULLSCHEMA_PGUSER || 'dcmp_val_super';

const ORG_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const USER_A = 'a1111111-1111-4111-8111-111111111111';
const USER_B = 'b2222222-2222-4222-8222-222222222222';
const LOC_A = 'a3333333-3333-4333-8333-333333333333';
const LOC_B = 'b4444444-4444-4444-8444-444444444444';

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
  console.log(`Provisioning B5 fixtures in ${DB} as ${USER} (passwords never logged)`);

  // Idempotent upsert of deterministic fixtures
  psql(`
INSERT INTO public.organizations (id, org_code, display_name, status)
VALUES
  ('${ORG_A}', 'B5_ORG_A', 'B5 Organization A', 'ACTIVE'),
  ('${ORG_B}', 'B5_ORG_B', 'B5 Organization B', 'ACTIVE')
ON CONFLICT (id) DO UPDATE SET display_name = EXCLUDED.display_name, status = 'ACTIVE', deleted_at = NULL;

INSERT INTO public.users (id, organization_id, email, display_name, roles)
VALUES
  ('${USER_A}', '${ORG_A}', 'b5-user-a@example.test', 'B5 User A', ARRAY['inspector']::text[]),
  ('${USER_B}', '${ORG_B}', 'b5-user-b@example.test', 'B5 User B', ARRAY['inspector']::text[])
ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, display_name = EXCLUDED.display_name, deleted_at = NULL;

INSERT INTO public.locations (id, organization_id, code, name)
VALUES
  ('${LOC_A}', '${ORG_A}', 'B5_LOC_A', 'B5 Location A'),
  ('${LOC_B}', '${ORG_B}', 'B5_LOC_B', 'B5 Location B')
ON CONFLICT (id) DO UPDATE SET code = EXCLUDED.code, name = EXCLUDED.name, deleted_at = NULL;
`);

  const counts = psql(`
SELECT
  (SELECT count(*)::text FROM public.organizations WHERE id IN ('${ORG_A}','${ORG_B}')) || '|' ||
  (SELECT count(*)::text FROM public.users WHERE id IN ('${USER_A}','${USER_B}')) || '|' ||
  (SELECT count(*)::text FROM public.locations WHERE id IN ('${LOC_A}','${LOC_B}'));
`);
  console.log(`Fixture counts orgs|users|locations = ${counts}`);
  if (counts !== '2|2|2') fail(`Unexpected fixture counts: ${counts}`);
  console.log('SUCCESS: B5 fixtures provisioned');
  console.log(
    JSON.stringify({
      database: DB,
      orgA: ORG_A,
      orgB: ORG_B,
      userA: USER_A,
      userB: USER_B,
      locationA: LOC_A,
      locationB: LOC_B,
    }),
  );
}

main();
