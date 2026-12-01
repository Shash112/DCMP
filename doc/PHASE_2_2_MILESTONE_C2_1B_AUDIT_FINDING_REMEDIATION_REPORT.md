# Phase 2.2 Milestone C2.1b — Audit-Finding Remediation Report (M1 + L1)

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Source findings | `doc/PHASE_2_2_MILESTONE_C2_1B_INDEPENDENT_AUDIT_REPORT.md` |
| Scope | M1 exact-set verifier hardening + L1 decision-register wording |
| **Final verdict** | **PASS** |

---

## 1. Original findings

| ID | Severity | Finding |
| --- | --- | --- |
| **M1** | MEDIUM | Customer mapping verification used **count-only** (161), not exact role-permission pair comparison |
| **L1** | LOW | B1-A detail still said D-C21B-IMPL remains **PENDING**, contradicting AUTHORIZED IMPL status |

---

## 2. Files modified and why

| File | Change |
| --- | --- |
| `infrastructure/database-validation/tools/c21b-mapping-exact-set.mjs` | **Created** — pure fail-closed inventory integrity + customer exact-set compare helpers |
| `infrastructure/database-validation/tools/verify-c21b-mappings.mjs` | **Updated** — load inventory with integrity/hash checks; per-org exact-set; preserve platform/T13/privilege/RLS/ledger asserts |
| `infrastructure/database-validation/tools/__tests__/c21b-mapping-exact-set.unit.test.mjs` | **Created** — disposable unit tests (no DB writes) |
| `doc/PHASE_2_2_MILESTONE_C2_1B_PRODUCT_OWNER_DECISION_REGISTER.md` | **L1 only** — corrected B1-A status wording |
| `doc/PHASE_2_2_MILESTONE_C2_1B_AUDIT_FINDING_REMEDIATION_REPORT.md` | **Created** (this report) |

**Not modified:** final mapping lock, inventory JSON, S18 SQL, migrations, runner, provisioning scripts, Prisma/Nest, D-C21B-01…17 / B1-A decision substance.

---

## 3. Exact-set implementation details (M1)

1. Load `full-schema/generated/c21b_mapping_inventory.json`.  
2. `assertInventoryIntegrity` enforces:
   - object/array shape  
   - platform **55** / customer **161**  
   - namespace prefixes  
   - baseline customer role codes  
   - no duplicate inventory entries  
   - `canonical_sha256` and recomputed digest both equal  
     `7153e0296c2ea2264b340e4cadac17fc506db1b981524a1e198daf9a45f92d35`  
3. For each org (`ORG_A`, `ORG_B`):
   - assert 7 baseline roles  
   - SELECT actual `(organization_id, role, permission_key, role_id)` for baseline roles only  
   - `compareCustomerExactSet` detects missing, extras, duplicates, invalid roles, wrong `organization_id`  
   - retain explicit count == 161  
4. Additional isolation: distinct role ids across orgs; orgA expected set rejects orgB-owned rows (`wrongOrgCount == 161`).  
5. Platform exact-set, T13, privileges, FORCE RLS, protected ledgers preserved.

---

## 4. Negative test coverage

Unit suite (`node:test`) covers:

| Case | Result |
| --- | --- |
| Exact set passes Org A & B independently | Covered |
| Missing mapping fails | Covered |
| Extra mapping fails | Covered |
| Duplicate mapping fails | Covered |
| Wrong role code fails | Covered |
| Cross-org association fails | Covered |
| Org A/B independent evaluation | Covered |
| Invalid inventory fails closed | Covered |
| Hash mismatch fails closed | Covered |
| Duplicate inventory entries fail closed | Covered |
| Altered inventory body fails recomputed hash | Covered |
| Platform count expectation preserved | Covered |

---

## 5. Inventory SHA verification

| Check | Result |
| --- | --- |
| Expected SHA | `7153e0296c2ea2264b340e4cadac17fc506db1b981524a1e198daf9a45f92d35` |
| Inventory file | **Not regenerated** |
| Unit test recomputed digest | **Match** |

---

## 6. Test commands and results

| Command | Ran? | Result |
| --- | --- | --- |
| `node --test …/c21b-mapping-exact-set.unit.test.mjs` | **Yes** | **14/14 PASS** |
| `node --check` on exact-set helper, verifier, unit test | **Yes** | **PASS** |
| Live `verify-c21b-mappings.mjs` against PostgreSQL | **No** | Skipped — T13 attempts an INSERT (must fail) which is a write attempt; forbidden under this remediation’s no-write rule |
| Migrations / provisioning | **No** | Forbidden |

---

## 7. Safety confirmations

| Constraint | Status |
| --- | --- |
| Database writes | **None** |
| Migrations / provisioning | **None** |
| AWS/KMS | **None** |
| Git operations | **None** |
| Locked decisions D-C21B-01…17 / B1-A substance | **Unchanged** |
| Inventory / final lock | **Unchanged** |
| C2.2 / C2.3 / Nest RBAC | **Not started** |

---

## 8. L1 wording correction

B1-A detail field previously:

> Implementation authorized: No — D-C21B-IMPL remains PENDING / NOT AUTHORIZED

Replaced with explicit, consistent status:

- B1-A alone does **not** authorize implementation  
- Related **D-C21B-IMPL**: **AUTHORIZED** (isolated `dcmp_c2_rbac`, 2026-11-24)  
- Production provisioning: **NOT AUTHORIZED**  
- C2.2 / C2.3: **NOT AUTHORIZED**

B1-A’s historical “not authorized by B1-A” exclusion list (including that B1-A does not grant IMPL) was **retained** — it correctly describes B1-A’s own grant boundary; IMPL is a separate decision.

No other material PENDING contradictions remained in the register after this fix.

---

## 9. Remaining limitations

| Limitation | Notes |
| --- | --- |
| Live verifier not re-run this remediation | Avoids T13 write attempt; unit tests cover exact-set logic |
| T13 still attempts INSERT when live verifier is used | Pre-existing; fails closed; not executed here |
| I1 from independent audit (live idempotency re-run) | Out of scope for M1/L1 |

---

## 10. Final verdict

**PASS**

M1 and L1 are remediated within the authorized narrow scope, with automated non-destructive proof for exact-set behavior and corrected decision-register status wording.

---

## Stop

Remediation complete. Do not begin C2.2, C2.3, production provisioning, or runtime RBAC implementation.
