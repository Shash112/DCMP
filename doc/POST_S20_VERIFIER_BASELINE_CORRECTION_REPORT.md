# Post-S20 Verifier Baseline Correction Report

| Field | Value |
| --- | --- |
| Date | 2 December 2026 |
| Authority | PO prompt — Post-S20 Verifier Baseline Correction |
| Scope | Stale assertion correction only |
| Database mutations | **None** |
| Git mutations | **None** |
| Conclusion | **SOURCE CORRECTION COMPLETE — LIVE RE-VERIFY BLOCKED (DB DOWN)** |

---

## 1. Stale assertions found

| Verifier | Stale assertion | Observed post-S20 expected state |
| --- | --- | --- |
| `verify-c21b-mappings.mjs` | `customer total 322` (`totalCust === '322'`) | **326** (= 163 × 2 orgs) |
| `verify-c21a-catalogue.mjs` | `No platform_role_permissions rows (C2.1a)` expecting **0** | **55** (accepted S18 seed) |

Inventory conventions already aligned (unchanged this task):

- `EXPECTED_CUSTOMER_PAIR_COUNT = 163`
- `EXPECTED_PLATFORM_PAIR_COUNT = 55`
- Inventory `canonical_sha256 = 02dc3cb3…51b4` (218 overall pairs)
- Customer catalogue key count = **42** (already asserted in c21a)

No unrelated assertions were modified. Unit tests under `__tests__/` did not hardcode the stale 322 / zero-platform-RP checks.

---

## 2. Files changed

| File | Change |
| --- | --- |
| `infrastructure/database-validation/tools/verify-c21b-mappings.mjs` | Expected customer total **322 → 326** |
| `infrastructure/database-validation/tools/verify-c21a-catalogue.mjs` | Replaced “zero platform RP” check with **count = 55 (S18)** |
| `doc/POST_S20_VERIFIER_BASELINE_CORRECTION_REPORT.md` | Created (this report) |

Not modified: migrations, Prisma, seeds, RLS/grants, Nest, fixtures, inventory JSON, exact-set helpers, `.env`, `packages/database/`.

---

## 3. Before / after expected values

### A. C2.1b mapping verifier

| Item | Before | After |
| --- | --- | --- |
| Record label | `customer total 322` | `customer total 326` |
| Comparison | `totalCust === '322'` | `totalCust === '326'` |
| Per-org exact-set | 163 (preserved) | 163 (preserved) |
| Platform mappings check | 55 (preserved) | 55 (preserved) |
| Exact-set / integrity | preserved | preserved |

### B. C2.1a catalogue verifier

| Item | Before | After |
| --- | --- | --- |
| Assertion | `No platform_role_permissions rows (C2.1a)` | `Platform role_permissions count = 55 (S18)` |
| Expected count | `0` | `55` |
| Integrity of other catalogue / ACL / ledger checks | unchanged | unchanged |

The check was **not removed**; it now validates the legitimate post-S18 platform mapping count.

---

## 4. Unit test results

| Suite | Result |
| --- | --- |
| `c21b-mapping-exact-set.unit.test.mjs` | **14/14 PASS** |
| `provision-c22-s1-user-fixtures.unit.test.mjs` | **17/17 PASS** |

---

## 5. Live verifier results and database target

| Target attempted | `dcmp_c2_rbac` @ `127.0.0.1:55432` |
| --- | --- |
| TCP reachability | **Connection refused** (port closed) |
| `verify-c21b-mappings.mjs` | **Not completed** — psql connection refused after inventory PASS |
| `verify-c21a-catalogue.mjs` | **Not completed** — all live checks failed with connection refused (allowlist correctly targets only `dcmp_c2_rbac`) |

**Safety allowlists were not bypassed.** Services were **not** started (task boundary: do not start/stop services). No alternate database was used.

Prior S20 apply report had already live-proven totals 326 / 163 / 42 / 55 on this DB when it was up; this task could not re-confirm live while Postgres is down.

---

## 6. Remaining failures / follow-ons

1. **Live re-verify required** when validation Postgres on `55432` is available again:
   - `node …/verify-c21b-mappings.mjs` → expect full PASS including `customer total 326`
   - `node …/verify-c21a-catalogue.mjs --database dcmp_c2_rbac --confirm-database dcmp_c2_rbac` → expect full PASS including `Platform role_permissions count = 55 (S18)`
2. No source residuals remain for the two stale assertions identified in the S20 apply report.

---

## 7. Confirmation — no database or Git mutations

| Restriction | Honored? |
| --- | --- |
| No SQL writes / migrations / Prisma / seeds / RLS | **Yes** |
| No Nest / Phase B / public resolver | **Yes** |
| No fixture regeneration | **Yes** |
| No `.env` / secrets / AWS / KMS | **Yes** |
| No service start/stop | **Yes** |
| No Git add/commit/push/reset/clean/stash | **Yes** |
| `packages/database/` preserved | **Yes** |

---

## Conclusion

### SOURCE CORRECTION COMPLETE — AWAITING LIVE RE-VERIFY / PO REVIEW

Both stale verifier baselines are corrected in source. Unit tests pass. Live confirmation against `dcmp_c2_rbac` is blocked because port `55432` refused connections; no service was started and no allowlist was bypassed.

**Stop. Await Product Owner review.**
