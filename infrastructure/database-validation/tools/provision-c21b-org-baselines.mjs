#!/usr/bin/env node
/**
 * C2.1b Option A — Customer baseline provisioning on dcmp_c2_rbac ONLY.
 * Identity: dcmp_val_super. Never Nest/dcmp_app.
 * Authority: D-C21B-IMPL + mapping inventory (163 customer pairs after P3-M3.1 S20).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const VALIDATION_ROOT = resolve(__dirname, '..');
const ROOT = resolve(VALIDATION_ROOT, '../..');
const DB = 'dcmp_c2_rbac';
const HOST = process.env.DCMP_FULLSCHEMA_PGHOST || '127.0.0.1';
const PORT = process.env.DCMP_FULLSCHEMA_PGPORT || '55432';
const USER = process.env.DCMP_FULLSCHEMA_PGUSER || 'dcmp_val_super';
const INV_PATH = join(
  VALIDATION_ROOT,
  'full-schema/generated/c21b_mapping_inventory.json',
);

const ORG_A = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const BASELINE_ROLES = [
  'ORG_OWNER',
  'ORG_ADMIN',
  'ORG_MANAGER',
  'ORG_SUPERVISOR',
  'CHECKLIST_AUTHOR',
  'EMPLOYEE',
  'ORG_AUDITOR',
];

const FORBIDDEN = new Set([
  'dcmp_validation',
  'dcmp_full_schema_b2',
  'dcmp_b5_tenant_isolation',
  'dcmp_c11_password_recovery',
  'postgres',
  'template0',
  'template1',
]);

function fail(msg) {
  console.error(`ERROR: ${msg}`);
  process.exit(1);
}

function resolvePsql() {
  const pgrootFile = join(VALIDATION_ROOT, '.tools', 'pgroot.txt');
  let pgroot = process.env.PGROOT;
  if (!pgroot && existsSync(pgrootFile)) pgroot = readFileSync(pgrootFile, 'utf8').trim();
  if (!pgroot) pgroot = join(VALIDATION_ROOT, '.tools', 'pgsql16', 'pgsql');
  return join(pgroot, 'bin', process.platform === 'win32' ? 'psql.exe' : 'psql');
}

function psql(sql, { user = USER, database = DB } = {}) {
  if (database !== DB || FORBIDDEN.has(database)) fail(`refusing database ${database}`);
  if (user !== 'dcmp_val_super' && user !== 'dcmp_migrator') {
    // negative-control calls may use migrator intentionally
  }
  const env = { ...process.env, PGHOST: HOST, PGPORT: String(PORT), PGUSER: user };
  delete env.PGDATABASE;
  const r = spawnSync(
    resolvePsql(),
    ['-h', HOST, '-p', String(PORT), '-U', user, '-d', database, '-v', 'ON_ERROR_STOP=1', '-Atc', sql],
    { env, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 },
  );
  if ((r.status ?? 1) !== 0) fail((r.stderr || r.stdout || 'psql failed').trim());
  return (r.stdout || '').trim();
}

function sqlLit(s) {
  return `'${String(s).replace(/'/g, "''")}'`;
}

function bootstrapOrgSql(orgId, customerPairs) {
  const roleInserts = BASELINE_ROLES.map(
    (name) =>
      `INSERT INTO public.roles (organization_id, name, description)
       VALUES (${sqlLit(orgId)}::uuid, ${sqlLit(name)}, ${sqlLit(`C2.1b baseline ${name}`)})
       ON CONFLICT (organization_id, name) DO NOTHING;`,
  ).join('\n');

  const pairValues = customerPairs
    .map((p) => `(${sqlLit(p.role)}, ${sqlLit(p.permission_key)})`)
    .join(',\n');

  return `
BEGIN;
${roleInserts}

INSERT INTO public.role_permissions (organization_id, role_id, permission_id)
SELECT ${sqlLit(orgId)}::uuid, r.id, p.id
FROM (VALUES
${pairValues}
) AS pairs(role_name, permission_key)
JOIN public.roles r
  ON r.organization_id = ${sqlLit(orgId)}::uuid AND r.name = pairs.role_name
JOIN public.permissions p
  ON p.key = pairs.permission_key
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Mandatory exact-set: count
DO $v$
DECLARE
  n int;
  missing int;
  extras int;
  nroles int;
BEGIN
  SELECT count(*) INTO nroles FROM public.roles
   WHERE organization_id = ${sqlLit(orgId)}::uuid
     AND name IN (${BASELINE_ROLES.map(sqlLit).join(',')});
  IF nroles <> 7 THEN
    RAISE EXCEPTION 'C2.1b bootstrap: expected 7 baseline roles for %, found %', ${sqlLit(orgId)}, nroles;
  END IF;

  SELECT count(*) INTO n
  FROM public.role_permissions rp
  JOIN public.roles r ON r.organization_id = rp.organization_id AND r.id = rp.role_id
  WHERE r.organization_id = ${sqlLit(orgId)}::uuid
    AND r.name IN (${BASELINE_ROLES.map(sqlLit).join(',')});
  IF n <> 163 THEN
    RAISE EXCEPTION 'C2.1b bootstrap: expected 163 mappings for %, found %', ${sqlLit(orgId)}, n;
  END IF;

  SELECT count(*) INTO missing
  FROM (VALUES
${pairValues}
  ) AS pairs(role_name, permission_key)
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.role_permissions rp
    JOIN public.roles r ON r.organization_id = rp.organization_id AND r.id = rp.role_id
    JOIN public.permissions p ON p.id = rp.permission_id
    WHERE r.organization_id = ${sqlLit(orgId)}::uuid
      AND r.name = pairs.role_name AND p.key = pairs.permission_key
  );
  IF missing <> 0 THEN
    RAISE EXCEPTION 'C2.1b bootstrap: % inventory pairs missing for %', missing, ${sqlLit(orgId)};
  END IF;

  SELECT count(*) INTO extras
  FROM public.role_permissions rp
  JOIN public.roles r ON r.organization_id = rp.organization_id AND r.id = rp.role_id
  JOIN public.permissions p ON p.id = rp.permission_id
  WHERE r.organization_id = ${sqlLit(orgId)}::uuid
    AND r.name IN (${BASELINE_ROLES.map(sqlLit).join(',')})
    AND NOT EXISTS (
      SELECT 1 FROM (VALUES
${pairValues}
      ) AS pairs(role_name, permission_key)
      WHERE pairs.role_name = r.name AND pairs.permission_key = p.key
    );
  IF extras <> 0 THEN
    RAISE EXCEPTION 'C2.1b bootstrap: % unapproved pairs for %', extras, ${sqlLit(orgId)};
  END IF;
END;
$v$;
COMMIT;
`;
}

function main() {
  if (USER !== 'dcmp_val_super') fail(`refusing user ${USER}; Option A requires dcmp_val_super`);
  if (!existsSync(INV_PATH)) fail(`missing inventory ${INV_PATH}`);
  const inv = JSON.parse(readFileSync(INV_PATH, 'utf8'));
  if (inv.customer.length !== 163) fail(`customer pairs ${inv.customer.length}`);

  const ident = psql(`SELECT current_database() || '|' || current_user || '|' || version()`);
  if (!ident.startsWith(`${DB}|dcmp_val_super|`) || !/PostgreSQL 16\./.test(ident)) {
    fail(`unexpected identity: ${ident}`);
  }

  console.log(`Provisioning C2.1b customer baselines in ${DB} as ${USER}`);

  psql(`
INSERT INTO public.organizations (id, org_code, display_name, status, data_region)
VALUES
  ('${ORG_A}', 'C21B_ORG_A', 'C2.1b Fixture Organization A', 'ACTIVE', 'us-east-1'),
  ('${ORG_B}', 'C21B_ORG_B', 'C2.1b Fixture Organization B', 'ACTIVE', 'us-east-1')
ON CONFLICT (id) DO UPDATE
  SET display_name = EXCLUDED.display_name, status = 'ACTIVE', deleted_at = NULL;
`);

  psql(bootstrapOrgSql(ORG_A, inv.customer));
  psql(bootstrapOrgSql(ORG_B, inv.customer));

  // Idempotency: second bootstrap must not grow
  psql(bootstrapOrgSql(ORG_A, inv.customer));

  const counts = psql(`
SELECT
  (SELECT count(*)::text FROM public.platform_role_permissions) || '|' ||
  (SELECT count(*)::text FROM public.roles WHERE organization_id='${ORG_A}' AND name IN (${BASELINE_ROLES.map(sqlLit).join(',')})) || '|' ||
  (SELECT count(*)::text FROM public.role_permissions rp JOIN public.roles r ON r.id=rp.role_id AND r.organization_id=rp.organization_id WHERE r.organization_id='${ORG_A}' AND r.name IN (${BASELINE_ROLES.map(sqlLit).join(',')})) || '|' ||
  (SELECT count(*)::text FROM public.roles WHERE organization_id='${ORG_B}' AND name IN (${BASELINE_ROLES.map(sqlLit).join(',')})) || '|' ||
  (SELECT count(*)::text FROM public.role_permissions rp JOIN public.roles r ON r.id=rp.role_id AND r.organization_id=rp.organization_id WHERE r.organization_id='${ORG_B}' AND r.name IN (${BASELINE_ROLES.map(sqlLit).join(',')})) || '|' ||
  (SELECT count(*)::text FROM public.role_permissions);
`);
  if (counts !== '55|7|163|7|163|326') fail(`unexpected counts ${counts}`);

  // Isolation: no shared role ids
  const shared = psql(`
SELECT count(*)::text FROM public.roles a
JOIN public.roles b ON a.name = b.name AND a.id = b.id
WHERE a.organization_id='${ORG_A}' AND b.organization_id='${ORG_B}';
`);
  if (shared !== '0') fail(`shared role ids across orgs: ${shared}`);

  console.log('SUCCESS: C2.1b customer baselines provisioned');
  console.log(
    JSON.stringify({
      database: DB,
      user: USER,
      orgA: ORG_A,
      orgB: ORG_B,
      platformMappings: 55,
      customerMappingsPerOrg: 163,
      customerMappingsTotal: 326,
      completeBaselineOneOrg: 218,
    }),
  );
}

main();
