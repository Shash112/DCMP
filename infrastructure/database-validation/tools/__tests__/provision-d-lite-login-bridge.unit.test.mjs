/**
 * Pure unit tests for D-lite login-bridge provisioner gates.
 * No PostgreSQL connections.
 *
 * Run:
 *   node --test infrastructure/database-validation/tools/__tests__/provision-d-lite-login-bridge.unit.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_DATABASE,
  AUTH_DATABASE,
  BOOTSTRAP_USER,
  FIXTURES,
  FORBIDDEN_DATABASES,
  ORG_A,
  ORG_B,
  PASSWORD_ENV,
  BridgeGateError,
  assertAuthBridgeReady,
  assertAppFixturesIntact,
  assertCliTarget,
  assertConnectionIdentity,
  assertUuidParity,
  hashPassword,
  parseArgs,
  requireFixturePassword,
  sanitizeLogMessage,
  verifyPassword,
} from '../provision-d-lite-login-bridge.mjs';

const validCli = {
  mode: 'provision',
  authDatabase: AUTH_DATABASE,
  confirmAuthDatabase: AUTH_DATABASE,
  appDatabase: APP_DATABASE,
  confirmAppDatabase: APP_DATABASE,
  bootstrapUser: BOOTSTRAP_USER,
};

test('hashPassword / verifyPassword matches scrypt$salt$hash', () => {
  const stored = hashPassword('DisposablePass12!');
  assert.match(stored, /^scrypt\$[0-9a-f]+\$[0-9a-f]+$/);
  assert.equal(verifyPassword('DisposablePass12!', stored), true);
  assert.equal(verifyPassword('wrong', stored), false);
});

test('sanitizeLogMessage redacts hashes and password env', () => {
  const hash = hashPassword('DisposablePass12!');
  const msg = sanitizeLogMessage(
    `password_hash=${hash} ${PASSWORD_ENV}=secret postgresql://u:p@h/db`,
  );
  assert.doesNotMatch(msg, /scrypt\$[0-9a-f]+\$[0-9a-f]+/i);
  assert.match(msg, /scrypt\$\[REDACTED\]|password_hash=\[REDACTED\]/);
  assert.match(msg, /postgresql:\/\/\[REDACTED\]/);
  assert.doesNotMatch(msg, /DisposablePass12!|secret/);
});

test('wrong auth database rejected', () => {
  assert.throws(
    () =>
      assertCliTarget({
        ...validCli,
        authDatabase: 'dcmp_other',
        confirmAuthDatabase: 'dcmp_other',
      }),
    (err) => err instanceof BridgeGateError && err.code === 'WRONG_AUTH_DATABASE',
  );
});

test('wrong app database rejected', () => {
  assert.throws(
    () =>
      assertCliTarget({
        ...validCli,
        appDatabase: 'dcmp_b5_tenant_isolation',
        confirmAppDatabase: 'dcmp_b5_tenant_isolation',
      }),
    (err) => err instanceof BridgeGateError && err.code === 'WRONG_APP_DATABASE',
  );
});

test('confirm mismatch rejected', () => {
  assert.throws(
    () =>
      assertCliTarget({
        ...validCli,
        confirmAuthDatabase: APP_DATABASE,
      }),
    (err) => err instanceof BridgeGateError && err.code === 'CONFIRM_MISMATCH',
  );
});

test('forbidden databases refused on identity check', () => {
  for (const db of FORBIDDEN_DATABASES) {
    assert.throws(
      () =>
        assertConnectionIdentity({
          currentDatabase: db,
          currentUser: BOOTSTRAP_USER,
          sessionUser: BOOTSTRAP_USER,
          expectedDatabase: db,
        }),
      (err) => err instanceof BridgeGateError && err.code === 'PROTECTED_DATABASE',
    );
  }
});

test('requireFixturePassword enforces min length', () => {
  assert.throws(
    () => requireFixturePassword({ [PASSWORD_ENV]: 'short' }),
    (err) => err instanceof BridgeGateError && err.code === 'PASSWORD_ENV',
  );
  assert.equal(
    requireFixturePassword({ [PASSWORD_ENV]: 'DisposablePass12!' }),
    'DisposablePass12!',
  );
});

test('parseArgs dual-database flags', () => {
  const parsed = parseArgs([
    '--mode',
    'verify',
    '--auth-database',
    AUTH_DATABASE,
    '--confirm-auth-database',
    AUTH_DATABASE,
    '--app-database',
    APP_DATABASE,
    '--confirm-app-database',
    APP_DATABASE,
  ]);
  assert.equal(parsed.mode, 'verify');
  assert.equal(parsed.authDatabase, AUTH_DATABASE);
  assert.equal(parsed.appDatabase, APP_DATABASE);
});

test('assertAppFixturesIntact / UUID parity happy path', () => {
  const users = FIXTURES.map((f) => ({
    id: f.id,
    organization_id: f.organizationId,
    email: f.email,
    deleted_at: null,
    pwd_null: true,
  }));
  const assignments = FIXTURES.map((f) => ({
    user_id: f.id,
    organization_id: f.organizationId,
    role_name: f.roleName,
  }));
  assertAppFixturesIntact({
    users,
    assignments,
    orgs: [{ id: ORG_A }, { id: ORG_B }],
    roleCounts: [
      { organization_id: ORG_A, n: 7 },
      { organization_id: ORG_B, n: 7 },
    ],
  });

  const password = 'DisposablePass12!';
  const authUsers = FIXTURES.map((f) => ({
    id: f.id,
    organization_id: f.organizationId,
    email: f.email,
    password_hash: hashPassword(password),
    deleted_at: null,
  }));
  assertAuthBridgeReady(authUsers, password);
  assertUuidParity(users, authUsers);
});

test('UUID parity fails on org drift', () => {
  const users = FIXTURES.map((f) => ({
    id: f.id,
    organization_id: f.organizationId,
    email: f.email,
  }));
  const authUsers = FIXTURES.map((f, i) => ({
    id: f.id,
    organization_id: i === 0 ? ORG_B : f.organizationId,
    email: f.email,
  }));
  assert.throws(
    () => assertUuidParity(users, authUsers),
    (err) => err instanceof BridgeGateError && err.code === 'UUID_PARITY',
  );
});
