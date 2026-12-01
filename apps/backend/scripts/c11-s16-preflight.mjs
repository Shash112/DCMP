import pg from 'pg';
import { createHash } from 'crypto';
import { readFileSync, readdirSync } from 'fs';
import { join, dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const { Client } = pg;
const __dirname = dirname(fileURLToPath(import.meta.url));
const MIG = resolve(__dirname, '../../../infrastructure/database-validation/full-schema/migrations');
const PROP = resolve(
  __dirname,
  '../../../infrastructure/database-validation/full-schema/proposals/S16_password_recovery_idempotency_grants.sql',
);
const STAGES = [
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
];

function sha256File(p) {
  return createHash('sha256').update(readFileSync(p)).digest('hex');
}

const host = '127.0.0.1';
const port = 55432;
const user = 'dcmp_val_super';
const c = new Client({ host, port, user, database: 'postgres', connectionTimeoutMillis: 5000 });
await c.connect();
const v = await c.query('SHOW server_version');
const dbs = await c.query(`SELECT datname FROM pg_database WHERE datname LIKE 'dcmp%' ORDER BY 1`);
const names = dbs.rows.map((r) => r.datname);
const out = {
  server_version: v.rows[0].server_version,
  c11_exists: names.includes('dcmp_c11_password_recovery'),
  databases: names,
};

if (out.c11_exists) {
  const c11 = new Client({
    host,
    port,
    user,
    database: 'dcmp_c11_password_recovery',
    connectionTimeoutMillis: 5000,
  });
  await c11.connect();
  const ledger = await c11.query(
    `SELECT filename, sha256 FROM dcmp_migration.schema_migrations ORDER BY filename`,
  );
  out.ledger_count = ledger.rows.length;
  out.ledger_files = ledger.rows.map((r) => r.filename);
  const mismatches = [];
  for (const row of ledger.rows) {
    if (!STAGES.includes(row.filename)) {
      mismatches.push({ filename: row.filename, issue: 'unexpected_in_ledger' });
      continue;
    }
    const fileHash = sha256File(join(MIG, row.filename));
    if (fileHash !== row.sha256) {
      mismatches.push({
        filename: row.filename,
        issue: 'checksum_mismatch',
        ledger: row.sha256,
        file: fileHash,
      });
    }
  }
  for (const s of STAGES) {
    if (!ledger.rows.some((r) => r.filename === s)) {
      mismatches.push({ filename: s, issue: 'missing_from_ledger' });
    }
  }
  out.checksum_mismatches = mismatches;
  await c11.end();
}

out.protected = {};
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
  let ledgerN = 'n/a';
  try {
    const l = await c2.query(`SELECT count(*)::int AS n FROM dcmp_migration.schema_migrations`);
    ledgerN = l.rows[0].n;
  } catch {
    /* ignore */
  }
  out.protected[db] = { public_tables: t.rows[0].n, ledger_rows: ledgerN };
  await c2.end();
}

const prop = readFileSync(PROP, 'utf8');
out.s16_proposal = {
  has_table_level_grant: /GRANT\s+(SELECT|UPDATE)\s+ON\s+public\.refresh_idempotency_records/i.test(
    prop,
  ),
  has_col_select: /GRANT SELECT \(organization_id, session_id, invalidated_at\)/.test(prop),
  has_col_update: /GRANT UPDATE \(invalidated_at\)/.test(prop),
  has_execute: /GRANT EXECUTE ON FUNCTION public\.invalidate_refresh_idempotency/.test(prop),
  has_rls_sel: /sec_definer_refresh_idem_sel/.test(prop),
  has_rls_upd: /sec_definer_refresh_idem_upd/.test(prop),
  grants_dcmp_app: /TO dcmp_app/.test(prop),
};

const migFiles = readdirSync(MIG).filter((f) => f.endsWith('.sql'));
out.migrations_dir_has_s16 = migFiles.includes('S16_password_recovery_idempotency_grants.sql');

console.log(JSON.stringify(out, null, 2));
await c.end();
