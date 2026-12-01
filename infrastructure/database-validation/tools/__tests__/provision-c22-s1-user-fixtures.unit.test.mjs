/**
 * Pure unit tests for C2.2-S1 fixture provisioner safety / idempotency.
 * No PostgreSQL connections or writes.
 *
 * Run:
 *   node --test infrastructure/database-validation/tools/__tests__/provision-c22-s1-user-fixtures.unit.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_DATABASE,
  BOOTSTRAP_USER,
  FIXTURES,
  FORBIDDEN_DATABASES,
  ORG_A,
  ORG_B,
  ProvisionGateError,
  assertBaselines,
  assertCliTarget,
  assertConnectionIdentity,
  assertOrganizationsPresent,
  assertPermissionMatrix,
  assertTransactionOutcome,
  classifyFixtureState,
  parseArgs,
  sanitizeLogMessage,
} from '../provision-c22-s1-user-fixtures.mjs';

const ROLE_A_ADMIN = 'role-a-admin';
const ROLE_A_EMP = 'role-a-emp';
const ROLE_B_ADMIN = 'role-b-admin';
const ROLE_B_EMP = 'role-b-emp';

function resolvedRoleIds() {
  return {
    [`${ORG_A}|ORG_ADMIN`]: ROLE_A_ADMIN,
    [`${ORG_A}|EMPLOYEE`]: ROLE_A_EMP,
    [`${ORG_B}|ORG_ADMIN`]: ROLE_B_ADMIN,
    [`${ORG_B}|EMPLOYEE`]: ROLE_B_EMP,
  };
}

function exactUsers() {
  return FIXTURES.map((f) => ({
    id: f.id,
    organizationId: f.organizationId,
    email: f.email,
    deletedAt: null,
  }));
}

function exactAssignments() {
  const roles = resolvedRoleIds();
  return FIXTURES.map((f) => ({
    userId: f.id,
    organizationId: f.organizationId,
    roleId: roles[`${f.organizationId}|${f.roleName}`],
    roleName: f.roleName,
  }));
}

test('wrong database rejected', () => {
  assert.throws(
    () =>
      assertCliTarget({
        database: 'dcmp_other',
        confirmDatabase: 'dcmp_other',
        mode: 'provision',
        bootstrapUser: BOOTSTRAP_USER,
      }),
    (err) => err instanceof ProvisionGateError && err.code === 'WRONG_DATABASE',
  );
});

test('wrong confirmation flag rejected', () => {
  assert.throws(
    () =>
      assertCliTarget({
        database: ALLOWED_DATABASE,
        confirmDatabase: 'dcmp_validation',
        mode: 'provision',
        bootstrapUser: BOOTSTRAP_USER,
      }),
    (err) => err instanceof ProvisionGateError && err.code === 'CONFIRM_MISMATCH',
  );
});

test('protected database rejected', () => {
  for (const db of FORBIDDEN_DATABASES) {
    assert.throws(
      () =>
        assertConnectionIdentity({
          currentDatabase: db,
          currentUser: BOOTSTRAP_USER,
          sessionUser: BOOTSTRAP_USER,
        }),
      (err) => err instanceof ProvisionGateError && err.code === 'PROTECTED_DATABASE',
    );
  }
});

test('wrong connection identity rejected', () => {
  assert.throws(
    () =>
      assertCliTarget({
        database: ALLOWED_DATABASE,
        confirmDatabase: ALLOWED_DATABASE,
        mode: 'provision',
        bootstrapUser: 'dcmp_app',
      }),
    (err) => err instanceof ProvisionGateError && err.code === 'WRONG_IDENTITY',
  );
  assert.throws(
    () =>
      assertConnectionIdentity({
        currentDatabase: ALLOWED_DATABASE,
        currentUser: 'dcmp_app',
        sessionUser: 'dcmp_app',
      }),
    (err) => err instanceof ProvisionGateError && err.code === 'WRONG_IDENTITY',
  );
  assert.throws(
    () =>
      assertConnectionIdentity({
        currentDatabase: ALLOWED_DATABASE,
        currentUser: BOOTSTRAP_USER,
        sessionUser: 'someone_else',
      }),
    (err) => err instanceof ProvisionGateError && err.code === 'WRONG_IDENTITY',
  );
});

test('UUID collision / mismatched existing user fails closed', () => {
  const users = exactUsers();
  users[0] = { ...users[0], email: 'wrong@example.test' };
  const state = classifyFixtureState({
    existingUsers: users,
    existingAssignments: exactAssignments(),
    resolvedRoleIds: resolvedRoleIds(),
  });
  assert.equal(state.action, 'fail');
  assert.equal(state.code, 'UUID_COLLISION');
});

test('email collision fails closed', () => {
  const users = [
    {
      id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
      organizationId: ORG_A,
      email: FIXTURES[0].email,
      deletedAt: null,
    },
  ];
  const state = classifyFixtureState({
    existingUsers: users,
    existingAssignments: [],
    resolvedRoleIds: resolvedRoleIds(),
  });
  assert.equal(state.action, 'fail');
  assert.equal(state.code, 'EMAIL_COLLISION');
});

test('missing organization fails closed', () => {
  assert.throws(
    () => assertOrganizationsPresent([ORG_A]),
    (err) => err instanceof ProvisionGateError && err.code === 'MISSING_ORGANIZATION',
  );
});

test('missing role fails closed', () => {
  const roles = resolvedRoleIds();
  delete roles[`${ORG_A}|ORG_ADMIN`];
  const state = classifyFixtureState({
    existingUsers: [],
    existingAssignments: [],
    resolvedRoleIds: roles,
  });
  assert.equal(state.action, 'fail');
  assert.equal(state.code, 'MISSING_ROLE');
});

test('partial fixtures fail closed', () => {
  const users = exactUsers().slice(0, 2);
  const assigns = exactAssignments().slice(0, 2);
  const state = classifyFixtureState({
    existingUsers: users,
    existingAssignments: assigns,
    resolvedRoleIds: resolvedRoleIds(),
  });
  assert.equal(state.action, 'fail');
  assert.equal(state.code, 'PARTIAL_FIXTURES');
});

test('exact existing fixtures are a no-op', () => {
  const state = classifyFixtureState({
    existingUsers: exactUsers(),
    existingAssignments: exactAssignments(),
    resolvedRoleIds: resolvedRoleIds(),
  });
  assert.equal(state.action, 'noop');
  assert.equal(state.code, 'IDEMPOTENT');
});

test('empty fixtures classify as insert', () => {
  const state = classifyFixtureState({
    existingUsers: [],
    existingAssignments: [],
    resolvedRoleIds: resolvedRoleIds(),
  });
  assert.equal(state.action, 'insert');
  assert.equal(state.code, 'EMPTY');
});

test('mismatched existing role assignment fails closed', () => {
  const assigns = exactAssignments();
  assigns[0] = { ...assigns[0], roleId: ROLE_A_EMP };
  const state = classifyFixtureState({
    existingUsers: exactUsers(),
    existingAssignments: assigns,
    resolvedRoleIds: resolvedRoleIds(),
  });
  assert.equal(state.action, 'fail');
  assert.equal(state.code, 'MISMATCHED_ASSIGNMENT');
});

test('transaction failure triggers rollback contract', () => {
  const failed = assertTransactionOutcome({
    committed: false,
    assertionsPassed: false,
    rolledBackOnFailure: true,
  });
  assert.equal(failed.ok, false);
  assert.throws(
    () =>
      assertTransactionOutcome({
        committed: true,
        assertionsPassed: false,
        rolledBackOnFailure: false,
      }),
    (err) => err instanceof ProvisionGateError && err.code === 'TX_ROLLBACK',
  );
});

test('password hashes and connection strings are not logged', () => {
  const dirty =
    'hash=scrypt$deadbeefcafebabe$0123456789abcdef0123456789abcdef ' +
    'url=postgresql://dcmp_val_super:secret@127.0.0.1:55432/dcmp_c2_rbac ' +
    'PGPASSWORD=supersecret password_hash=scrypt$aa$bb';
  const clean = sanitizeLogMessage(dirty);
  assert.equal(clean.includes('scrypt$deadbeef'), false);
  assert.equal(clean.includes('secret'), false);
  assert.equal(clean.includes('postgresql://dcmp_val_super'), false);
  assert.match(clean, /scrypt\$\[REDACTED\]/);
  assert.match(clean, /postgresql:\/\/\[REDACTED\]/);
  assert.match(clean, /PGPASSWORD=\[REDACTED\]/);
  assert.match(clean, /password_hash=\[REDACTED\]/);
});

test('baselines and permission matrix helpers enforce expectations', () => {
  assert.doesNotThrow(() =>
    assertBaselines({
      ledgerCount: 21,
      rolesOrgA: 7,
      rolesOrgB: 7,
      rpOrgA: 163,
      rpOrgB: 163,
      platformMappings: 55,
    }),
  );
  assert.throws(
    () =>
      assertBaselines({
        ledgerCount: 19,
        rolesOrgA: 7,
        rolesOrgB: 7,
        rpOrgA: 163,
        rpOrgB: 163,
        platformMappings: 55,
      }),
    (err) => err.code === 'LEDGER',
  );
  assert.doesNotThrow(() =>
    assertPermissionMatrix(
      FIXTURES.map((f) => ({ userId: f.id, hasRolesRead: f.expectRolesRead })),
    ),
  );
  assert.throws(
    () =>
      assertPermissionMatrix(
        FIXTURES.map((f) => ({ userId: f.id, hasRolesRead: !f.expectRolesRead })),
      ),
    (err) => err.code === 'PERMISSION_MATRIX',
  );
});

test('parseArgs requires dual database confirmation', () => {
  const parsed = parseArgs([
    '--mode',
    'verify',
    '--database',
    ALLOWED_DATABASE,
    '--confirm-database',
    ALLOWED_DATABASE,
  ]);
  assert.equal(parsed.mode, 'verify');
  assert.equal(parsed.database, ALLOWED_DATABASE);
  assert.throws(
    () =>
      assertCliTarget({
        ...parsed,
        mode: 'cleanup',
        bootstrapUser: BOOTSTRAP_USER,
      }),
    (err) => err.code === 'MODE_FORBIDDEN',
  );
});

test('valid connection identity accepted', () => {
  assert.doesNotThrow(() =>
    assertConnectionIdentity({
      currentDatabase: ALLOWED_DATABASE,
      currentUser: BOOTSTRAP_USER,
      sessionUser: BOOTSTRAP_USER,
    }),
  );
  assert.doesNotThrow(() => assertOrganizationsPresent([ORG_A, ORG_B]));
});
