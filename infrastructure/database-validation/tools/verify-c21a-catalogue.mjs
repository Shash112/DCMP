#!/usr/bin/env node
/**
 * DCMP Phase 2.2 C2.1a — Catalogue seed + SELECT grant verification.
 *
 * Target ONLY: dcmp_c2_rbac
 * Prepared for post-apply validation. Do not run until S17 is applied
 * under separate product-owner authorization.
 *
 * Usage (after authorized apply):
 *   node verify-c21a-catalogue.mjs --database dcmp_c2_rbac --confirm-database dcmp_c2_rbac
 *
 * Behavior:
 * - Read-only for catalogue/ledger/RLS assertions and privilege metadata checks.
 * - Issues denied DML probes as dcmp_app (INSERT/UPDATE/DELETE) that must fail with
 *   permission denied (SQLSTATE 42501).
 * - Uses a privileged inspector connection only to (1) create a disposable probe row
 *   for UPDATE/DELETE denial tests and (2) delete that exact probe key if an INSERT
 *   probe unexpectedly succeeds. Never deletes unrelated catalogue rows.
 * - Does NOT attempt live TRUNCATE (would wipe the table if privileges were wrong);
 *   TRUNCATE denial is asserted via has_table_privilege only.
 * - Never prints passwords.
 * - Refuses any database other than dcmp_c2_rbac.
 */

import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const VALIDATION_ROOT = resolve(__dirname, '..');
const ONLY_DB = 'dcmp_c2_rbac';
const MIG_DIR = join(VALIDATION_ROOT, 'full-schema', 'migrations');

/** Disposable keys — never overlap Matrix §7 / C2.0 catalogue keys. */
const PROBE_DML_KEY = 'customer.__c21a_verify_dml_probe__';
const PROBE_INSERT_KEY = 'customer.__c21a_verify_insert_probe__';

const EXPECTED_CUSTOMER_KEYS = [
  'customer.dashboard.read',
  'customer.settings.read',
  'customer.settings.update',
  'customer.domains.manage',
  'customer.locations.manage',
  'customer.departments.manage',
  'customer.assets.manage',
  'customer.users.read',
  'customer.users.invite',
  'customer.users.update',
  'customer.users.deactivate',
  'customer.roles.read',
  'customer.roles.manage',
  'customer.checklists.read',
  'customer.checklists.create',
  'customer.checklists.update',
  'customer.checklists.publish',
  'customer.checklists.archive',
  'customer.assignments.read',
  'customer.assignments.create',
  'customer.assignments.update',
  'customer.assignments.cancel',
  'customer.schedules.manage',
  'customer.inspections.read',
  'customer.inspections.execute',
  'customer.inspections.submit',
  'customer.inspections.review',
  'customer.inspections.approve',
  'customer.inspections.reject',
  'customer.inspections.reopen',
  'customer.inspection.evidence.read',
  'customer.inspection.evidence.upload',
  'customer.issues.read',
  'customer.issues.manage',
  'customer.issues.verify',
  'customer.audit.read',
  'customer.audit.export',
  'customer.reports.read',
  'customer.reports.export',
  'customer.notifications.manage',
  'customer.activity.read',
  'customer.license.read',
];

const EXPECTED_PLATFORM_KEYS = [
  'platform.dashboard.read',
  'platform.organizations.read',
  'platform.organizations.create',
  'platform.organizations.update',
  'platform.organizations.suspend',
  'platform.admins.manage',
  'platform.plans.manage',
  'platform.licenses.read',
  'platform.licenses.manage',
  'platform.devices.read',
  'platform.devices.manage',
  'platform.releases.manage',
  'platform.monitoring.read',
  'platform.logs.read',
  'platform.logs.error.read',
  'platform.logs.infrastructure.read',
  'platform.license.logs.read',
  'platform.device.logs.read',
  'platform.support.manage',
  'platform.support.access.request',
  'platform.support.access.approve',
  'platform.audit.read',
  'platform.audit.export',
  'platform.security.manage',
];

const EXPECTED_PLATFORM_ROLES = [
  'PLATFORM_SUPER_ADMIN',
  'PLATFORM_OPS_ADMIN',
  'PLATFORM_SUPPORT',
  'PLATFORM_AUDITOR',
];

const EXPECTED_STAGES = [
  'S00_roles_and_schemas.sql',
  'S01_stage1_foundation.sql',
  'S02_stage2_licensing_devices.sql',
  'S03_stage3_checklists.sql',
  'S04_stage4_assignments.sql',
  'S05_stage5_inspections.sql',
  'S06_stage6_issues_sync.sql',
  'S07_stage7_notifications_support_audit.sql',
  'S08_apply_rls.sql',
  'S09_grants_and_auth_helpers.sql',
  'S10_catalog_validate.sql',
  'S11_security_gap_closure.sql',
  'S12_ssa_definer_policies.sql',
  'S13_ssa_b64url_pad.sql',
  'S14_prisma_compat_uniques.sql',
  'S15_password_recovery_tokens.sql',
  'S16_password_recovery_idempotency_grants.sql',
  'S17_rbac_catalogue_seed_and_permissions_select_grant.sql',
  'S18_platform_role_permission_seed.sql',
  'S19_organizations_logo_url_update_grant.sql',
  'S20_organization_domains_lifecycle_and_domains_manage.sql',
];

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
    appUser: 'dcmp_app',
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
        console.log(
          `verify-c21a-catalogue.mjs\nRequired: --database ${ONLY_DB} --confirm-database ${ONLY_DB}\nDenied DML probes as dcmp_app; disposable probe cleanup via inspector. Never prints passwords.`,
        );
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

function lines(psql, cfg, user, database, sql) {
  const r = runPsql(psql, cfg, user, database, ['-Atc', sql]);
  if (r.status !== 0) {
    return { ok: false, values: [], err: (r.stderr || r.stdout).trim() };
  }
  const values = (r.stdout || '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  return { ok: true, values, err: '' };
}

function record(name, pass, detail = '') {
  RESULTS.push({ name, pass, detail });
  const mark = pass ? 'PASS' : 'FAIL';
  console.log(`${mark}: ${name}${detail ? ` — ${detail}` : ''}`);
}

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

/** True when psql failed with a PostgreSQL privilege denial (42501). */
function isPermissionDenied(r) {
  if ((r.status ?? 1) === 0) return false;
  const text = `${r.stderr || ''}\n${r.stdout || ''}`;
  return /42501/.test(text) || /permission denied/i.test(text);
}

function sqlLiteral(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

/** Delete exactly one probe key via inspector. Never uses LIKE or broad filters. */
function deleteExactProbeKey(psql, cfg, key) {
  return runPsql(psql, cfg, cfg.inspectorUser, cfg.database, [
    '-Atc',
    `DELETE FROM public.permissions WHERE key = ${sqlLiteral(key)};`,
  ]);
}

function main() {
  const cfg = parseArgs(process.argv.slice(2));
  if (!cfg.database || !cfg.confirmDatabase) fail('--database and --confirm-database are required');
  if (cfg.confirmDatabase !== cfg.database) {
    fail(`--confirm-database (${cfg.confirmDatabase}) must equal --database (${cfg.database})`);
  }
  if (cfg.database !== ONLY_DB) {
    fail(`Refusing database '${cfg.database}'. Only ${ONLY_DB} is permitted.`);
  }

  const psql = resolvePsql();
  console.log(`C2.1a verify target: ${cfg.database}@${cfg.host}:${cfg.port}`);

  // --- Catalogue counts and exact sets ---
  const custCount = scalar(psql, cfg, cfg.inspectorUser, cfg.database, 'SELECT count(*)::text FROM public.permissions;');
  record('Customer permission count = 42', custCount.ok && custCount.value === '42', custCount.value || custCount.err);

  const platCount = scalar(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    'SELECT count(*)::text FROM public.platform_permissions;',
  );
  record('Platform permission count = 24', platCount.ok && platCount.value === '24', platCount.value || platCount.err);

  const roleCount = scalar(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    'SELECT count(*)::text FROM public.platform_roles;',
  );
  record('Platform role count = 4', roleCount.ok && roleCount.value === '4', roleCount.value || roleCount.err);

  const custKeys = lines(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    'SELECT key FROM public.permissions ORDER BY key;',
  );
  const expectedCustSorted = [...EXPECTED_CUSTOMER_KEYS].sort();
  record(
    'Exact customer permission key set',
    custKeys.ok && JSON.stringify(custKeys.values) === JSON.stringify(expectedCustSorted),
    custKeys.ok ? `got ${custKeys.values.length}` : custKeys.err,
  );

  const platKeys = lines(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    'SELECT key FROM public.platform_permissions ORDER BY key;',
  );
  const expectedPlatSorted = [...EXPECTED_PLATFORM_KEYS].sort();
  record(
    'Exact platform permission key set',
    platKeys.ok && JSON.stringify(platKeys.values) === JSON.stringify(expectedPlatSorted),
    platKeys.ok ? `got ${platKeys.values.length}` : platKeys.err,
  );

  const roleNames = lines(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    'SELECT name FROM public.platform_roles ORDER BY name;',
  );
  const expectedRolesSorted = [...EXPECTED_PLATFORM_ROLES].sort();
  record(
    'Exact platform role name set',
    roleNames.ok && JSON.stringify(roleNames.values) === JSON.stringify(expectedRolesSorted),
    roleNames.ok ? roleNames.values.join(',') : roleNames.err,
  );

  const dupCust = scalar(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    'SELECT count(*)::text FROM (SELECT key FROM public.permissions GROUP BY key HAVING count(*) > 1) d;',
  );
  record('No duplicate customer keys', dupCust.ok && dupCust.value === '0', dupCust.value || dupCust.err);

  const dupPlat = scalar(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    'SELECT count(*)::text FROM (SELECT key FROM public.platform_permissions GROUP BY key HAVING count(*) > 1) d;',
  );
  record('No duplicate platform keys', dupPlat.ok && dupPlat.value === '0', dupPlat.value || dupPlat.err);

  const badCustNs = scalar(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    "SELECT count(*)::text FROM public.permissions WHERE key !~ '^customer\\.';",
  );
  record('Customer keys use customer.* namespace', badCustNs.ok && badCustNs.value === '0', badCustNs.value || badCustNs.err);

  const badPlatNs = scalar(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    "SELECT count(*)::text FROM public.platform_permissions WHERE key !~ '^platform\\.';",
  );
  record('Platform keys use platform.* namespace', badPlatNs.ok && badPlatNs.value === '0', badPlatNs.value || badPlatNs.err);

  // Post-S18 accepted state: exactly 55 platform_role_permissions (C2.1b seed).
  // C2.1a historically expected zero; that assertion is obsolete after S18.
  const platformMappings = scalar(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    'SELECT count(*)::text FROM public.platform_role_permissions;',
  );
  record(
    'Platform role_permissions count = 55 (S18)',
    platformMappings.ok && platformMappings.value === '55',
    platformMappings.value || platformMappings.err,
  );

  // --- Privileges as dcmp_app ---
  const sel = scalar(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    "SELECT has_table_privilege('dcmp_app','public.permissions','SELECT')::text;",
  );
  record('dcmp_app SELECT on permissions', sel.ok && sel.value === 'true', sel.value || sel.err);

  for (const priv of ['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) {
    const p = scalar(
      psql,
      cfg,
      cfg.inspectorUser,
      cfg.database,
      `SELECT has_table_privilege('dcmp_app','public.permissions','${priv}')::text;`,
    );
    record(`dcmp_app lacks ${priv} on permissions (ACL metadata)`, p.ok && p.value === 'false', p.value || p.err);
  }

  const appSelect = runPsql(psql, cfg, cfg.appUser, cfg.database, [
    '-Atc',
    'SELECT count(*)::text FROM public.permissions;',
  ]);
  record(
    'dcmp_app can SELECT permissions rows',
    appSelect.status === 0 && appSelect.stdout.trim() === '42',
    appSelect.status === 0 ? appSelect.stdout.trim() : (appSelect.stderr || appSelect.stdout).trim(),
  );

  // Disposable probe row for live UPDATE/DELETE denial (inspector-created; exact-key cleanup).
  deleteExactProbeKey(psql, cfg, PROBE_DML_KEY);
  deleteExactProbeKey(psql, cfg, PROBE_INSERT_KEY);
  const seedProbe = runPsql(psql, cfg, cfg.inspectorUser, cfg.database, [
    '-Atc',
    `INSERT INTO public.permissions (key, description) VALUES (${sqlLiteral(PROBE_DML_KEY)}, 'C2.1a disposable DML probe');`,
  ]);
  record(
    'Inspector seeded disposable DML probe row',
    seedProbe.status === 0,
    seedProbe.status === 0 ? PROBE_DML_KEY : (seedProbe.stderr || seedProbe.stdout).trim().slice(0, 160),
  );

  const appUpdate = runPsql(psql, cfg, cfg.appUser, cfg.database, [
    '-Atc',
    `UPDATE public.permissions SET description = 'denied' WHERE key = ${sqlLiteral(PROBE_DML_KEY)};`,
  ]);
  record(
    'dcmp_app UPDATE on permissions denied (live session)',
    isPermissionDenied(appUpdate),
    appUpdate.status === 0
      ? 'UNEXPECTED SUCCESS — UPDATE was allowed'
      : (appUpdate.stderr || appUpdate.stdout).trim().slice(0, 160),
  );

  const appDelete = runPsql(psql, cfg, cfg.appUser, cfg.database, [
    '-Atc',
    `DELETE FROM public.permissions WHERE key = ${sqlLiteral(PROBE_DML_KEY)};`,
  ]);
  record(
    'dcmp_app DELETE on permissions denied (live session)',
    isPermissionDenied(appDelete),
    appDelete.status === 0
      ? 'UNEXPECTED SUCCESS — DELETE was allowed'
      : (appDelete.stderr || appDelete.stdout).trim().slice(0, 160),
  );

  // Live TRUNCATE is intentionally NOT attempted: success would wipe the entire catalogue.
  record(
    'Live TRUNCATE probe skipped (unsafe if grant wrong); ACL metadata covers TRUNCATE',
    true,
    'has_table_privilege TRUNCATE=false asserted above',
  );

  const appInsert = runPsql(psql, cfg, cfg.appUser, cfg.database, [
    '-Atc',
    `INSERT INTO public.permissions (key, description) VALUES (${sqlLiteral(PROBE_INSERT_KEY)}, 'C2.1a insert probe');`,
  ]);
  if (appInsert.status === 0) {
    const cleanupInsert = deleteExactProbeKey(psql, cfg, PROBE_INSERT_KEY);
    record(
      'dcmp_app INSERT into permissions denied (live session)',
      false,
      `UNEXPECTED SUCCESS — INSERT was allowed; exact-key cleanup status=${cleanupInsert.status}`,
    );
  } else {
    record(
      'dcmp_app INSERT into permissions denied (live session)',
      isPermissionDenied(appInsert),
      (appInsert.stderr || appInsert.stdout).trim().slice(0, 160),
    );
  }

  const cleanupDml = deleteExactProbeKey(psql, cfg, PROBE_DML_KEY);
  record(
    'Disposable DML probe row removed (exact key only)',
    cleanupDml.status === 0,
    cleanupDml.status === 0 ? PROBE_DML_KEY : (cleanupDml.stderr || cleanupDml.stdout).trim().slice(0, 160),
  );

  const postProbeCount = scalar(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    'SELECT count(*)::text FROM public.permissions;',
  );
  record(
    'Customer permission count remains 42 after probe cleanup',
    postProbeCount.ok && postProbeCount.value === '42',
    postProbeCount.value || postProbeCount.err,
  );

  const leftoverProbes = scalar(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    `SELECT count(*)::text FROM public.permissions WHERE key IN (${sqlLiteral(PROBE_DML_KEY)}, ${sqlLiteral(PROBE_INSERT_KEY)});`,
  );
  record(
    'No leftover C2.1a probe keys in permissions',
    leftoverProbes.ok && leftoverProbes.value === '0',
    leftoverProbes.value || leftoverProbes.err,
  );

  const appPlat = runPsql(psql, cfg, cfg.appUser, cfg.database, [
    '-Atc',
    'SELECT count(*)::text FROM public.platform_permissions;',
  ]);
  record(
    'dcmp_app cannot SELECT platform_permissions',
    isPermissionDenied(appPlat),
    appPlat.status === 0
      ? 'UNEXPECTED SUCCESS'
      : (appPlat.stderr || appPlat.stdout).trim().slice(0, 160),
  );

  const appPlatRoles = runPsql(psql, cfg, cfg.appUser, cfg.database, [
    '-Atc',
    'SELECT count(*)::text FROM public.platform_roles;',
  ]);
  record(
    'dcmp_app cannot SELECT platform_roles',
    isPermissionDenied(appPlatRoles),
    appPlatRoles.status === 0
      ? 'UNEXPECTED SUCCESS'
      : (appPlatRoles.stderr || appPlatRoles.stdout).trim().slice(0, 160),
  );

  // --- Role attributes ---
  const attrs = scalar(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    "SELECT rolsuper::text||','||rolbypassrls::text FROM pg_roles WHERE rolname='dcmp_app';",
  );
  record('dcmp_app NOSUPERUSER/NOBYPASSRLS', attrs.ok && attrs.value === 'false,false', attrs.value || attrs.err);

  const owned = scalar(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    `SELECT count(*)::text FROM pg_class c
     JOIN pg_namespace n ON n.oid=c.relnamespace
     JOIN pg_roles r ON r.oid=c.relowner
     WHERE n.nspname='public' AND r.rolname='dcmp_app';`,
  );
  record('dcmp_app owns zero public relations', owned.ok && owned.value === '0', owned.value || owned.err);

  // --- RLS still forced on tenant role tables ---
  for (const t of ['roles', 'role_permissions', 'user_roles']) {
    const rls = scalar(
      psql,
      cfg,
      cfg.inspectorUser,
      cfg.database,
      `SELECT relrowsecurity::text||','||relforcerowsecurity::text FROM pg_class c
       JOIN pg_namespace n ON n.oid=c.relnamespace
       WHERE n.nspname='public' AND c.relname='${t}';`,
    );
    record(`FORCE RLS intact on ${t}`, rls.ok && rls.value === 'true,true', rls.value || rls.err);
  }

  // --- Ledger S00–S20 checksums ---
  const ledger = lines(
    psql,
    cfg,
    cfg.inspectorUser,
    cfg.database,
    // Column is sha256 (bootstrap 00_migration_ledger.sql / apply runner) — not "checksum".
    'SELECT filename||\'|\'||sha256 FROM dcmp_migration.schema_migrations ORDER BY filename;',
  );
  if (!ledger.ok) {
    record('Migration ledger readable', false, ledger.err);
  } else {
    record(
      'Ledger has 21 entries (S00–S20)',
      ledger.values.length === EXPECTED_STAGES.length,
      String(ledger.values.length),
    );
    const byName = new Map(ledger.values.map((row) => {
      const i = row.indexOf('|');
      return [row.slice(0, i), row.slice(i + 1).toLowerCase()];
    }));
    let allMatch = true;
    for (const name of EXPECTED_STAGES) {
      const path = join(MIG_DIR, name);
      if (!existsSync(path)) {
        record(`Ledger file present: ${name}`, false, 'missing from migrations/');
        allMatch = false;
        continue;
      }
      const fileSha = sha256File(path).toLowerCase();
      const ledSha = byName.get(name);
      const ok = ledSha === fileSha;
      if (!ok) allMatch = false;
      record(`SHA-256 match ${name}`, ok, ok ? 'ok' : `ledger=${ledSha} file=${fileSha}`);
    }
    record('All S00–S20 SHA-256 checksums match files', allMatch);
  }

  // Ensure migrations dir does not have unexpected extra S*.sql beyond expected when verifying
  if (existsSync(MIG_DIR)) {
    const onDisk = readdirSync(MIG_DIR)
      .filter((f) => /^S\d+_.*\.sql$/.test(f))
      .sort();
    const unexpected = onDisk.filter((f) => !EXPECTED_STAGES.includes(f));
    record('No unexpected migration files vs C2.1a expected set', unexpected.length === 0, unexpected.join(',') || 'none');
  }

  const failed = RESULTS.filter((r) => !r.pass);
  console.log('---');
  console.log(`Summary: ${RESULTS.length - failed.length}/${RESULTS.length} PASS`);
  if (failed.length) {
    console.error('FAILED checks:');
    for (const f of failed) console.error(` - ${f.name}`);
    process.exit(1);
  }
  console.log('SUCCESS: C2.1a catalogue verification passed.');
}

try {
  main();
} catch (e) {
  fail(e instanceof Error ? e.message : String(e));
}
