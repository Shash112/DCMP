#!/usr/bin/env node
/**
 * Milestone D-lite — login-ready identity bridge for MP-P2-08.
 *
 * Auth persistence: dcmp_validation (additive Org A/B orgs + users with password hashes).
 * App/RBAC: dcmp_c2_rbac (read-only verify of existing S1 fixtures; membership/roles untouched).
 *
 * Password plaintext is read only from DCMP_D_LITE_FIXTURE_PASSWORD (never logged/committed).
 * Hash format matches apps/backend password-hasher: scrypt$<saltHex>$<hashHex>.
 *
 * Usage:
 *   node provision-d-lite-login-bridge.mjs \
 *     --mode provision|verify \
 *     --auth-database dcmp_validation --confirm-auth-database dcmp_validation \
 *     --app-database dcmp_c2_rbac --confirm-app-database dcmp_c2_rbac
 */
import { createRequire } from 'node:module';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { dirname, join, resolve as pathResolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(__dirname, '../../../apps/backend/package.json'));
const pg = require('pg');

export const AUTH_DATABASE = 'dcmp_validation';
export const APP_DATABASE = 'dcmp_c2_rbac';
export const BOOTSTRAP_USER = 'dcmp_val_super';
export const APP_RUNTIME_USER = 'dcmp_app';
export const PASSWORD_ENV = 'DCMP_D_LITE_FIXTURE_PASSWORD';
export const MIN_PASSWORD_LENGTH = 12;

export const FORBIDDEN_DATABASES = Object.freeze([
  'dcmp_full_schema_b2',
  'dcmp_full_schema_validation',
  'dcmp_b5_tenant_isolation',
  'dcmp_c11_password_recovery',
  'dcmp_ci_placeholder',
  'postgres',
  'template0',
  'template1',
]);

export const ORG_A = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
export const ORG_B = 'c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

/** Same fixture UUIDs as C2.2-S1 — bridged into auth store only. */
export const FIXTURES = Object.freeze([
  Object.freeze({
    label: 'Org A Admin',
    id: 'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001',
    email: 'c22-admin-a@example.test',
    organizationId: ORG_A,
    roleName: 'ORG_ADMIN',
    displayName: 'C2.2 Org A Admin',
    orgCode: 'C22_DL_ORG_A',
    orgDisplayName: 'C2.2 D-lite Organization A',
    expectRolesRead: true,
  }),
  Object.freeze({
    label: 'Org A Employee',
    id: 'c22a0002-aaaa-4aaa-8aaa-aaaaaaaa0002',
    email: 'c22-employee-a@example.test',
    organizationId: ORG_A,
    roleName: 'EMPLOYEE',
    displayName: 'C2.2 Org A Employee',
    orgCode: 'C22_DL_ORG_A',
    orgDisplayName: 'C2.2 D-lite Organization A',
    expectRolesRead: false,
  }),
  Object.freeze({
    label: 'Org B Admin',
    id: 'c22b0001-bbbb-4bbb-8bbb-bbbbbbbb0001',
    email: 'c22-admin-b@example.test',
    organizationId: ORG_B,
    roleName: 'ORG_ADMIN',
    displayName: 'C2.2 Org B Admin',
    orgCode: 'C22_DL_ORG_B',
    orgDisplayName: 'C2.2 D-lite Organization B',
    expectRolesRead: true,
  }),
  Object.freeze({
    label: 'Org B Employee',
    id: 'c22b0002-bbbb-4bbb-8bbb-bbbbbbbb0002',
    email: 'c22-employee-b@example.test',
    organizationId: ORG_B,
    roleName: 'EMPLOYEE',
    displayName: 'C2.2 Org B Employee',
    orgCode: 'C22_DL_ORG_B',
    orgDisplayName: 'C2.2 D-lite Organization B',
    expectRolesRead: false,
  }),
]);

export const FIXTURE_IDS = Object.freeze(FIXTURES.map((f) => f.id));

export class BridgeGateError extends Error {
  constructor(message, code = 'GATE_FAILED') {
    super(message);
    this.name = 'BridgeGateError';
    this.code = code;
  }
}

/** Match apps/backend/src/modules/auth/crypto/password-hasher.ts */
export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 32).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  const [algo, salt, hash] = String(stored || '').split('$');
  if (algo !== 'scrypt' || !salt || !hash) return false;
  const next = scryptSync(password, salt, 32).toString('hex');
  try {
    return timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(next, 'hex'));
  } catch {
    return false;
  }
}

export function sanitizeLogMessage(message) {
  let s = String(message ?? '');
  s = s.replace(/scrypt\$[0-9a-f]+\$[0-9a-f]+/gi, 'scrypt$[REDACTED]');
  s = s.replace(/password_hash\s*[=:]\s*\S+/gi, 'password_hash=[REDACTED]');
  s = s.replace(/postgresql:\/\/[^\s'"]+/gi, 'postgresql://[REDACTED]');
  s = s.replace(/PGPASSWORD\s*[=:]\s*\S+/gi, 'PGPASSWORD=[REDACTED]');
  s = s.replace(
    new RegExp(`${PASSWORD_ENV}\\s*[=:]\\s*\\S+`, 'gi'),
    `${PASSWORD_ENV}=[REDACTED]`,
  );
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
    authDatabase: null,
    confirmAuthDatabase: null,
    appDatabase: null,
    confirmAppDatabase: null,
    host: process.env.DCMP_VALIDATION_PGHOST || process.env.PGHOST || '127.0.0.1',
    port: process.env.DCMP_VALIDATION_PGPORT || process.env.PGPORT || '55432',
    bootstrapUser: process.env.DCMP_VALIDATION_PGUSER || process.env.PGUSER || BOOTSTRAP_USER,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v == null) throw new BridgeGateError(`Missing value for ${a}`, 'CLI_ARGS');
      return v;
    };
    switch (a) {
      case '--mode':
        out.mode = next();
        break;
      case '--auth-database':
        out.authDatabase = next();
        break;
      case '--confirm-auth-database':
        out.confirmAuthDatabase = next();
        break;
      case '--app-database':
        out.appDatabase = next();
        break;
      case '--confirm-app-database':
        out.confirmAppDatabase = next();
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
        throw new BridgeGateError(`Unknown argument: ${a}`, 'CLI_ARGS');
    }
  }
  return out;
}

export function assertCliTarget(cfg) {
  const {
    mode,
    authDatabase,
    confirmAuthDatabase,
    appDatabase,
    confirmAppDatabase,
    bootstrapUser,
  } = cfg;
  if (mode !== 'provision' && mode !== 'verify') {
    throw new BridgeGateError(
      `Unsupported mode '${mode}'. Allowed: provision, verify.`,
      'MODE_FORBIDDEN',
    );
  }
  if (!authDatabase || !confirmAuthDatabase || !appDatabase || !confirmAppDatabase) {
    throw new BridgeGateError(
      `Required: --auth-database ${AUTH_DATABASE} --confirm-auth-database ${AUTH_DATABASE} ` +
        `--app-database ${APP_DATABASE} --confirm-app-database ${APP_DATABASE}`,
      'CLI_ARGS',
    );
  }
  if (authDatabase !== confirmAuthDatabase) {
    throw new BridgeGateError(
      `--auth-database (${authDatabase}) does not match --confirm-auth-database (${confirmAuthDatabase})`,
      'CONFIRM_MISMATCH',
    );
  }
  if (appDatabase !== confirmAppDatabase) {
    throw new BridgeGateError(
      `--app-database (${appDatabase}) does not match --confirm-app-database (${confirmAppDatabase})`,
      'CONFIRM_MISMATCH',
    );
  }
  if (authDatabase !== AUTH_DATABASE) {
    throw new BridgeGateError(
      `Wrong auth database '${authDatabase}'. Only ${AUTH_DATABASE} is allowed.`,
      'WRONG_AUTH_DATABASE',
    );
  }
  if (appDatabase !== APP_DATABASE) {
    throw new BridgeGateError(
      `Wrong app database '${appDatabase}'. Only ${APP_DATABASE} is allowed.`,
      'WRONG_APP_DATABASE',
    );
  }
  if (FORBIDDEN_DATABASES.includes(authDatabase) || FORBIDDEN_DATABASES.includes(appDatabase)) {
    throw new BridgeGateError('Protected database refused', 'PROTECTED_DATABASE');
  }
  if (bootstrapUser !== BOOTSTRAP_USER) {
    throw new BridgeGateError(
      `Wrong connection identity '${bootstrapUser}'. Requires ${BOOTSTRAP_USER}.`,
      'WRONG_IDENTITY',
    );
  }
}

export function assertConnectionIdentity({
  currentDatabase,
  currentUser,
  sessionUser,
  expectedDatabase,
  expectedUser = BOOTSTRAP_USER,
}) {
  if (FORBIDDEN_DATABASES.includes(currentDatabase)) {
    throw new BridgeGateError(
      `Protected database refused: ${currentDatabase}`,
      'PROTECTED_DATABASE',
    );
  }
  if (currentDatabase !== expectedDatabase) {
    throw new BridgeGateError(
      `Unexpected current_database()='${currentDatabase}'; expected '${expectedDatabase}'`,
      'WRONG_DATABASE',
    );
  }
  if (currentUser !== expectedUser || sessionUser !== expectedUser) {
    throw new BridgeGateError(
      `Unexpected identity current_user='${currentUser}' session_user='${sessionUser}' (expected ${expectedUser})`,
      'WRONG_IDENTITY',
    );
  }
}

export function requireFixturePassword(env = process.env) {
  const password = env[PASSWORD_ENV];
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    throw new BridgeGateError(
      `${PASSWORD_ENV} must be set to a disposable test password of at least ${MIN_PASSWORD_LENGTH} characters`,
      'PASSWORD_ENV',
    );
  }
  return password;
}

export function assertPasswordHashFormat(stored) {
  if (!/^scrypt\$[0-9a-f]+\$[0-9a-f]+$/i.test(String(stored || ''))) {
    throw new BridgeGateError('password_hash is missing or not scrypt$salt$hash', 'PASSWORD_HASH');
  }
}

async function connect({ host, port, user, database }) {
  const client = new pg.Client({ host, port: Number(port), user, database });
  await client.connect();
  return client;
}

async function fetchIdentity(client) {
  const { rows } = await client.query(
    `SELECT current_database() AS db, current_user AS usr, session_user AS sess`,
  );
  return {
    currentDatabase: rows[0].db,
    currentUser: rows[0].usr,
    sessionUser: rows[0].sess,
  };
}

async function loadAppFixtures(client) {
  const ids = FIXTURE_IDS;
  const { rows: users } = await client.query(
    `SELECT id::text AS id,
            organization_id::text AS organization_id,
            email,
            password_hash IS NULL AS pwd_null,
            deleted_at
     FROM public.users
     WHERE id = ANY($1::uuid[])
     ORDER BY email`,
    [ids],
  );
  const { rows: assignments } = await client.query(
    `SELECT ur.user_id::text AS user_id,
            ur.organization_id::text AS organization_id,
            r.name AS role_name
     FROM public.user_roles ur
     JOIN public.roles r
       ON r.id = ur.role_id AND r.organization_id = ur.organization_id
     WHERE ur.user_id = ANY($1::uuid[])
     ORDER BY ur.user_id`,
    [ids],
  );
  const { rows: orgs } = await client.query(
    `SELECT id::text AS id FROM public.organizations WHERE id = ANY($1::uuid[])`,
    [[ORG_A, ORG_B]],
  );
  const { rows: roleCounts } = await client.query(
    `SELECT organization_id::text AS organization_id, count(*)::int AS n
     FROM public.roles
     WHERE organization_id = ANY($1::uuid[])
     GROUP BY organization_id
     ORDER BY organization_id`,
    [[ORG_A, ORG_B]],
  );
  return { users, assignments, orgs, roleCounts };
}

async function loadAuthBridgeUsers(client) {
  const { rows } = await client.query(
    `SELECT id::text AS id,
            organization_id::text AS organization_id,
            email,
            password_hash,
            deleted_at
     FROM public.users
     WHERE id = ANY($1::uuid[])
     ORDER BY email`,
    [FIXTURE_IDS],
  );
  return rows;
}

export function assertAppFixturesIntact({ users, assignments, orgs, roleCounts }) {
  if (orgs.length !== 2) {
    throw new BridgeGateError(
      `App DB missing C2 organizations (found ${orgs.length})`,
      'APP_ORGS',
    );
  }
  if (users.length !== FIXTURES.length) {
    throw new BridgeGateError(
      `App DB fixture users expected ${FIXTURES.length}, found ${users.length}`,
      'APP_USERS',
    );
  }
  const byId = new Map(users.map((u) => [u.id, u]));
  const assignsByUser = new Map();
  for (const a of assignments) {
    if (!assignsByUser.has(a.user_id)) assignsByUser.set(a.user_id, []);
    assignsByUser.get(a.user_id).push(a);
  }
  for (const f of FIXTURES) {
    const u = byId.get(f.id);
    if (!u) {
      throw new BridgeGateError(`Missing app fixture user ${f.id}`, 'APP_USERS');
    }
    if (u.organization_id !== f.organizationId) {
      throw new BridgeGateError(`Org mismatch for ${f.id}`, 'UUID_PARITY');
    }
    if (String(u.email).toLowerCase() !== f.email.toLowerCase()) {
      throw new BridgeGateError(`Email mismatch for ${f.id}`, 'UUID_PARITY');
    }
    if (u.deleted_at != null) {
      throw new BridgeGateError(`Fixture user ${f.id} is deleted on app DB`, 'APP_USERS');
    }
    const assigns = assignsByUser.get(f.id) || [];
    if (assigns.length !== 1 || assigns[0].role_name !== f.roleName) {
      throw new BridgeGateError(
        `user_roles mismatch for ${f.id}: expected ${f.roleName}`,
        'APP_ROLES',
      );
    }
  }
  const countMap = new Map(roleCounts.map((r) => [r.organization_id, r.n]));
  if (countMap.get(ORG_A) !== 7 || countMap.get(ORG_B) !== 7) {
    throw new BridgeGateError('Unexpected roles-per-org counts on app DB', 'APP_ROLES');
  }
}

export function assertAuthBridgeReady(authUsers, password) {
  if (authUsers.length !== FIXTURES.length) {
    throw new BridgeGateError(
      `Auth bridge users expected ${FIXTURES.length}, found ${authUsers.length}`,
      'AUTH_USERS',
    );
  }
  const byId = new Map(authUsers.map((u) => [u.id, u]));
  for (const f of FIXTURES) {
    const u = byId.get(f.id);
    if (!u) throw new BridgeGateError(`Missing auth bridge user ${f.id}`, 'AUTH_USERS');
    if (u.organization_id !== f.organizationId) {
      throw new BridgeGateError(`Auth org mismatch for ${f.id}`, 'UUID_PARITY');
    }
    if (String(u.email).toLowerCase() !== f.email.toLowerCase()) {
      throw new BridgeGateError(`Auth email mismatch for ${f.id}`, 'UUID_PARITY');
    }
    if (u.deleted_at != null) {
      throw new BridgeGateError(`Auth bridge user ${f.id} is deleted`, 'AUTH_USERS');
    }
    assertPasswordHashFormat(u.password_hash);
    if (password != null && !verifyPassword(password, u.password_hash)) {
      throw new BridgeGateError(
        `Auth bridge password verification failed for ${f.label}`,
        'PASSWORD_VERIFY',
      );
    }
  }
}

export function assertUuidParity(appUsers, authUsers) {
  const app = new Map(appUsers.map((u) => [u.id, u]));
  const auth = new Map(authUsers.map((u) => [u.id, u]));
  for (const id of FIXTURE_IDS) {
    const a = app.get(id);
    const b = auth.get(id);
    if (!a || !b) {
      throw new BridgeGateError(`UUID parity incomplete for ${id}`, 'UUID_PARITY');
    }
    if (a.organization_id !== b.organization_id) {
      throw new BridgeGateError(`organization_id parity failed for ${id}`, 'UUID_PARITY');
    }
    if (String(a.email).toLowerCase() !== String(b.email).toLowerCase()) {
      throw new BridgeGateError(`email parity failed for ${id}`, 'UUID_PARITY');
    }
  }
}

async function upsertAuthBridge(client, password) {
  const orgs = [
    {
      id: ORG_A,
      orgCode: 'C22_DL_ORG_A',
      displayName: 'C2.2 D-lite Organization A',
    },
    {
      id: ORG_B,
      orgCode: 'C22_DL_ORG_B',
      displayName: 'C2.2 D-lite Organization B',
    },
  ];

  await client.query('BEGIN');
  try {
    for (const org of orgs) {
      await client.query(
        `INSERT INTO public.organizations (id, org_code, display_name, status, data_region)
         VALUES ($1::uuid, $2, $3, 'ACTIVE', 'us-east-1')
         ON CONFLICT (id) DO UPDATE
           SET status = 'ACTIVE',
               suspended_at = NULL,
               display_name = EXCLUDED.display_name`,
        [org.id, org.orgCode, org.displayName],
      );
    }

    for (const f of FIXTURES) {
      const passwordHash = hashPassword(password);
      await client.query(
        `INSERT INTO public.users
           (id, organization_id, email, display_name, password_hash, roles, deleted_at)
         VALUES ($1::uuid, $2::uuid, $3, $4, $5, ARRAY['inspector']::text[], NULL)
         ON CONFLICT (id) DO UPDATE
           SET email = EXCLUDED.email,
               display_name = EXCLUDED.display_name,
               password_hash = EXCLUDED.password_hash,
               roles = EXCLUDED.roles,
               deleted_at = NULL,
               organization_id = EXCLUDED.organization_id`,
        [f.id, f.organizationId, f.email, f.displayName, passwordHash],
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* ignore */
    }
    throw err;
  }
}

async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  if (args.help) {
    safeLog(
      `provision-d-lite-login-bridge.mjs\n` +
        `Required: --mode provision|verify\n` +
        `  --auth-database ${AUTH_DATABASE} --confirm-auth-database ${AUTH_DATABASE}\n` +
        `  --app-database ${APP_DATABASE} --confirm-app-database ${APP_DATABASE}\n` +
        `Provision also requires ${PASSWORD_ENV} (disposable; never logged).`,
    );
    return 0;
  }

  assertCliTarget(args);

  const cfg = {
    host: args.host,
    port: args.port,
    user: args.bootstrapUser,
  };

  let appClient;
  let authClient;
  try {
    appClient = await connect({ ...cfg, database: args.appDatabase });
    const appId = await fetchIdentity(appClient);
    assertConnectionIdentity({ ...appId, expectedDatabase: APP_DATABASE });

    authClient = await connect({ ...cfg, database: args.authDatabase });
    const authId = await fetchIdentity(authClient);
    assertConnectionIdentity({ ...authId, expectedDatabase: AUTH_DATABASE });

    const appFixtures = await loadAppFixtures(appClient);
    assertAppFixturesIntact(appFixtures);
    safeLog(`app fixtures intact on ${APP_DATABASE} (4 users, user_roles preserved)`);

    if (args.mode === 'provision') {
      const password = requireFixturePassword();
      await upsertAuthBridge(authClient, password);
      safeLog(`auth bridge upserted on ${AUTH_DATABASE} (password hashes set; plaintext not logged)`);
    }

    const passwordForVerify =
      args.mode === 'provision' || process.env[PASSWORD_ENV]
        ? requireFixturePassword()
        : null;

    const authUsers = await loadAuthBridgeUsers(authClient);
    assertAuthBridgeReady(authUsers, passwordForVerify);
    assertUuidParity(appFixtures.users, authUsers);
    safeLog(`UUID parity OK across ${AUTH_DATABASE} and ${APP_DATABASE}`);
    safeLog(`mode=${args.mode} result=PASS`);
    return 0;
  } finally {
    if (appClient) await appClient.end().catch(() => undefined);
    if (authClient) await authClient.end().catch(() => undefined);
  }
}

export { main };

const runningAsMain = (() => {
  try {
    if (!process.argv[1]) return false;
    return (
      pathResolve(realpathSync(process.argv[1])).toLowerCase() ===
      pathResolve(fileURLToPath(import.meta.url)).toLowerCase()
    );
  } catch {
    return false;
  }
})();

if (runningAsMain) {
  main().then(
    (code) => process.exit(code ?? 0),
    (err) => {
      safeError(
        err instanceof Error
          ? `${err.name}:${err.code || ''}: ${err.message}`
          : String(err),
      );
      process.exit(1);
    },
  );
}
