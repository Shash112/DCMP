# P3-M1 — S19 D1 Unit Test Fix Report

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Mode | Source-only correction (PO-authorized) |
| Defect | D1 from `doc/PHASE_3_M1_S19_FINAL_SOURCE_REVIEW.md` |
| Database / migrations / grants / fixtures | **Untouched** |

---

## 1. File changed

**Only file modified:**

`infrastructure/database-validation/tools/__tests__/provision-c22-s1-user-fixtures.unit.test.mjs`

Test name unchanged: `baselines and permission matrix helpers enforce expectations`.

| Fixture | Before | After |
| --- | --- | --- |
| Happy-path `assertBaselines({ ledgerCount })` | `19` | **`20`** |
| Negative / deliberate mismatch `assertBaselines({ ledgerCount })` | `18` | **`19`** (one entry short of expected 20) |

Assertion strength preserved: happy path still `assert.doesNotThrow`; negative path still `assert.throws` with `err.code === 'LEDGER'`. Permission-matrix assertions unchanged.

`EXPECTED_LEDGER_COUNT` and all production sources were **not** modified.

---

## 2. Validation commands and results

### Command

```text
node --test "infrastructure/database-validation/tools/__tests__/provision-c22-s1-user-fixtures.unit.test.mjs"
```

### Result

| Metric | Value |
| --- | --- |
| Tests | 17 |
| Pass | **17** |
| Fail | **0** |
| Skipped | 0 |
| Exit | **0** |

Including: `✔ baselines and permission matrix helpers enforce expectations`.

This file is the dedicated provisioning unit-test suite for `provision-c22-s1-user-fixtures.mjs`; no broader suite was required.

---

## 3. Confirmation of corrected values

| Check | Confirmed |
| --- | --- |
| Happy path uses `ledgerCount: 20` | **Yes** |
| Negative case uses `ledgerCount: 19` | **Yes** |

---

## 4. Prohibited operations

| Restriction | Honored? |
| --- | --- |
| Only target unit-test file modified | **Yes** |
| No production source / `EXPECTED_LEDGER_COUNT` edits | **Yes** |
| No migrations / SQL / ledger / fixture changes | **Yes** |
| No PostgreSQL connections | **Yes** |
| No S19 apply / GRANT/REVOKE | **Yes** |
| No live postgres suite | **Yes** |
| No service start/stop | **Yes** |
| No `.env` / AWS / KMS | **Yes** |
| No Git mutations | **Yes** |
| Dirty/untracked preserved | **Yes** |
| No P3-M2 | **Yes** |

---

## 5. Stop

D1 source fix complete. Awaiting Product Owner review. No database operations performed or proposed under this authorization.
