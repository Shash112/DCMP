# P3-M1 — S19 Final Source Review (Read-Only)

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Mode | **READ-ONLY** implementation review |
| Reviewed against | `doc/PHASE_3_M1_S19_SOURCE_REMEDIATION_REPORT.md` + on-disk sources |
| Database / SQL / services / Git mutations | **None** |
| Conclusion | **SOURCE REVIEW BLOCKED** |

---

## 1. Files reviewed and actual changes

### 1.1 `S19_organizations_logo_url_update_grant.sql` (created)

| Item | Finding |
| --- | --- |
| Executable SQL | Sole statement: `GRANT UPDATE (logo_url) ON public.organizations TO dcmp_app;` |
| Table-level UPDATE / INSERT / DELETE / SELECT / REVOKE / RLS | **Absent** |
| Conventions | `\set ON_ERROR_STOP on`, ADR-029 / Correction C comments, `\echo NOTICE` |
| Reported SHA-256 | Matches remediation report claim (`f4a4d5b9…e6b826`) — accepted as offline inventory evidence from prior source task |

### 1.2 `apply-full-schema-migrations.mjs` (modified)

| Item | Finding |
| --- | --- |
| `EXPECTED_STAGES` | Ends with `S18_…` then `S19_organizations_logo_url_update_grant.sql` (**20** stages) |
| Messages | Header / unknown-ledger / current / SUCCESS strings updated to **S00–S19** |
| SHA-256 reconcile | Intact (`reconcilePreexisting` compares ledger vs file hash; mismatch fails) |
| Append-only ledger | Intact (per-stage `BEGIN` … SQL … `INSERT INTO schema_migrations` … `COMMIT`; no UPDATE/DELETE of prior rows) |
| Ordering gaps | Intact (later stage with missing earlier → fail) |
| Unknown stage rejection | Intact (ledger filename ∉ `EXPECTED_STAGES` → fail; unexpected on-disk `S*.sql` → fail at discover) |

### 1.3 `verify-c21a-catalogue.mjs` (modified)

| Item | Finding |
| --- | --- |
| `EXPECTED_STAGES` | Now includes **S18** and **S19** (S18 was previously missing vs on-disk migrations) |
| Ledger count | Expects `EXPECTED_STAGES.length` (**20**); labels say S00–S19 |
| Unexpected files | Still rejects on-disk `S*.sql` not in `EXPECTED_STAGES` |

### 1.4 `provision-c22-s1-user-fixtures.mjs` (modified)

| Item | Finding |
| --- | --- |
| `EXPECTED_LEDGER_COUNT` | **20** |
| Error text | References S00–S19 |

### 1.5 `verify-c21b-mappings.mjs` (modified)

| Item | Finding |
| --- | --- |
| Primary ledger check | `ledger === '20'` |
| Protected-DB checks | Still expect historical counts (`dcmp_full_schema_b2`/`dcmp_b5_tenant_isolation` → 15; `dcmp_c11_password_recovery` → 17) — **intentionally not** 20; scoped to those DBs, not `dcmp_c2_rbac` |

### 1.6 `verify-dcmp-app-runtime-role.mjs` (modified)

| Item | Finding |
| --- | --- |
| Ledger row count | Expectation updated **15 → 20** (S00–S19) |

### 1.7 `organizations.controller.postgres.integration.spec.ts` (modified)

| Item | Finding |
| --- | --- |
| Snapshots | Org A profile + settings in `before`; Org B logo + settings before case-6 seed |
| Restore | Independent `runCleanup` steps: `orgA.profile`, `orgA.logo_url`, `orgA.settings`, `orgA.ownerRole`, `orgB.logo_url`, `orgB.settings` |
| Settings | Upsert prior JSON if existed; `deleteMany` only if snapshot `existed: false` |
| ORG_OWNER | Deleted only when `ownerRoleAssigned` |
| Errors | No silent swallow; cleanup failures thrown after shutdown |
| Cases 1–10 | Still present with prior assertion strength; no `skip` / `todo` / weakened expects observed |

### 1.8 `S09_grants_and_auth_helpers.sql`

| Check | Result |
| --- | --- |
| `git diff` vs HEAD | **Empty** |
| Working-tree status | **Not modified** |
| Live GRANT line | Still `GRANT UPDATE (display_name, timezone, locale, updated_at)` — no `logo_url` |

**S09 is byte-for-byte unchanged relative to HEAD.**

---

## 2. Verification checklist

| # | Requirement | Result | Notes |
| --- | --- | --- | --- |
| 1 | S19 only intended column-level GRANT | **PASS** | Single `GRANT UPDATE (logo_url) … TO dcmp_app` |
| 2 | S09 byte-for-byte unchanged | **PASS** | No diff vs HEAD |
| 3 | SHA-256 / append-only ledger / ordering / unknown-stage intact | **PASS** | Runner logic preserved; only inventory/messages extended |
| 4 | Stage inventories & ledger counts consistent; no missed hard-coded S00–S18 expectations | **FAIL** | See defect D1 |
| 5 | Cleanup snapshots actual pre-test state and restores it | **PASS** | Org A in `before`; Org B before seed; restore to snapshots |
| 6 | Org A / Org B restoration steps independent | **PASS** | Separate `runCleanup` transactions/labels |
| 7 | ORG_OWNER removed only when suite-created | **PASS** | Gated on `ownerRoleAssigned` |
| 8 | Cleanup errors surfaced without hiding original test failure | **PASS WITH NOTE** | Cleanup throws after cases finish; node:test retains prior case failures. Residual: hook failure is an additional failure signal, not a replacement — acceptable |
| 9 | No assertions weakened/skipped/removed | **PASS** | Ten cases and core expects retained |
| 10 | No unrelated source/migration/fixture/config changes | **PASS WITH NOTE** | Scoped to authorized set + docs; see residual risks for out-of-list companions |

---

## 3. Defects and residual risks

### D1 — BLOCKING: companion unit test still expects ledger count 19

**File:** `infrastructure/database-validation/tools/__tests__/provision-c22-s1-user-fixtures.unit.test.mjs`

Happy-path call still uses:

```js
assertBaselines({ ledgerCount: 19, … })
```

`assertBaselines` compares against `EXPECTED_LEDGER_COUNT` (**now 20**). Therefore `doesNotThrow` for `ledgerCount: 19` will **fail**, and the negative case (`ledgerCount: 18`) remains a throw for the wrong reason (still ≠ 20) rather than testing “one below current.”

This is a hard-coded post-S18 ledger expectation that was **not** updated when `provision-c22-s1-user-fixtures.mjs` moved to 20. It violates the inventory-consistency verification item.

**Required before SOURCE REVIEW PASS:** update that unit test to use **20** (and adjust the deliberate-failure fixture accordingly), under a narrow follow-up authorization if needed.

### R1 — Residual: `test-b2-migration-ledger.mjs` still asserts 15 ledger rows

Historical B2 harness expects 15 stages. Current runner inventory is 20. Pre-existing drift (already stale before S19); S19 increases the gap. Not part of the seven primary remediation files; does **not** alone block S19 content correctness, but any future B2 ledger re-run needs separate alignment.

### R2 — Residual: case 6 in-test Org B restore still one transaction

In-case restore updates `logo_url` then settings in one `tenants.run`. If `logo_url` fails there, settings restore in that call aborts; **`after()` still restores them independently**. Acceptable given after-hook design.

### R3 — Residual: pre-existing dirty `ORG_OWNER` not removed

If Admin A already had `ORG_OWNER` before `before` (e.g. prior failed suite), `ownerRoleAssigned` stays false and cleanup will not remove it. Correct per “only suite-created,” but live fixture repair remains a **separate** authorized DB step.

### R4 — Residual: verifiers assume S19 already applied

After source merge, live tools expecting ledger **20** will fail against `dcmp_c2_rbac` until S19 is applied. Expected; apply remains separately authorized.

---

## 4. Prohibited operations confirmation

| Restriction | Honored? |
| --- | --- |
| Read-only review only | **Yes** |
| No PostgreSQL / SQL execution | **Yes** |
| No S19 apply / ledger mutation | **Yes** |
| No fixture restore/mutation | **Yes** |
| No live postgres suite | **Yes** |
| No service start/stop/reconfigure | **Yes** |
| No `.env` / AWS / KMS | **Yes** |
| No Git add/commit/push/reset/clean/stash | **Yes** (read-only `git diff` / `status` / `hash-object` only) |
| Dirty/untracked preserved | **Yes** |
| No P3-M2 | **Yes** |

---

## 5. Conclusion

### SOURCE REVIEW BLOCKED

Core S19 SQL, S09 immutability, runner safety invariants, and postgres suite cleanup hardening **meet** their intent.

Review is **blocked** solely by **D1**: `provision-c22-s1-user-fixtures.unit.test.mjs` still hard-codes ledger count **19**, inconsistent with `EXPECTED_LEDGER_COUNT = 20`.

**Do not authorize S19 apply / fixture restore / live suite** until D1 is corrected (or explicitly waived by the Product Owner with rationale).

After D1 fix, re-run this source review (or a delta review of the unit test only) before database authorization.

---

## 6. Stop

Final source review complete. Awaiting Product Owner authorization for any follow-up source fix or database steps.
