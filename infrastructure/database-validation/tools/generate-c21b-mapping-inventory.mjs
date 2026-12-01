#!/usr/bin/env node
/**
 * C2.1b — Deterministic mapping inventory from final mapping lock.
 * Authority: doc/PHASE_2_2_MILESTONE_C2_1B_FINAL_MAPPING_LOCK.md
 * Does not invent pairs; parses Y cells only.
 */
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../../..');
const LOCK = join(ROOT, 'doc/PHASE_2_2_MILESTONE_C2_1B_FINAL_MAPPING_LOCK.md');
const OUT_DIR = join(ROOT, 'infrastructure/database-validation/full-schema/generated');
const OUT_JSON = join(OUT_DIR, 'c21b_mapping_inventory.json');
/** Historical C2.1b-only digest (before P3-M3.1 domains.manage additive pairs). */
const C21B_BASELINE_SHA256 = '7153e0296c2ea2264b340e4cadac17fc506db1b981524a1e198daf9a45f92d35';
/** Current inventory digest including P3-M3.1 S20 ORG_OWNER/ORG_ADMIN domains.manage. */
const EXPECTED_SHA256 = '02dc3cb3dd03b3f7a0dd980853182dbbc068aa855d5bbd59a305c660017b51b4';

const M31_ADDITIVE_CUSTOMER_PAIRS = [
  { namespace: 'customer', role: 'ORG_ADMIN', permission_key: 'customer.domains.manage' },
  { namespace: 'customer', role: 'ORG_OWNER', permission_key: 'customer.domains.manage' },
];

const PLAT_ROLES = [
  'PLATFORM_SUPER_ADMIN',
  'PLATFORM_OPS_ADMIN',
  'PLATFORM_SUPPORT',
  'PLATFORM_AUDITOR',
];
const CUST_ROLES = [
  'ORG_OWNER',
  'ORG_ADMIN',
  'ORG_MANAGER',
  'ORG_SUPERVISOR',
  'CHECKLIST_AUTHOR',
  'EMPLOYEE',
  'ORG_AUDITOR',
];

function fail(msg) {
  console.error(`ERROR: ${msg}`);
  process.exit(1);
}

function parseSection(section, roles) {
  const rows = [];
  const re = /^\| `([a-z0-9_.]+)` \|(.+)\|$/;
  for (const line of section.split(/\r?\n/)) {
    const m = line.match(re);
    if (!m) continue;
    const key = m[1];
    const vals = m[2].split('|').map((c) => c.trim());
    if (vals.length !== roles.length) fail(`bad width for ${key}: ${vals.length}`);
    if (vals.some((v) => v !== 'Y' && v !== 'N')) fail(`bad cell for ${key}: ${vals}`);
    rows.push({ key, vals });
  }
  return rows;
}

function main() {
  const text = readFileSync(LOCK, 'utf8');
  const platSection = text.split('## 5. Final mapping matrix')[1].split('## 6. Final mapping matrix')[0];
  const custSection = text.split('## 6. Final mapping matrix')[1].split('## 7. Security')[0];
  const plat = parseSection(platSection, PLAT_ROLES);
  const cust = parseSection(custSection, CUST_ROLES);
  if (plat.length !== 24) fail(`expected 24 platform keys, got ${plat.length}`);
  if (cust.length !== 41) fail(`expected 41 customer keys, got ${cust.length}`);

  const pairs = [];
  for (const { key, vals } of plat) {
    vals.forEach((v, i) => {
      if (v === 'Y') {
        if (!key.startsWith('platform.')) fail(`non-platform key ${key}`);
        pairs.push({ namespace: 'platform', role: PLAT_ROLES[i], permission_key: key });
      }
    });
  }
  for (const { key, vals } of cust) {
    vals.forEach((v, i) => {
      if (v === 'Y') {
        if (!key.startsWith('customer.')) fail(`non-customer key ${key}`);
        pairs.push({ namespace: 'customer', role: CUST_ROLES[i], permission_key: key });
      }
    });
  }

  // P3-M3.1 additive pairs (not in C2.1b lock matrix; authorized by Phase A PO).
  for (const a of M31_ADDITIVE_CUSTOMER_PAIRS) {
    pairs.push({ ...a });
  }

  pairs.sort((a, b) => {
    const ka = `${a.namespace}|${a.role}|${a.permission_key}`;
    const kb = `${b.namespace}|${b.role}|${b.permission_key}`;
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });

  const platform = pairs.filter((p) => p.namespace === 'platform');
  const customer = pairs.filter((p) => p.namespace === 'customer');
  if (platform.length !== 55 || customer.length !== 163 || pairs.length !== 218) {
    fail(`counts ${platform.length}/${customer.length}/${pairs.length}`);
  }

  const canon =
    pairs.map((p) => `${p.namespace}|${p.role}|${p.permission_key}`).join('\n') + '\n';
  const digest = createHash('sha256').update(canon, 'utf8').digest('hex');
  if (digest !== EXPECTED_SHA256) fail(`sha256 ${digest} != ${EXPECTED_SHA256}`);
  // Sanity: baseline-only digest remains distinct.
  if (digest === C21B_BASELINE_SHA256) fail('digest unexpectedly equals C2.1b baseline');

  const inv = {
    source:
      'doc/PHASE_2_2_MILESTONE_C2_1B_FINAL_MAPPING_LOCK.md + P3-M3.1 S20 customer.domains.manage',
    generated_at: '2026-11-27',
    authority:
      'C2.1b final mapping lock; D-C21B-01..17; D-C21B-IMPL; P3-M3.1 Phase A (customer.domains.manage)',
    counts: { platform: 55, customer: 163, overall: 218 },
    canonical_sha256: digest,
    platform,
    customer,
  };

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(OUT_JSON, `${JSON.stringify(inv, null, 2)}\n`, 'utf8');
  console.log(`Wrote ${OUT_JSON}`);
  console.log(`canonical_sha256=${digest}`);
  console.log(`counts platform=${platform.length} customer=${customer.length} overall=${pairs.length}`);
}

main();
