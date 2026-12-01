/**
 * C2.1b exact-set helpers (pure / fail-closed).
 * Used by verify-c21b-mappings.mjs and unit tests.
 * Does not touch PostgreSQL.
 */
import { createHash } from 'node:crypto';

/** C2.1b lock digest extended by P3-M3.1 S20 (+2 customer.domains.manage pairs). */
export const EXPECTED_INVENTORY_SHA256 =
  '02dc3cb3dd03b3f7a0dd980853182dbbc068aa855d5bbd59a305c660017b51b4';

/** Historical C2.1b-only digest (161 customer pairs) retained for reference. */
export const C21B_BASELINE_INVENTORY_SHA256 =
  '7153e0296c2ea2264b340e4cadac17fc506db1b981524a1e198daf9a45f92d35';

export const BASELINE_CUSTOMER_ROLES = Object.freeze([
  'ORG_OWNER',
  'ORG_ADMIN',
  'ORG_MANAGER',
  'ORG_SUPERVISOR',
  'CHECKLIST_AUTHOR',
  'EMPLOYEE',
  'ORG_AUDITOR',
]);

export const EXPECTED_CUSTOMER_PAIR_COUNT = 163;
export const EXPECTED_PLATFORM_PAIR_COUNT = 55;

/**
 * @param {{ role: string, permission_key: string, namespace?: string }} pair
 * @returns {string}
 */
export function pairKey(pair) {
  return `${pair.role}\u0000${pair.permission_key}`;
}

/**
 * @param {Array<{ role: string, permission_key: string }>} pairs
 * @returns {string[]}
 */
export function normalizePairList(pairs) {
  return [...pairs]
    .map((p) => `${p.role}|${p.permission_key}`)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * Fail-closed inventory load + integrity checks.
 * @param {unknown} inv
 * @param {{ expectedSha256?: string }} [opts]
 */
export function assertInventoryIntegrity(inv, opts = {}) {
  const expectedSha = opts.expectedSha256 ?? EXPECTED_INVENTORY_SHA256;
  if (!inv || typeof inv !== 'object') {
    throw new Error('inventory missing or not an object');
  }
  if (!Array.isArray(inv.platform) || !Array.isArray(inv.customer)) {
    throw new Error('inventory missing platform/customer arrays');
  }
  if (inv.platform.length !== EXPECTED_PLATFORM_PAIR_COUNT) {
    throw new Error(`inventory platform count ${inv.platform.length} != ${EXPECTED_PLATFORM_PAIR_COUNT}`);
  }
  if (inv.customer.length !== EXPECTED_CUSTOMER_PAIR_COUNT) {
    throw new Error(`inventory customer count ${inv.customer.length} != ${EXPECTED_CUSTOMER_PAIR_COUNT}`);
  }
  for (const p of inv.platform) {
    if (p.namespace !== 'platform' || typeof p.role !== 'string' || typeof p.permission_key !== 'string') {
      throw new Error(`malformed platform pair ${JSON.stringify(p)}`);
    }
    if (!p.permission_key.startsWith('platform.')) {
      throw new Error(`non-platform key in platform inventory: ${p.permission_key}`);
    }
  }
  for (const p of inv.customer) {
    if (p.namespace !== 'customer' || typeof p.role !== 'string' || typeof p.permission_key !== 'string') {
      throw new Error(`malformed customer pair ${JSON.stringify(p)}`);
    }
    if (!p.permission_key.startsWith('customer.')) {
      throw new Error(`non-customer key in customer inventory: ${p.permission_key}`);
    }
    if (!BASELINE_CUSTOMER_ROLES.includes(p.role)) {
      throw new Error(`unexpected customer role in inventory: ${p.role}`);
    }
  }

  const all = [...inv.platform, ...inv.customer];
  const seen = new Set();
  for (const p of all) {
    const k = `${p.namespace}|${p.role}|${p.permission_key}`;
    if (seen.has(k)) throw new Error(`duplicate inventory entry ${k}`);
    seen.add(k);
  }

  const canon =
    all
      .map((p) => `${p.namespace}|${p.role}|${p.permission_key}`)
      .sort()
      .join('\n') + '\n';
  const digest = createHash('sha256').update(canon, 'utf8').digest('hex');
  if (inv.canonical_sha256 !== expectedSha) {
    throw new Error(`inventory canonical_sha256 mismatch: ${inv.canonical_sha256}`);
  }
  if (digest !== expectedSha) {
    throw new Error(`recomputed inventory sha256 mismatch: ${digest}`);
  }
  return { digest, customerPairs: inv.customer, platformPairs: inv.platform };
}

/**
 * Compare expected vs actual customer pairs for one organization.
 * @param {Array<{ role: string, permission_key: string }>} expectedCustomer
 * @param {Array<{ organization_id?: string, role: string, permission_key: string, role_id?: string }>} actualRows
 * @param {{ organizationId: string, baselineRoles?: readonly string[] }} opts
 */
export function compareCustomerExactSet(expectedCustomer, actualRows, opts) {
  const orgId = opts.organizationId;
  const baseline = opts.baselineRoles ?? BASELINE_CUSTOMER_ROLES;
  const expected = normalizePairList(expectedCustomer);

  const wrongOrg = [];
  const invalidRole = [];
  const actualPairs = [];
  const dupSeen = new Set();
  const duplicates = [];

  for (const row of actualRows) {
    if (row.organization_id != null && row.organization_id !== orgId) {
      wrongOrg.push(row);
      continue;
    }
    if (!baseline.includes(row.role)) {
      invalidRole.push(`${row.role}|${row.permission_key}`);
      continue;
    }
    const line = `${row.role}|${row.permission_key}`;
    if (dupSeen.has(line)) duplicates.push(line);
    else dupSeen.add(line);
    actualPairs.push(line);
  }

  actualPairs.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  const expectedSet = new Set(expected);
  const actualSet = new Set(actualPairs);
  const missing = expected.filter((x) => !actualSet.has(x));
  const extras = actualPairs.filter((x) => !expectedSet.has(x));

  const ok =
    wrongOrg.length === 0 &&
    invalidRole.length === 0 &&
    duplicates.length === 0 &&
    missing.length === 0 &&
    extras.length === 0 &&
    actualPairs.length === EXPECTED_CUSTOMER_PAIR_COUNT &&
    expected.length === EXPECTED_CUSTOMER_PAIR_COUNT;

  return {
    ok,
    organizationId: orgId,
    expectedCount: expected.length,
    actualCount: actualPairs.length,
    missing,
    extras,
    duplicates,
    invalidRole,
    wrongOrgCount: wrongOrg.length,
  };
}

/**
 * Build SQL VALUES list for (role, key) pairs — caller supplies quoting.
 * @param {Array<{ role: string, permission_key: string }>} pairs
 */
export function sqlPairValues(pairs) {
  return pairs.map((p) => `('${p.role.replace(/'/g, "''")}','${p.permission_key.replace(/'/g, "''")}')`).join(',');
}
