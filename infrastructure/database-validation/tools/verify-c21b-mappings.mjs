#!/usr/bin/env node
/**
 * C2.1b verification — exact-set, privileges, negative control, protected-DB exclusion.
 * Target: dcmp_c2_rbac only. Identity for reads: dcmp_val_super.
 *
 * NOTE: T13 performs an INSERT attempt as dcmp_migrator that must fail (no successful write).
 * Do not run this against live DB under strict no-write audit windows; use unit tests instead.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertInventoryIntegrity,
  BASELINE_CUSTOMER_ROLES,
  compareCustomerExactSet,
  EXPECTED_CUSTOMER_PAIR_COUNT,
  EXPECTED_INVENTORY_SHA256,
  sqlPairValues,
} from './c21b-mapping-exact-set.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const VALIDATION_ROOT = resolve(__dirname, '..');
const DB = 'dcmp_c2_rbac';
const HOST = process.env.DCMP_FULLSCHEMA_PGHOST || '127.0.0.1';
const PORT = process.env.DCMP_FULLSCHEMA_PGPORT || '55432';
const USER = process.env.DCMP_FULLSCHEMA_PGUSER || 'dcmp_val_super';
const INV_PATH = join(VALIDATION_ROOT, 'full-schema/generated/c21b_mapping_inventory.json');
const ORG_A = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

let pass = 0;
let fail = 0;

function record(name, ok, detail = '') {
  if (ok) {
    pass += 1;
    console.log(`PASS ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    fail += 1;
    console.error(`FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function resolvePsql() {
  const pgrootFile = join(VALIDATION_ROOT, '.tools', 'pgroot.txt');
  let pgroot = process.env.PGROOT;
  if (!pgroot && existsSync(pgrootFile)) pgroot = readFileSync(pgrootFile, 'utf8').trim();
  if (!pgroot) pgroot = join(VALIDATION_ROOT, '.tools', 'pgsql16', 'pgsql');
  return join(pgroot, 'bin', process.platform === 'win32' ? 'psql.exe' : 'psql');
}

function psql(sql, { user = USER, database = DB, allowFail = false } = {}) {
  const env = { ...process.env, PGHOST: HOST, PGPORT: String(PORT), PGUSER: user };
  delete env.PGDATABASE;
  const r = spawnSync(
    resolvePsql(),
    ['-h', HOST, '-p', String(PORT), '-U', user, '-d', database, '-v', 'ON_ERROR_STOP=1', '-Atc', sql],
    { env, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 },
  );
  if ((r.status ?? 1) !== 0) {
    if (allowFail) return { ok: false, out: (r.stderr || r.stdout || '').trim() };
    throw new Error((r.stderr || r.stdout || 'psql failed').trim());
  }
  return { ok: true, out: (r.stdout || '').trim() };
}

function loadInventoryOrFail() {
  if (!existsSync(INV_PATH)) {
    throw new Error(`inventory missing: ${INV_PATH}`);
  }
  let inv;
  try {
    inv = JSON.parse(readFileSync(INV_PATH, 'utf8'));
  } catch (e) {
    throw new Error(`inventory malformed JSON: ${e.message}`);
  }
  return assertInventoryIntegrity(inv, { expectedSha256: EXPECTED_INVENTORY_SHA256 });
}

function fetchOrgCustomerRows(orgId) {
  const roleList = BASELINE_CUSTOMER_ROLES.map((r) => `'${r}'`).join(',');
  const out = psql(`
SELECT r.organization_id::text || E'\\t' || r.name || E'\\t' || p.key || E'\\t' || r.id::text
FROM public.role_permissions rp
JOIN public.roles r ON r.id = rp.role_id AND r.organization_id = rp.organization_id
JOIN public.permissions p ON p.id = rp.permission_id
WHERE r.organization_id = '${orgId}'
  AND r.name IN (${roleList})
ORDER BY r.name, p.key;
`).out;
  if (!out) return [];
  return out.split(/\r?\n/).filter(Boolean).map((line) => {
    const [organization_id, role, permission_key, role_id] = line.split('\t');
    return { organization_id, role, permission_key, role_id };
  });
}

function assertOrgCustomerExactSet(label, orgId, customerPairs) {
  const roleCount = psql(`
SELECT count(*)::text FROM public.roles
WHERE organization_id = '${orgId}'
  AND name IN (${BASELINE_CUSTOMER_ROLES.map((r) => `'${r}'`).join(',')});
`).out;
  record(`${label} baseline roles 7`, roleCount === '7', roleCount);

  const rows = fetchOrgCustomerRows(orgId);
  const cmp = compareCustomerExactSet(customerPairs, rows, { organizationId: orgId });
  record(
    `${label} customer exact-set`,
    cmp.ok,
    `count=${cmp.actualCount} missing=${cmp.missing.length} extras=${cmp.extras.length} dups=${cmp.duplicates.length} invalidRole=${cmp.invalidRole.length} wrongOrg=${cmp.wrongOrgCount}`,
  );
  // Preserve explicit pair-count expectation alongside exact-set
  record(`${label} customer mappings ${EXPECTED_CUSTOMER_PAIR_COUNT}`, cmp.actualCount === EXPECTED_CUSTOMER_PAIR_COUNT, String(cmp.actualCount));
  return cmp;
}

function main() {
  let integrity;
  try {
    integrity = loadInventoryOrFail();
  } catch (e) {
    record('inventory integrity', false, e.message);
    console.log(`\nSUMMARY ${pass} PASS / ${fail} FAIL`);
    process.exit(1);
  }
  record('inventory sha256', true, integrity.digest);

  const { customerPairs, platformPairs } = integrity;

  const ledger = psql(`SELECT count(*)::text FROM dcmp_migration.schema_migrations`).out;
  record('ledger 21', ledger === '21', ledger);

  const prp = psql(`SELECT count(*)::text FROM public.platform_role_permissions`).out;
  record('platform mappings 55', prp === '55', prp);

  const platValues = sqlPairValues(platformPairs);
  const platMissing = psql(`
SELECT count(*)::text FROM (VALUES ${platValues}) AS pairs(role_name, permission_key)
WHERE NOT EXISTS (
  SELECT 1 FROM platform_role_permissions prp
  JOIN platform_roles r ON r.id=prp.role_id
  JOIN platform_permissions p ON p.id=prp.permission_id
  WHERE r.name=pairs.role_name AND p.key=pairs.permission_key);
`).out;
  const platExtras = psql(`
SELECT count(*)::text FROM platform_role_permissions prp
JOIN platform_roles r ON r.id=prp.role_id
JOIN platform_permissions p ON p.id=prp.permission_id
WHERE NOT EXISTS (
  SELECT 1 FROM (VALUES ${platValues}) AS pairs(role_name, permission_key)
  WHERE pairs.role_name=r.name AND pairs.permission_key=p.key);
`).out;
  record('platform exact-set', platMissing === '0' && platExtras === '0', `missing=${platMissing} extras=${platExtras}`);

  const cmpA = assertOrgCustomerExactSet('orgA', ORG_A, customerPairs);
  const cmpB = assertOrgCustomerExactSet('orgB', ORG_B, customerPairs);

  // Cross-org isolation: role ids must not be shared
  const shared = psql(`
SELECT count(*)::text FROM public.roles a
JOIN public.roles b ON a.name = b.name AND a.id = b.id
WHERE a.organization_id = '${ORG_A}' AND b.organization_id = '${ORG_B}';
`).out;
  record('orgA/orgB distinct role ids', shared === '0', shared);

  // Ensure orgA exact-set cannot be satisfied by orgB rows (negative isolation)
  const cross = compareCustomerExactSet(customerPairs, fetchOrgCustomerRows(ORG_B), {
    organizationId: ORG_A,
  });
  record(
    'orgA exact-set rejects orgB ownership rows',
    !cross.ok && cross.wrongOrgCount === EXPECTED_CUSTOMER_PAIR_COUNT,
    `wrongOrg=${cross.wrongOrgCount}`,
  );

  const totalCust = psql(`SELECT count(*)::text FROM role_permissions`).out;
  // Post-S20: 163 customer pairs × 2 baseline orgs = 326 (was 322 pre-S20).
  record('customer total 326', totalCust === '326', totalCust);

  const priv = psql(`
SELECT
  has_table_privilege('dcmp_app','public.permissions','SELECT')::text || ',' ||
  has_table_privilege('dcmp_app','public.permissions','INSERT')::text || ',' ||
  has_table_privilege('dcmp_app','public.permissions','UPDATE')::text || ',' ||
  has_table_privilege('dcmp_app','public.permissions','DELETE')::text || ',' ||
  has_table_privilege('dcmp_app','public.platform_role_permissions','INSERT')::text || ',' ||
  has_table_privilege('dcmp_app','public.platform_permissions','SELECT')::text;
`).out;
  record('dcmp_app privilege posture', priv === 'true,false,false,false,false,false', priv);

  const flags = psql(`
SELECT string_agg(rolname || '=' || rolsuper::text || '/' || rolbypassrls::text, ',' ORDER BY rolname)
FROM pg_roles WHERE rolname IN ('dcmp_app','dcmp_migrator','dcmp_platform_admin');
`).out;
  record(
    'no BYPASSRLS on app/migrator/padmin',
    flags === 'dcmp_app=false/false,dcmp_migrator=false/false,dcmp_platform_admin=false/false',
    flags,
  );

  const force = psql(`
SELECT relname || '=' || relforcerowsecurity::text
FROM pg_class WHERE relname IN ('roles','role_permissions') ORDER BY 1;
`).out;
  record('FORCE RLS preserved', force.includes('roles=true') && force.includes('role_permissions=true'), force);

  // T13 negative control: dcmp_migrator insert into roles must fail under FORCE RLS
  const neg = psql(
    `INSERT INTO public.roles (organization_id, name, description)
     VALUES ('${ORG_A}', 'NEG_CONTROL_ROLE', 'should fail');`,
    { user: 'dcmp_migrator', allowFail: true },
  );
  record('T13 migrator INSERT denied', !neg.ok, neg.ok ? 'unexpected success' : 'denied as expected');

  for (const [pdb, expect] of [
    ['dcmp_full_schema_b2', '15'],
    ['dcmp_b5_tenant_isolation', '15'],
    ['dcmp_c11_password_recovery', '17'],
  ]) {
    const c = psql(`SELECT count(*)::text FROM dcmp_migration.schema_migrations`, {
      database: pdb,
    }).out;
    record(`protected ${pdb} ledger`, c === expect, c);
  }

  // Silence unused if somehow empty
  void cmpA;
  void cmpB;

  console.log(`\nSUMMARY ${pass} PASS / ${fail} FAIL`);
  if (fail > 0) process.exit(1);
  console.log('SUCCESS: C2.1b verification passed');
}

main();
