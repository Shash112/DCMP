#!/usr/bin/env node
/**
 * C2.2-S1 Option A — Org A/B user fixture provisioning on dcmp_c2_rbac ONLY.
 * Bootstrap identity: dcmp_val_super. Tenant RLS probes: dcmp_app (read-only).
 * password_hash = NULL (permission-resolution fixtures; not login-ready).
 * Authority for authz: user_roles → roles → role_permissions → permissions.
 * Never uses users.roles for authorization. Never logs passwords/hashes/URLs.
 *
 * Usage:
 *   node provision-c22-s1-user-fixtures.mjs \
 *     --mode provision|verify \
 *     --database dcmp_c2_rbac \
 *     --confirm-database dcmp_c2_rbac
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const VALIDATION_ROOT = resolve(__dirname, '..');

export const ALLOWED_DATABASE = 'dcmp_c2_rbac';
export const BOOTSTRAP_USER = 'dcmp_val_super';
export const APP_USER = 'dcmp_app';
export const EXPECTED_LEDGER_COUNT = 21;
export const EXPECTED_ROLES_PER_ORG = 7;
export const EXPECTED_ROLE_PERMISSIONS_PER_ORG = 163;
export const EXPECTED_PLATFORM_MAPPINGS = 55;
export const PILOT_PERMISSION_KEY = 'customer.roles.read';

export const FORBIDDEN_DATABASES = Object.freeze([
  'dcmp_validation',
  'dcmp_full_schema_b2',
  'dcmp_full_schema_validation',
  'dcmp_b5_tenant_isolation',
  'dcmp_c11_password_recovery',
  'postgres',
  'template0',
  'template1',
]);

export const ORG_A = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
export const ORG_B = 'c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

/** Approved fixture identities — roleId resolved at runtime, never hard-coded. */
export const FIXTURES = Object.freeze([
  Object.freeze({
    label: 'Org A Admin',
    id: 'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001',
    email: 'c22-admin-a@example.test',
    organizationId: ORG_A,
    roleName: 'ORG_ADMIN',
    displayName: 'C2.2 Org A Admin',
    expectRolesRead: true,
  }),
  Object.freeze({
    label: 'Org A Employee',
    id: 'c22a0002-aaaa-4aaa-8aaa-aaaaaaaa0002',
    email: 'c22-employee-a@example.test',
    organizationId: ORG_A,
    roleName: 'EMPLOYEE',
    displayName: 'C2.2 Org A Employee',
    expectRolesRead: false,
  }),
  Object.freeze({
    label: 'Org B Admin',
    id: 'c22b0001-bbbb-4bbb-8bbb-bbbbbbbb0001',
    email: 'c22-admin-b@example.test',
    organizationId: ORG_B,
    roleName: 'ORG_ADMIN',
    displayName: 'C2.2 Org B Admin',
    expectRolesRead: true,
  }),
  Object.freeze({
    label: 'Org B Employee',
    id: 'c22b0002-bbbb-4bbb-8bbb-bbbbbbbb0002',
    email: 'c22-employee-b@example.test',
    organizationId: ORG_B,
    roleName: 'EMPLOYEE',
    displayName: 'C2.2 Org B Employee',
    expectRolesRead: false,
  }),
]);

export const FIXTURE_IDS = Object.freeze(FIXTURES.map((f) => f.id));

export class ProvisionGateError extends Error {
  constructor(message, code = 'GATE_FAILED') {
    super(message);
    this.name = 'ProvisionGateError';
    this.code = code;
  }
}

/** Redact secrets from messages before logging. */
export function sanitizeLogMessage(message) {
  let s = String(message ?? '');
  s = s.replace(/scrypt\$[0-9a-f]+\$[0-9a-f]+/gi, 'scrypt$[REDACTED]');
  s = s.replace(/password_hash\s*[=:]\s*\S+/gi, 'password_hash=[REDACTED]');
  s = s.replace(
    /postgresql:\/\/[^\s'"]+/gi,
    'postgresql://[REDACTED]',
  );
  s = s.replace(/PGPASSWORD\s*[=:]\s*\S+/gi, 'PGPASSWORD=[REDACTED]');
  s = s.replace(/DCMP_C22_FIXTURE_PASSWORD\s*[=:]\s*\S+/gi, 'DCMP_C22_FIXTURE_PASSWORD=[REDACTED]');
  return s;
}

export function safeLog(line) {
  console.log(sanitizeLogMessage(line));
}

export function safeError(line) {
  console.error(sanitizeLogMessage(line));
}

export function parseArgs(argv) {
  const out = {
    mode: 'provision',
    database: null,
    confirmDatabase: null,
    host: process.env.DCMP_FULLSCHEMA_PGHOST || process.env.PGHOST || '127.0.0.1',
    port: process.env.DCMP_FULLSCHEMA_PGPORT || process.env.PGPORT || '55432',
    bootstrapUser: process.env.DCMP_FULLSCHEMA_PGUSER || process.env.PGUSER || BOOTSTRAP_USER,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v == null) throw new ProvisionGateError(`Missing value for ${a}`, 'CLI_ARGS');
      return v;
    };
    switch (a) {
      case '--mode':
        out.mode = next();
        break;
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
        out.bootstrapUser = next();
        break;
      case '--help':
      case '-h':
        out.help = true;
        break;
      default:
        throw new ProvisionGateError(`Unknown argument: ${a}`, 'CLI_ARGS');
    }
  }
  return out;
}

export function assertCliTarget({ database, confirmDatabase, mode, bootstrapUser }) {
  if (mode !== 'provision' && mode !== 'verify') {
    throw new ProvisionGateError(
      `Unsupported mode '${mode}'. Allowed: provision, verify. Cleanup requires separate authorization.`,
      'MODE_FORBIDDEN',
    );
  }
  if (!database || !confirmDatabase) {
    throw new ProvisionGateError(
      `Required: --database ${ALLOWED_DATABASE} --confirm-database ${ALLOWED_DATABASE}`,
      'CLI_ARGS',
    );
  }
  if (database !== confirmDatabase) {
    throw new ProvisionGateError(
      `--database (${database}) does not match --confirm-database (${confirmDatabase})`,
      'CONFIRM_MISMATCH',
    );
  }
  if (database !== ALLOWED_DATABASE) {
    throw new ProvisionGateError(
      `Wrong database '${database}'. Only ${ALLOWED_DATABASE} is allowed.`,
      'WRONG_DATABASE',
    );
  }
  if (FORBIDDEN_DATABASES.includes(database)) {
    throw new ProvisionGateError(`Protected database refused: ${database}`, 'PROTECTED_DATABASE');
  }
  if (bootstrapUser !== BOOTSTRAP_USER) {
    throw new ProvisionGateError(
      `Wrong connection identity '${bootstrapUser}'. Option A requires ${BOOTSTRAP_USER}.`,
      'WRONG_IDENTITY',
    );
  }
}

export function assertConnectionIdentity({
  currentDatabase,
  currentUser,
  sessionUser,
  expectedDatabase = ALLOWED_DATABASE,
  expectedUser = BOOTSTRAP_USER,
}) {
  if (FORBIDDEN_DATABASES.includes(currentDatabase)) {
    throw new ProvisionGateError(
      `Protected database refused: ${currentDatabase}`,
      'PROTECTED_DATABASE',
    );
  }
  if (currentDatabase !== expectedDatabase) {
    throw new ProvisionGateError(
      `Unexpected current_database()='${currentDatabase}'; expected '${expectedDatabase}'`,
      'WRONG_DATABASE',
    );
  }
  if (currentUser !== expectedUser) {
    throw new ProvisionGateError(
      `Unexpected current_user='${currentUser}'; expected '${expectedUser}'`,
      'WRONG_IDENTITY',
    );
  }
  if (sessionUser !== expectedUser) {
    throw new ProvisionGateError(
      `Unexpected session_user='${sessionUser}'; expected '${expectedUser}'`,
      'WRONG_IDENTITY',
    );
  }
}

/**
 * Classify fixture presence for fail-closed / idempotent decisions.
 * @param {object} input
 * @param {Array<{id:string,organizationId:string,email:string,deletedAt:string|null}>} input.existingUsers
 * @param {Array<{userId:string,organizationId:string,roleId:string,roleName:string}>} input.existingAssignments
 * @param {Record<string,string>} input.resolvedRoleIds map `${orgId}|${roleName}` → roleId
 */
export function classifyFixtureState({ existingUsers, existingAssignments, resolvedRoleIds }) {
  const byId = new Map(existingUsers.map((u) => [u.id, u]));
  const assignsByUser = new Map();
  for (const a of existingAssignments) {
    if (!assignsByUser.has(a.userId)) assignsByUser.set(a.userId, []);
    assignsByUser.get(a.userId).push(a);
  }

  // Email collisions: active user with same org+email but different id
  for (const f of FIXTURES) {
    for (const u of existingUsers) {
      if (
        u.id !== f.id &&
        u.organizationId === f.organizationId &&
        String(u.email).toLowerCase() === f.email.toLowerCase() &&
        (u.deletedAt == null || u.deletedAt === '')
      ) {
        return {
          action: 'fail',
          code: 'EMAIL_COLLISION',
          message: `Email collision for ${f.email} under org ${f.organizationId} (existing user ${u.id})`,
        };
      }
    }
  }

  // UUID present but not in expected fixture set (shouldn't happen with our query)
  for (const u of existingUsers) {
    if (!FIXTURE_IDS.includes(u.id)) {
      return {
        action: 'fail',
        code: 'UUID_COLLISION',
        message: `Unexpected user id in fixture query: ${u.id}`,
      };
    }
  }

  let exactMatches = 0;
  let missing = 0;
  let mismatched = 0;

  for (const f of FIXTURES) {
    const u = byId.get(f.id);
    const expectedRoleId = resolvedRoleIds[`${f.organizationId}|${f.roleName}`];
    if (!expectedRoleId) {
      return {
        action: 'fail',
        code: 'MISSING_ROLE',
        message: `Missing resolved role ${f.roleName} for org ${f.organizationId}`,
      };
    }

    if (!u) {
      missing += 1;
      continue;
    }

    const emailOk = String(u.email).toLowerCase() === f.email.toLowerCase();
    const orgOk = u.organizationId === f.organizationId;
    const deletedOk = u.deletedAt == null || u.deletedAt === '';
    if (!emailOk || !orgOk || !deletedOk) {
      mismatched += 1;
      return {
        action: 'fail',
        code: 'UUID_COLLISION',
        message: `Fixture UUID ${f.id} exists with mismatched attributes (fail closed; no overwrite)`,
      };
    }

    const assigns = assignsByUser.get(f.id) || [];
    if (assigns.length === 0) {
      missing += 1;
      continue;
    }
    if (assigns.length !== 1) {
      return {
        action: 'fail',
        code: 'MISMATCHED_ASSIGNMENT',
        message: `Fixture ${f.id} has ${assigns.length} role assignments; expected exactly 1`,
      };
    }
    const a = assigns[0];
    if (a.organizationId !== f.organizationId || a.roleId !== expectedRoleId) {
      mismatched += 1;
      return {
        action: 'fail',
        code: 'MISMATCHED_ASSIGNMENT',
        message: `Fixture ${f.id} has mismatched role assignment (fail closed; no silent reassign)`,
      };
    }
    exactMatches += 1;
  }

  if (exactMatches === FIXTURES.length && missing === 0 && mismatched === 0) {
    return { action: 'noop', code: 'IDEMPOTENT', message: 'Exact fixtures already present; no-op' };
  }
  if (exactMatches === 0 && missing === FIXTURES.length && mismatched === 0) {
    return { action: 'insert', code: 'EMPTY', message: 'No fixture rows; insert all' };
  }
  return {
    action: 'fail',
    code: 'PARTIAL_FIXTURES',
    message: `Partial fixtures detected (exact=${exactMatches}, missing=${missing}); fail closed — authorize cleanup before re-provision`,
  };
}

export function assertOrganizationsPresent(orgIdsFound) {
  const need = new Set([ORG_A, ORG_B]);
  for (const id of orgIdsFound) need.delete(id);
  if (need.size > 0) {
    throw new ProvisionGateError(
      `Missing organization(s): ${[...need].join(', ')}`,
      'MISSING_ORGANIZATION',
    );
  }
}

export function assertBaselines({
  ledgerCount,
  rolesOrgA,
  rolesOrgB,
  rpOrgA,
  rpOrgB,
  platformMappings,
}) {
  if (Number(ledgerCount) !== EXPECTED_LEDGER_COUNT) {
    throw new ProvisionGateError(
      `Migration ledger count ${ledgerCount}; expected ${EXPECTED_LEDGER_COUNT} (S00–S20)`,
      'LEDGER',
    );
  }
  if (Number(rolesOrgA) !== EXPECTED_ROLES_PER_ORG || Number(rolesOrgB) !== EXPECTED_ROLES_PER_ORG) {
    throw new ProvisionGateError(
      `Baseline roles OrgA=${rolesOrgA} OrgB=${rolesOrgB}; expected ${EXPECTED_ROLES_PER_ORG} each`,
      'BASELINE_ROLES',
    );
  }
  if (
    Number(rpOrgA) !== EXPECTED_ROLE_PERMISSIONS_PER_ORG ||
    Number(rpOrgB) !== EXPECTED_ROLE_PERMISSIONS_PER_ORG
  ) {
    throw new ProvisionGateError(
      `Baseline role_permissions OrgA=${rpOrgA} OrgB=${rpOrgB}; expected ${EXPECTED_ROLE_PERMISSIONS_PER_ORG} each`,
      'BASELINE_MAPPINGS',
    );
  }
  if (Number(platformMappings) !== EXPECTED_PLATFORM_MAPPINGS) {
    throw new ProvisionGateError(
      `Platform mappings ${platformMappings}; expected ${EXPECTED_PLATFORM_MAPPINGS}`,
      'PLATFORM_MAPPINGS',
    );
  }
}

export function assertPermissionMatrix(results) {
  for (const f of FIXTURES) {
    const row = results.find((r) => r.userId === f.id);
    if (!row) {
      throw new ProvisionGateError(`Missing permission probe for ${f.id}`, 'PERMISSION_MATRIX');
    }
    if (Boolean(row.hasRolesRead) !== f.expectRolesRead) {
      throw new ProvisionGateError(
        `${f.label}: customer.roles.read expected ${f.expectRolesRead}, got ${row.hasRolesRead}`,
        'PERMISSION_MATRIX',
      );
    }
  }
}

export function assertTransactionOutcome({ committed, assertionsPassed, rolledBackOnFailure }) {
  if (!assertionsPassed) {
    if (!rolledBackOnFailure || committed) {
      throw new ProvisionGateError(
        'Transaction failure must roll back and must not commit',
        'TX_ROLLBACK',
      );
    }
    return { ok: false, committed: false };
  }
  if (!committed) {
    throw new ProvisionGateError('Successful assertions require commit', 'TX_COMMIT');
  }
  return { ok: true, committed: true };
}

function sqlLit(s) {
  return `'${String(s).replace(/'/g, "''")}'`;
}

function resolvePsql() {
  const pgrootFile = join(VALIDATION_ROOT, '.tools', 'pgroot.txt');
  let pgroot = process.env.PGROOT;
  if (!pgroot && existsSync(pgrootFile)) pgroot = readFileSync(pgrootFile, 'utf8').trim();
  if (!pgroot) pgroot = join(VALIDATION_ROOT, '.tools', 'pgsql16', 'pgsql');
  const psql = join(pgroot, 'bin', process.platform === 'win32' ? 'psql.exe' : 'psql');
  if (!existsSync(psql)) {
    throw new ProvisionGateError(`psql not found at ${psql}`, 'PSQL');
  }
  return psql;
}

function runPsql({ host, port, user, database }, sql) {
  if (FORBIDDEN_DATABASES.includes(database) || database !== ALLOWED_DATABASE) {
    throw new ProvisionGateError(`refusing database ${database}`, 'WRONG_DATABASE');
  }
  const env = { ...process.env, PGHOST: host, PGPORT: String(port), PGUSER: user };
  delete env.PGDATABASE;
  const r = spawnSync(
    resolvePsql(),
    ['-h', host, '-p', String(port), '-U', user, '-d', database, '-v', 'ON_ERROR_STOP=1', '-Atc', sql],
    { env, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 },
  );
  if ((r.status ?? 1) !== 0) {
    throw new ProvisionGateError(
      sanitizeLogMessage((r.stderr || r.stdout || 'psql failed').trim()),
      'PSQL',
    );
  }
  return (r.stdout || '').trim();
}

function fetchIdentity(cfg, user) {
  const raw = runPsql(
    { ...cfg, user },
    `SELECT current_database() || '|' || current_user || '|' || session_user;`,
  );
  const [currentDatabase, currentUser, sessionUser] = raw.split('|');
  return { currentDatabase, currentUser, sessionUser, raw };
}

function fetchBaselines(cfg) {
  const raw = runPsql(
    cfg,
    `
SELECT
  (SELECT count(*)::text FROM dcmp_migration.schema_migrations) || '|' ||
  (SELECT count(*)::text FROM public.roles WHERE organization_id = ${sqlLit(ORG_A)}::uuid) || '|' ||
  (SELECT count(*)::text FROM public.roles WHERE organization_id = ${sqlLit(ORG_B)}::uuid) || '|' ||
  (SELECT count(*)::text FROM public.role_permissions WHERE organization_id = ${sqlLit(ORG_A)}::uuid) || '|' ||
  (SELECT count(*)::text FROM public.role_permissions WHERE organization_id = ${sqlLit(ORG_B)}::uuid) || '|' ||
  (SELECT count(*)::text FROM public.platform_role_permissions);
`,
  );
  const [ledgerCount, rolesOrgA, rolesOrgB, rpOrgA, rpOrgB, platformMappings] = raw.split('|');
  return { ledgerCount, rolesOrgA, rolesOrgB, rpOrgA, rpOrgB, platformMappings };
}

function fetchOrgs(cfg) {
  const raw = runPsql(
    cfg,
    `
SELECT id::text FROM public.organizations
WHERE id IN (${sqlLit(ORG_A)}::uuid, ${sqlLit(ORG_B)}::uuid);
`,
  );
  return raw ? raw.split(/\r?\n/).filter(Boolean) : [];
}

function resolveRoleIds(cfg) {
  const pairs = FIXTURES.map((f) => [f.organizationId, f.roleName]);
  const unique = [...new Map(pairs.map(([o, r]) => [`${o}|${r}`, [o, r]])).values()];
  const resolved = {};
  for (const [orgId, roleName] of unique) {
    const id = runPsql(
      cfg,
      `
SELECT id::text FROM public.roles
WHERE organization_id = ${sqlLit(orgId)}::uuid AND name = ${sqlLit(roleName)};
`,
    );
    if (!id || id.includes('\n')) {
      throw new ProvisionGateError(
        `Expected exactly one role ${roleName} for org ${orgId}`,
        'MISSING_ROLE',
      );
    }
    resolved[`${orgId}|${roleName}`] = id;
  }
  return resolved;
}

function fetchExistingFixtures(cfg) {
  const idList = FIXTURE_IDS.map((id) => `${sqlLit(id)}::uuid`).join(',');
  const usersRaw = runPsql(
    cfg,
    `
SELECT id::text || '|' || organization_id::text || '|' || email || '|' || COALESCE(deleted_at::text, '')
FROM public.users
WHERE id IN (${idList});
`,
  );
  const existingUsers = usersRaw
    ? usersRaw.split(/\r?\n/).filter(Boolean).map((line) => {
        const [id, organizationId, email, deletedAt] = line.split('|');
        return { id, organizationId, email, deletedAt: deletedAt || null };
      })
    : [];

  // Also check email collisions outside fixture UUID set
  const emailChecks = FIXTURES.map(
    (f) => `
SELECT id::text || '|' || organization_id::text || '|' || email || '|' || COALESCE(deleted_at::text, '')
FROM public.users
WHERE organization_id = ${sqlLit(f.organizationId)}::uuid
  AND lower(email) = lower(${sqlLit(f.email)})
  AND deleted_at IS NULL
  AND id <> ${sqlLit(f.id)}::uuid;
`,
  ).join('\n');
  const emailCollisionsRaw = runPsql(cfg, emailChecks);
  if (emailCollisionsRaw) {
    const lines = emailCollisionsRaw.split(/\r?\n/).filter(Boolean);
    for (const line of lines) {
      const [id, organizationId, email, deletedAt] = line.split('|');
      existingUsers.push({ id, organizationId, email, deletedAt: deletedAt || null });
    }
  }

  const assignsRaw = runPsql(
    cfg,
    `
SELECT ur.user_id::text || '|' || ur.organization_id::text || '|' || ur.role_id::text || '|' || r.name
FROM public.user_roles ur
JOIN public.roles r
  ON r.organization_id = ur.organization_id AND r.id = ur.role_id
WHERE ur.user_id IN (${idList});
`,
  );
  const existingAssignments = assignsRaw
    ? assignsRaw.split(/\r?\n/).filter(Boolean).map((line) => {
        const [userId, organizationId, roleId, roleName] = line.split('|');
        return { userId, organizationId, roleId, roleName };
      })
    : [];

  return { existingUsers, existingAssignments };
}

function permissionProbeSql() {
  const unions = FIXTURES.map(
    (f) => `
SELECT ${sqlLit(f.id)}::text AS user_id,
       EXISTS (
         SELECT 1
         FROM public.user_roles ur
         JOIN public.roles r
           ON r.organization_id = ur.organization_id AND r.id = ur.role_id
         JOIN public.role_permissions rp
           ON rp.organization_id = r.organization_id AND rp.role_id = r.id
         JOIN public.permissions p ON p.id = rp.permission_id
         WHERE ur.organization_id = ${sqlLit(f.organizationId)}::uuid
           AND ur.user_id = ${sqlLit(f.id)}::uuid
           AND p.key = ${sqlLit(PILOT_PERMISSION_KEY)}
       )::text AS has_roles_read
`,
  );
  return unions.join(' UNION ALL ');
}

function fetchPermissionMatrix(cfg) {
  const raw = runPsql(cfg, permissionProbeSql());
  return raw
    ? raw.split(/\r?\n/).filter(Boolean).map((line) => {
        const [userId, has] = line.split('|');
        return { userId, hasRolesRead: has === 't' || has === 'true' };
      })
    : [];
}

function fetchFixtureCounts(cfg) {
  const idList = FIXTURE_IDS.map((id) => `${sqlLit(id)}::uuid`).join(',');
  const raw = runPsql(
    cfg,
    `
SELECT
  (SELECT count(*)::text FROM public.users WHERE id IN (${idList})) || '|' ||
  (SELECT count(*)::text FROM public.user_roles WHERE user_id IN (${idList}));
`,
  );
  const [users, assignments] = raw.split('|');
  return { users: Number(users), assignments: Number(assignments) };
}

function buildProvisionTransactionSql(resolvedRoleIds) {
  const userInserts = FIXTURES.map(
    (f) => `
INSERT INTO public.users (
  id, organization_id, email, display_name, password_hash, roles, deleted_at
) VALUES (
  ${sqlLit(f.id)}::uuid,
  ${sqlLit(f.organizationId)}::uuid,
  ${sqlLit(f.email)},
  ${sqlLit(f.displayName)},
  NULL,
  ARRAY['inspector']::text[],
  NULL
);`,
  ).join('\n');

  const roleInserts = FIXTURES.map((f) => {
    const roleId = resolvedRoleIds[`${f.organizationId}|${f.roleName}`];
    return `
INSERT INTO public.user_roles (organization_id, user_id, role_id)
VALUES (
  ${sqlLit(f.organizationId)}::uuid,
  ${sqlLit(f.id)}::uuid,
  ${sqlLit(roleId)}::uuid
);`;
  }).join('\n');

  const permAsserts = FIXTURES.map((f) => {
    const expect = f.expectRolesRead ? 'TRUE' : 'FALSE';
    return `
  IF (
    SELECT EXISTS (
      SELECT 1
      FROM public.user_roles ur
      JOIN public.roles r
        ON r.organization_id = ur.organization_id AND r.id = ur.role_id
      JOIN public.role_permissions rp
        ON rp.organization_id = r.organization_id AND rp.role_id = r.id
      JOIN public.permissions p ON p.id = rp.permission_id
      WHERE ur.organization_id = ${sqlLit(f.organizationId)}::uuid
        AND ur.user_id = ${sqlLit(f.id)}::uuid
        AND p.key = ${sqlLit(PILOT_PERMISSION_KEY)}
    )
  ) IS DISTINCT FROM ${expect} THEN
    RAISE EXCEPTION 'permission matrix failed for %', ${sqlLit(f.id)};
  END IF;`;
  }).join('\n');

  const idList = FIXTURE_IDS.map((id) => `${sqlLit(id)}::uuid`).join(',');

  return `
BEGIN;

${userInserts}
${roleInserts}

DO $assert$
DECLARE
  n_users int;
  n_ur int;
  n_roles_a int;
  n_roles_b int;
  n_rp_a int;
  n_rp_b int;
  n_plat int;
BEGIN
  SELECT count(*) INTO n_users FROM public.users WHERE id IN (${idList});
  IF n_users <> 4 THEN
    RAISE EXCEPTION 'expected 4 fixture users, found %', n_users;
  END IF;

  SELECT count(*) INTO n_ur FROM public.user_roles WHERE user_id IN (${idList});
  IF n_ur <> 4 THEN
    RAISE EXCEPTION 'expected 4 fixture user_roles, found %', n_ur;
  END IF;

${permAsserts}

  SELECT count(*) INTO n_roles_a FROM public.roles WHERE organization_id = ${sqlLit(ORG_A)}::uuid;
  SELECT count(*) INTO n_roles_b FROM public.roles WHERE organization_id = ${sqlLit(ORG_B)}::uuid;
  SELECT count(*) INTO n_rp_a FROM public.role_permissions WHERE organization_id = ${sqlLit(ORG_A)}::uuid;
  SELECT count(*) INTO n_rp_b FROM public.role_permissions WHERE organization_id = ${sqlLit(ORG_B)}::uuid;
  SELECT count(*) INTO n_plat FROM public.platform_role_permissions;

  IF n_roles_a <> 7 OR n_roles_b <> 7 THEN
    RAISE EXCEPTION 'baseline roles drifted: A=% B=%', n_roles_a, n_roles_b;
  END IF;
  IF n_rp_a <> 163 OR n_rp_b <> 163 THEN
    RAISE EXCEPTION 'baseline role_permissions drifted: A=% B=%', n_rp_a, n_rp_b;
  END IF;
  IF n_plat <> 55 THEN
    RAISE EXCEPTION 'platform mappings drifted: %', n_plat;
  END IF;
END;
$assert$;

COMMIT;
`;
}

/**
 * Cross-tenant isolation as dcmp_app with same-statement/transaction GUC.
 * Uses set_config(..., true) inside a CTE so GUC and SELECT share one transaction
 * (matches TenantTransactionService same-tx requirement). Avoids multi-statement
 * psql -Atc output where ROLLBACK command tags can pollute the last line.
 * Proves RLS: Org A context cannot see Org B user_roles (and vice versa).
 */
function isolationCountSql(gucOrg, userId) {
  return `
WITH cfg AS (
  SELECT set_config('app.current_organization_id', ${sqlLit(gucOrg)}, true) AS x
)
SELECT count(*)::text
FROM cfg, public.user_roles ur
WHERE ur.user_id = ${sqlLit(userId)}::uuid;
`;
}

function verifyIsolationAsApp(cfg) {
  const results = {};
  for (const [label, gucOrg, foreignUserId] of [
    ['orgA_cannot_see_orgB_user_roles', ORG_A, FIXTURES[2].id],
    ['orgB_cannot_see_orgA_user_roles', ORG_B, FIXTURES[0].id],
  ]) {
    const count = runPsql({ ...cfg, user: APP_USER }, isolationCountSql(gucOrg, foreignUserId));
    if (count !== '0') {
      throw new ProvisionGateError(
        `Isolation failed (${label}): visible rows=${count}`,
        'ISOLATION',
      );
    }
    results[label] = { visibleRows: 0, gucOrg, foreignUserId };
  }

  // Positive control: same-org assignment visible under matching GUC
  for (const [label, gucOrg, userId] of [
    ['orgA_sees_own_user_roles', ORG_A, FIXTURES[0].id],
    ['orgB_sees_own_user_roles', ORG_B, FIXTURES[2].id],
  ]) {
    const count = runPsql({ ...cfg, user: APP_USER }, isolationCountSql(gucOrg, userId));
    if (count !== '1') {
      throw new ProvisionGateError(
        `Same-tenant visibility failed (${label}): rows=${count}`,
        'ISOLATION',
      );
    }
    results[label] = { visibleRows: 1, gucOrg, userId };
  }
  return results;
}

function runVerify(cfg) {
  const identity = fetchIdentity(cfg, BOOTSTRAP_USER);
  assertConnectionIdentity(identity);
  assertOrganizationsPresent(fetchOrgs(cfg));
  const baselines = fetchBaselines(cfg);
  assertBaselines(baselines);
  const resolvedRoleIds = resolveRoleIds(cfg);
  const { existingUsers, existingAssignments } = fetchExistingFixtures(cfg);
  const state = classifyFixtureState({ existingUsers, existingAssignments, resolvedRoleIds });
  if (state.action !== 'noop') {
    throw new ProvisionGateError(
      `Verify expected exact fixtures present; state=${state.code}: ${state.message}`,
      state.code,
    );
  }
  const counts = fetchFixtureCounts(cfg);
  if (counts.users !== 4 || counts.assignments !== 4) {
    throw new ProvisionGateError(
      `Fixture counts users=${counts.users} assignments=${counts.assignments}; expected 4/4`,
      'COUNTS',
    );
  }
  const matrix = fetchPermissionMatrix(cfg);
  assertPermissionMatrix(matrix);
  const isolation = verifyIsolationAsApp(cfg);
  return {
    mode: 'verify',
    identity: {
      database: identity.currentDatabase,
      currentUser: identity.currentUser,
      sessionUser: identity.sessionUser,
    },
    baselines,
    resolvedRoleIds,
    counts,
    permissionMatrix: matrix.map((r) => {
      const f = FIXTURES.find((x) => x.id === r.userId);
      return {
        label: f?.label,
        userId: r.userId,
        hasCustomerRolesRead: r.hasRolesRead,
        expected: f?.expectRolesRead,
      };
    }),
    isolation,
    authority: 'user_roles → roles → role_permissions → permissions',
    usersRolesNotUsedForAuthz: true,
  };
}

function runProvision(cfg) {
  const identity = fetchIdentity(cfg, BOOTSTRAP_USER);
  assertConnectionIdentity(identity);
  assertOrganizationsPresent(fetchOrgs(cfg));
  const baselines = fetchBaselines(cfg);
  assertBaselines(baselines);
  const resolvedRoleIds = resolveRoleIds(cfg);
  const { existingUsers, existingAssignments } = fetchExistingFixtures(cfg);
  const state = classifyFixtureState({ existingUsers, existingAssignments, resolvedRoleIds });

  if (state.action === 'fail') {
    throw new ProvisionGateError(state.message, state.code);
  }

  let transaction = { action: state.action, committed: false };
  if (state.action === 'insert') {
    try {
      runPsql(cfg, buildProvisionTransactionSql(resolvedRoleIds));
      transaction = { action: 'insert', committed: true };
    } catch (err) {
      // psql ON_ERROR_STOP rolls back failed scripts that include BEGIN
      transaction = { action: 'insert', committed: false, rolledBack: true };
      throw err;
    }
  } else {
    transaction = { action: 'noop', committed: false, idempotent: true };
  }

  const counts = fetchFixtureCounts(cfg);
  if (counts.users !== 4 || counts.assignments !== 4) {
    throw new ProvisionGateError(
      `Post-provision counts users=${counts.users} assignments=${counts.assignments}`,
      'COUNTS',
    );
  }
  const matrix = fetchPermissionMatrix(cfg);
  assertPermissionMatrix(matrix);
  const baselinesAfter = fetchBaselines(cfg);
  assertBaselines(baselinesAfter);
  const isolation = verifyIsolationAsApp(cfg);

  const assignments = FIXTURES.map((f) => ({
    label: f.label,
    userId: f.id,
    email: f.email,
    organizationId: f.organizationId,
    roleName: f.roleName,
    roleId: resolvedRoleIds[`${f.organizationId}|${f.roleName}`],
    passwordHash: null,
    loginReady: false,
  }));

  return {
    mode: 'provision',
    identity: {
      database: identity.currentDatabase,
      currentUser: identity.currentUser,
      sessionUser: identity.sessionUser,
    },
    transaction,
    baselines: baselinesAfter,
    assignments,
    counts,
    permissionMatrix: matrix.map((r) => {
      const f = FIXTURES.find((x) => x.id === r.userId);
      return {
        label: f?.label,
        userId: r.userId,
        hasCustomerRolesRead: r.hasRolesRead,
        expected: f?.expectRolesRead,
      };
    }),
    isolation,
    authority: 'user_roles → roles → role_permissions → permissions',
    usersRolesNotUsedForAuthz: true,
    cleanupPerformed: false,
  };
}

export function main(argv = process.argv.slice(2)) {
  let args;
  try {
    args = parseArgs(argv);
  } catch (err) {
    safeError(`ERROR: ${err.message}`);
    process.exit(1);
  }
  if (args.help) {
    safeLog(
      `provision-c22-s1-user-fixtures.mjs\nRequired: --database ${ALLOWED_DATABASE} --confirm-database ${ALLOWED_DATABASE}\nModes: --mode provision | --mode verify\nCleanup mode is not implemented in this authorization.`,
    );
    process.exit(0);
  }

  try {
    assertCliTarget(args);
  } catch (err) {
    safeError(`ERROR: ${err.message}`);
    process.exit(1);
  }

  const cfg = {
    host: args.host,
    port: args.port,
    user: BOOTSTRAP_USER,
    database: ALLOWED_DATABASE,
  };

  // Independent target confirmation (do not trust env var names alone)
  safeLog(
    `Connecting for identity check: host=${cfg.host} port=${cfg.port} user=${cfg.user} database=${cfg.database}`,
  );

  try {
    const result = args.mode === 'verify' ? runVerify(cfg) : runProvision(cfg);
    safeLog(`SUCCESS: C2.2-S1 fixture ${args.mode}`);
    safeLog(JSON.stringify(result, null, 2));
    return result;
  } catch (err) {
    safeError(`ERROR: ${err.message}`);
    process.exit(1);
  }
}

const isDirectRun = (() => {
  const entry = process.argv[1] ? resolve(process.argv[1]) : '';
  return entry === fileURLToPath(import.meta.url);
})();

if (isDirectRun) {
  main();
}
