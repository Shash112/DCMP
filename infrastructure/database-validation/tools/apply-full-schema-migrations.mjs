#!/usr/bin/env node
/**
 * DCMP Phase 2.2 / Phase 3 — Full-schema staged SQL apply runner (S00–S20)
 *
 * Authority: infrastructure/database-validation/full-schema/migrations/
 * Ledger:   dcmp_migration.schema_migrations (bootstrap, not part of S00–S20)
 *
 * Usage:
 *   node apply-full-schema-migrations.mjs --database dcmp_full_schema_b2 --confirm-database dcmp_full_schema_b2
 *
 * Never targets dcmp_validation. Never prints passwords.
 */

import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const TOOLS_DIR = __dirname;
const VALIDATION_ROOT = resolve(TOOLS_DIR, '..');
const DEFAULT_MIG_DIR = join(VALIDATION_ROOT, 'full-schema', 'migrations');
const BOOTSTRAP_SQL = join(
  VALIDATION_ROOT,
  'full-schema',
  'bootstrap',
  '00_migration_ledger.sql',
);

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

const ALLOWED_DATABASES = new Set([
  'dcmp_full_schema_validation',
  'dcmp_full_schema_b2',
  'dcmp_b2_mig_test',
  'dcmp_b2_mig_test_empty',
  'dcmp_b2_mig_test_fail',
  'dcmp_b5_tenant_isolation',
  'dcmp_c11_password_recovery',
  'dcmp_c2_rbac',
]);

const FORBIDDEN_DATABASES = new Set(['dcmp_validation', 'postgres', 'template0', 'template1']);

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
    user: process.env.DCMP_FULLSCHEMA_PGUSER || process.env.PGUSER || 'dcmp_val_super',
    migrationsDir: DEFAULT_MIG_DIR,
    environment: process.env.DCMP_MIGRATION_ENVIRONMENT || 'local-validation',
    gitSha: null,
    createDb: false,
    skipCreateDb: false,
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      i += 1;
      return argv[i];
    };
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
        out.user = next();
        break;
      case '--migrations-dir':
        out.migrationsDir = resolve(next());
        break;
      case '--environment':
        out.environment = next();
        break;
      case '--git-sha':
        out.gitSha = next();
        break;
      case '--create-database':
        out.createDb = true;
        break;
      case '--dry-run':
        out.dryRun = true;
        break;
      case '--help':
      case '-h':
        printHelp();
        process.exit(0);
        break;
      default:
        fail(`Unknown argument: ${a}`);
    }
  }
  return out;
}

function printHelp() {
  console.log(`apply-full-schema-migrations.mjs

Required:
  --database <name>            Target DB (allowlisted full-schema disposable names)
  --confirm-database <name>    Must exactly equal --database

Optional:
  --host --port --user
  --migrations-dir <path>      Default: full-schema/migrations
  --environment <label>
  --git-sha <sha>
  --create-database            CREATE DATABASE if missing (never drops)
  --dry-run                    Validate only; no SQL apply

Refuses: dcmp_validation and non-allowlisted names.
Never prints passwords.`);
}

function sha256File(path) {
  const buf = readFileSync(path);
  return createHash('sha256').update(buf).digest('hex');
}

function resolveGitSha(explicit) {
  if (explicit) return explicit;
  const r = spawnSync('git', ['rev-parse', 'HEAD'], {
    cwd: resolve(VALIDATION_ROOT, '..', '..'),
    encoding: 'utf8',
  });
  if (r.status === 0) return r.stdout.trim();
  return 'unknown';
}

function resolvePsql() {
  const pgrootFile = join(VALIDATION_ROOT, '.tools', 'pgroot.txt');
  let pgroot = process.env.PGROOT;
  if (!pgroot && existsSync(pgrootFile)) {
    pgroot = readFileSync(pgrootFile, 'utf8').trim();
  }
  if (!pgroot) {
    pgroot = join(VALIDATION_ROOT, '.tools', 'pgsql16', 'pgsql');
  }
  const psql = join(pgroot, 'bin', process.platform === 'win32' ? 'psql.exe' : 'psql');
  if (!existsSync(psql)) fail(`psql not found at ${psql}`);
  return psql;
}

function runPsql(psql, cfg, database, args, { input } = {}) {
  const env = { ...process.env, PGHOST: cfg.host, PGPORT: String(cfg.port), PGUSER: cfg.user };
  // Do not propagate PGPASSWORD into logs; leave env as-is if caller set it.
  delete env.PGDATABASE;
  const base = [
    '-h',
    cfg.host,
    '-p',
    String(cfg.port),
    '-U',
    cfg.user,
    '-d',
    database,
    '-v',
    'ON_ERROR_STOP=1',
    ...args,
  ];
  const r = spawnSync(psql, base, {
    env,
    encoding: 'utf8',
    input,
    maxBuffer: 20 * 1024 * 1024,
  });
  return {
    status: r.status ?? 1,
    stdout: r.stdout || '',
    stderr: r.stderr || '',
  };
}

function psqlScalar(psql, cfg, database, sql) {
  const r = runPsql(psql, cfg, database, ['-Atc', sql]);
  if (r.status !== 0) {
    fail(`Query failed on ${database}: ${(r.stderr || r.stdout).trim()}`);
  }
  return (r.stdout || '').trim();
}

function assertTargetSafety(cfg) {
  if (!cfg.database) fail('--database is required');
  if (!cfg.confirmDatabase) fail('--confirm-database is required');
  if (cfg.database !== cfg.confirmDatabase) {
    fail(`--confirm-database (${cfg.confirmDatabase}) must equal --database (${cfg.database})`);
  }
  if (FORBIDDEN_DATABASES.has(cfg.database)) {
    fail(`Refusing forbidden database name: ${cfg.database}`);
  }
  if (cfg.database === 'dcmp_validation') {
    fail('Refusing dcmp_validation (auth database must remain untouched)');
  }
  if (!ALLOWED_DATABASES.has(cfg.database)) {
    fail(
      `Refusing unknown/non-allowlisted database '${cfg.database}'. Allowed: ${[...ALLOWED_DATABASES].join(', ')}`,
    );
  }
  if (String(cfg.port) === '5432' || String(cfg.port) === '5433') {
    if (process.env.DCMP_ALLOW_NON_VALIDATION_PORT !== 'true') {
      fail(`Refusing port ${cfg.port}; expected validation port 55432`);
    }
  }
  const envLower = String(cfg.environment).toLowerCase();
  if (/(prod|production|farmerswing)/.test(envLower)) {
    fail(`Refusing production-like environment label: ${cfg.environment}`);
  }
}

function discoverStages(migrationsDir) {
  if (!existsSync(migrationsDir)) fail(`Migrations dir missing: ${migrationsDir}`);
  const files = readdirSync(migrationsDir).filter((f) => f.endsWith('.sql'));
  for (const expected of EXPECTED_STAGES) {
    if (!files.includes(expected)) fail(`Missing expected stage file: ${expected}`);
  }
  const unexpected = files.filter((f) => !EXPECTED_STAGES.includes(f));
  if (unexpected.length) {
    fail(`Unexpected SQL files in migrations dir: ${unexpected.join(', ')}`);
  }
  return EXPECTED_STAGES.map((filename) => {
    const path = join(migrationsDir, filename);
    return { filename, path, sha256: sha256File(path) };
  });
}

function ensureDatabase(psql, cfg) {
  const exists = psqlScalar(
    psql,
    cfg,
    'postgres',
    `SELECT 1 FROM pg_database WHERE datname='${cfg.database.replace(/'/g, "''")}'`,
  );
  if (exists === '1') return;
  if (!cfg.createDb) {
    fail(`Database ${cfg.database} does not exist. Pass --create-database to create it (never drops).`);
  }
  console.log(`Creating database ${cfg.database} (no drop)`);
  const r = runPsql(psql, cfg, 'postgres', [
    '-c',
    `CREATE DATABASE ${cfg.database} OWNER ${cfg.user};`,
  ]);
  if (r.status !== 0) fail(`CREATE DATABASE failed: ${(r.stderr || r.stdout).trim()}`);
}

function publicTableCount(psql, cfg) {
  return Number(
    psqlScalar(
      psql,
      cfg,
      cfg.database,
      `SELECT count(*)::int FROM pg_class c
       JOIN pg_namespace n ON n.oid=c.relnamespace
       WHERE n.nspname='public' AND c.relkind='r'`,
    ),
  );
}

function ledgerExists(psql, cfg) {
  const v = psqlScalar(
    psql,
    cfg,
    cfg.database,
    `SELECT 1 FROM information_schema.tables
     WHERE table_schema='dcmp_migration' AND table_name='schema_migrations'`,
  );
  return v === '1';
}

function loadLedger(psql, cfg) {
  if (!ledgerExists(psql, cfg)) return [];
  const r = runPsql(psql, cfg, cfg.database, [
    '-Atc',
    `SELECT filename || '|' || sha256 || '|' || to_char(applied_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
     FROM dcmp_migration.schema_migrations ORDER BY filename`,
  ]);
  if (r.status !== 0) fail(`Failed to read ledger: ${(r.stderr || r.stdout).trim()}`);
  return (r.stdout || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [filename, sha256, applied_at] = line.split('|');
      return { filename, sha256, applied_at };
    });
}

function bootstrapLedger(psql, cfg) {
  if (!existsSync(BOOTSTRAP_SQL)) fail(`Bootstrap SQL missing: ${BOOTSTRAP_SQL}`);
  console.log('Bootstrapping migration ledger (idempotent)...');
  const r = runPsql(psql, cfg, cfg.database, ['-f', BOOTSTRAP_SQL]);
  if (r.status !== 0) {
    fail(`Ledger bootstrap failed: ${(r.stderr || r.stdout).trim()}`);
  }
}

function hardenLedgerGrants(psql, cfg) {
  // After S00, dcmp_app / dcmp_migrator may exist. Lock down ledger.
  const sql = `
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='dcmp_app') THEN
    EXECUTE 'REVOKE ALL ON SCHEMA dcmp_migration FROM dcmp_app';
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA dcmp_migration FROM dcmp_app';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='dcmp_migrator') THEN
    EXECUTE 'GRANT USAGE ON SCHEMA dcmp_migration TO dcmp_migrator';
    EXECUTE 'GRANT SELECT, INSERT ON dcmp_migration.schema_migrations TO dcmp_migrator';
  END IF;
END $$;
`;
  const r = runPsql(psql, cfg, cfg.database, ['-c', sql]);
  if (r.status !== 0) {
    fail(`Ledger grant hardening failed: ${(r.stderr || r.stdout).trim()}`);
  }
}

function sqlLiteral(s) {
  return `'${String(s).replace(/'/g, "''")}'`;
}

function applyStage(psql, cfg, stage, meta) {
  const tmp = mkdtempSync(join(tmpdir(), 'dcmp-mig-'));
  const timedWrapper = join(tmp, 'apply_timed.sql');
  // One transaction per stage: migration SQL + ledger insert (duration via temp timer).
  // Historical files use PL/pgSQL BEGIN blocks only — no outer COMMIT/ROLLBACK.
  const stagePath = stage.path.replace(/\\/g, '/');
  writeFileSync(
    timedWrapper,
    `-- Autogenerated apply wrapper for ${stage.filename}
BEGIN;
CREATE TEMP TABLE _dcmp_mig_timer (started_at timestamptz NOT NULL) ON COMMIT DROP;
INSERT INTO _dcmp_mig_timer(started_at) VALUES (clock_timestamp());
\\i ${stagePath}
INSERT INTO dcmp_migration.schema_migrations
  (filename, sha256, applied_at, git_sha, environment, applied_by, duration_ms)
VALUES (
  ${sqlLiteral(stage.filename)},
  ${sqlLiteral(stage.sha256)},
  now(),
  ${sqlLiteral(meta.gitSha)},
  ${sqlLiteral(meta.environment)},
  ${sqlLiteral(meta.appliedBy)},
  GREATEST(0, floor(EXTRACT(EPOCH FROM (clock_timestamp() - (SELECT started_at FROM _dcmp_mig_timer LIMIT 1))) * 1000)::int)
);
COMMIT;
`,
    'utf8',
  );
  try {
    const t0 = Date.now();
    const r = runPsql(psql, cfg, cfg.database, ['-f', timedWrapper]);
    const elapsed = Date.now() - t0;
    if (r.status !== 0) {
      fail(
        `Migration failed at ${stage.filename} after ${elapsed}ms: ${(r.stderr || r.stdout).trim()}`,
      );
    }
    console.log(`Applied ${stage.filename} (${elapsed}ms)`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function reconcilePreexisting(psql, cfg, ledgerRows, stages) {
  const tables = publicTableCount(psql, cfg);
  if (ledgerRows.length === 0 && tables > 0) {
    fail(
      `Database ${cfg.database} has ${tables} public tables but empty migration ledger. ` +
        `Refusing automatic baseline. Produce a reconciliation report and stop.`,
    );
  }
  const stageNames = new Set(stages.map((s) => s.filename));
  for (const row of ledgerRows) {
    if (!stageNames.has(row.filename)) {
      fail(`Unknown ledger entry (not in S00–S20 set): ${row.filename}`);
    }
  }
  const byName = Object.fromEntries(stages.map((s) => [s.filename, s]));
  for (const row of ledgerRows) {
    const expected = byName[row.filename];
    if (expected.sha256 !== row.sha256) {
      fail(
        `Checksum mismatch for ${row.filename}: ledger=${row.sha256} file=${expected.sha256}`,
      );
    }
  }
  // Detect missing intermediate history: if later stage recorded but earlier missing
  const applied = new Set(ledgerRows.map((r) => r.filename));
  let seenGap = false;
  for (const name of EXPECTED_STAGES) {
    if (!applied.has(name)) seenGap = true;
    else if (seenGap) {
      fail(`Out-of-order ledger history: ${name} applied but an earlier stage is missing`);
    }
  }
}

function main() {
  const cfg = parseArgs(process.argv.slice(2));
  assertTargetSafety(cfg);
  cfg.gitSha = resolveGitSha(cfg.gitSha);
  const psql = resolvePsql();
  const stages = discoverStages(cfg.migrationsDir);

  console.log('--- DCMP full-schema migration apply ---');
  console.log(`host=${cfg.host} port=${cfg.port} database=${cfg.database} user=${cfg.user}`);
  console.log(`environment=${cfg.environment} git_sha=${cfg.gitSha}`);
  console.log(`migrations_dir=${cfg.migrationsDir}`);
  console.log('(passwords never logged)');

  if (cfg.dryRun) {
    console.log('Dry run: stage inventory OK');
    for (const s of stages) console.log(`  ${s.filename} ${s.sha256}`);
    return;
  }

  // Version gate
  const ver = psqlScalar(psql, cfg, 'postgres', 'SELECT version();');
  if (!/PostgreSQL 16\./.test(ver)) fail(`Expected PostgreSQL 16.x, got: ${ver}`);
  console.log(ver);

  ensureDatabase(psql, cfg);
  bootstrapLedger(psql, cfg);

  let ledgerRows = loadLedger(psql, cfg);
  reconcilePreexisting(psql, cfg, ledgerRows, stages);

  const applied = new Map(ledgerRows.map((r) => [r.filename, r]));
  const pending = stages.filter((s) => !applied.has(s.filename));

  if (pending.length === 0) {
    console.log('Database is current: all S00–S20 checksums verified; no SQL applied.');
    return;
  }

  console.log(`Pending stages: ${pending.map((p) => p.filename).join(', ')}`);

  for (const stage of pending) {
    applyStage(psql, cfg, stage, {
      gitSha: cfg.gitSha,
      environment: cfg.environment,
      appliedBy: cfg.user,
      durationMs: 0,
    });
    if (stage.filename === 'S00_roles_and_schemas.sql') {
      hardenLedgerGrants(psql, cfg);
    }
  }

  // Final verification
  ledgerRows = loadLedger(psql, cfg);
  if (ledgerRows.length !== EXPECTED_STAGES.length) {
    fail(`Expected ${EXPECTED_STAGES.length} ledger rows, found ${ledgerRows.length}`);
  }
  reconcilePreexisting(psql, cfg, ledgerRows, stages);
  hardenLedgerGrants(psql, cfg);
  console.log('SUCCESS: S00–S20 applied/verified with matching checksums.');
}

try {
  main();
} catch (e) {
  fail(e instanceof Error ? e.message : String(e));
}
