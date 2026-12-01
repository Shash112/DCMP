/**
 * Unit tests for C2.1b exact-set helpers — no PostgreSQL writes.
 * Run: node --test infrastructure/database-validation/tools/__tests__/c21b-mapping-exact-set.unit.test.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertInventoryIntegrity,
  compareCustomerExactSet,
  EXPECTED_CUSTOMER_PAIR_COUNT,
  EXPECTED_INVENTORY_SHA256,
  EXPECTED_PLATFORM_PAIR_COUNT,
  normalizePairList,
} from '../c21b-mapping-exact-set.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const INV_PATH = resolve(
  __dirname,
  '../../full-schema/generated/c21b_mapping_inventory.json',
);
const ORG_A = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG_B = 'c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function loadInv() {
  return JSON.parse(readFileSync(INV_PATH, 'utf8'));
}

function materialize(orgId, customerPairs) {
  return customerPairs.map((p) => ({
    organization_id: orgId,
    role: p.role,
    permission_key: p.permission_key,
    role_id: `${orgId}-${p.role}`,
  }));
}

test('approved inventory integrity and SHA-256', () => {
  const inv = loadInv();
  const { digest, customerPairs, platformPairs } = assertInventoryIntegrity(inv);
  assert.equal(digest, EXPECTED_INVENTORY_SHA256);
  assert.equal(platformPairs.length, EXPECTED_PLATFORM_PAIR_COUNT);
  assert.equal(customerPairs.length, EXPECTED_CUSTOMER_PAIR_COUNT);
});

test('exact expected customer mapping set passes for org A and org B independently', () => {
  const { customerPairs } = assertInventoryIntegrity(loadInv());
  const a = compareCustomerExactSet(customerPairs, materialize(ORG_A, customerPairs), {
    organizationId: ORG_A,
  });
  const b = compareCustomerExactSet(customerPairs, materialize(ORG_B, customerPairs), {
    organizationId: ORG_B,
  });
  assert.equal(a.ok, true);
  assert.equal(b.ok, true);
  assert.equal(a.actualCount, EXPECTED_CUSTOMER_PAIR_COUNT);
  assert.equal(b.actualCount, EXPECTED_CUSTOMER_PAIR_COUNT);
  // Independent role ids
  const idsA = new Set(materialize(ORG_A, customerPairs).map((r) => r.role_id));
  const idsB = new Set(materialize(ORG_B, customerPairs).map((r) => r.role_id));
  for (const id of idsA) assert.equal(idsB.has(id), false);
});

test('missing mapping fails', () => {
  const { customerPairs } = assertInventoryIntegrity(loadInv());
  const rows = materialize(ORG_A, customerPairs).slice(1);
  const cmp = compareCustomerExactSet(customerPairs, rows, { organizationId: ORG_A });
  assert.equal(cmp.ok, false);
  assert.equal(cmp.missing.length, 1);
});

test('unexpected extra mapping fails', () => {
  const { customerPairs } = assertInventoryIntegrity(loadInv());
  const rows = [
    ...materialize(ORG_A, customerPairs),
    {
      organization_id: ORG_A,
      role: 'ORG_OWNER',
      permission_key: 'customer.not.in.lock',
      role_id: 'x',
    },
  ];
  const cmp = compareCustomerExactSet(customerPairs, rows, { organizationId: ORG_A });
  assert.equal(cmp.ok, false);
  assert.ok(cmp.extras.some((e) => e.includes('customer.not.in.lock')));
});

test('duplicate mapping fails', () => {
  const { customerPairs } = assertInventoryIntegrity(loadInv());
  const rows = materialize(ORG_A, customerPairs);
  rows.push({ ...rows[0] });
  const cmp = compareCustomerExactSet(customerPairs, rows, { organizationId: ORG_A });
  assert.equal(cmp.ok, false);
  assert.ok(cmp.duplicates.length >= 1);
});

test('wrong role code fails', () => {
  const { customerPairs } = assertInventoryIntegrity(loadInv());
  const rows = materialize(ORG_A, customerPairs);
  rows[0] = { ...rows[0], role: 'NOT_A_BASELINE_ROLE' };
  const cmp = compareCustomerExactSet(customerPairs, rows, { organizationId: ORG_A });
  assert.equal(cmp.ok, false);
  assert.ok(cmp.invalidRole.length >= 1);
});

test('cross-organization role/mapping association fails', () => {
  const { customerPairs } = assertInventoryIntegrity(loadInv());
  const rowsB = materialize(ORG_B, customerPairs);
  const cmp = compareCustomerExactSet(customerPairs, rowsB, { organizationId: ORG_A });
  assert.equal(cmp.ok, false);
  assert.equal(cmp.wrongOrgCount, EXPECTED_CUSTOMER_PAIR_COUNT);
});

test('org A and org B evaluated independently (A pass, B missing fails only B)', () => {
  const { customerPairs } = assertInventoryIntegrity(loadInv());
  const a = compareCustomerExactSet(customerPairs, materialize(ORG_A, customerPairs), {
    organizationId: ORG_A,
  });
  const b = compareCustomerExactSet(
    customerPairs,
    materialize(ORG_B, customerPairs).slice(0, 100),
    { organizationId: ORG_B },
  );
  assert.equal(a.ok, true);
  assert.equal(b.ok, false);
});

test('invalid inventory fails closed', () => {
  assert.throws(() => assertInventoryIntegrity(null), /missing/);
  assert.throws(
    () => assertInventoryIntegrity({ platform: [], customer: [] }),
    /platform count/,
  );
});

test('inventory hash mismatch fails closed', () => {
  const inv = loadInv();
  inv.canonical_sha256 = '0'.repeat(64);
  assert.throws(() => assertInventoryIntegrity(inv), /canonical_sha256 mismatch/);
});

test('duplicate inventory entries fail closed', () => {
  const inv = loadInv();
  // Keep length but duplicate first pair over second → fail-closed on duplicates
  inv.customer = inv.customer.map((p, i) => (i === 1 ? { ...inv.customer[0] } : p));
  assert.throws(() => assertInventoryIntegrity(inv), /duplicate inventory/);
});

test('altered inventory body fails recomputed hash', () => {
  const inv = loadInv();
  inv.customer[0] = {
    ...inv.customer[0],
    permission_key: 'customer.altered.key',
  };
  // keep count by not adding; wrong key → digest mismatch (canonical may still match stored field)
  assert.throws(() => assertInventoryIntegrity(inv), /recomputed inventory sha256 mismatch/);
});

test('normalizePairList is deterministic', () => {
  const { customerPairs } = assertInventoryIntegrity(loadInv());
  const a = normalizePairList(customerPairs);
  const b = normalizePairList([...customerPairs].reverse());
  assert.deepEqual(a, b);
});

test('platform pair count expectation preserved in integrity helper', () => {
  const inv = loadInv();
  const { platformPairs } = assertInventoryIntegrity(inv);
  assert.equal(platformPairs.length, 55);
});
