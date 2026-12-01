# Phase 2.2 Milestone C2.1a — Validation Script Hardening Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Upstream | `doc/PHASE_2_2_MILESTONE_C2_1A_FINAL_SECURITY_REVIEW.md` (PASS WITH LIMITATIONS; L1/L2) |
| Scope | Harden `verify-c21a-catalogue.mjs` only |
| Script executed | **No** |
| Database accessed | **No** |
| Recommendation for execute readiness | L1/L2 addressed in script text; still awaits PO execute authorization |

---

## 1. Exact files changed

| Path | Change |
| --- | --- |
| `infrastructure/database-validation/tools/verify-c21a-catalogue.mjs` | Header accuracy; live UPDATE/DELETE probes; safe INSERT cleanup; TRUNCATE skip + ACL retain; permission-denied recognition |
| `doc/PHASE_2_2_MILESTONE_C2_1A_VALIDATION_HARDENING_REPORT.md` | This report |

**Unchanged:** S17 proposal SQL, runner patch, live runner, Prisma, Nest, grants, all databases, Git history.

---

## 2. Probe behavior and cleanup strategy

### Constants (unique; outside Matrix §7 keys)

- `PROBE_DML_KEY` = `customer.__c21a_verify_dml_probe__`
- `PROBE_INSERT_KEY` = `customer.__c21a_verify_insert_probe__`

### Sequence (when the script is later run under execute auth)

1. Retain `has_table_privilege` assertions for INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER = false.
2. Live `dcmp_app` SELECT count = 41 (unchanged).
3. Inspector: `DELETE … WHERE key IN (exact probe keys)` (idempotent leftover cleanup).
4. Inspector: `INSERT` disposable `PROBE_DML_KEY` row.
5. Live `dcmp_app` `UPDATE … WHERE key = PROBE_DML_KEY` — must be permission-denied.
6. Live `dcmp_app` `DELETE … WHERE key = PROBE_DML_KEY` — must be permission-denied.
7. Live TRUNCATE **not** attempted (see §5).
8. Live `dcmp_app` `INSERT` of `PROBE_INSERT_KEY` — must be permission-denied.
9. If INSERT unexpectedly succeeds: inspector `DELETE … WHERE key = PROBE_INSERT_KEY` only; assertion still **FAIL**.
10. Inspector: remove `PROBE_DML_KEY` exact key.
11. Assert `permissions` count is again **41** and neither probe key remains.
12. Live platform SELECT denials unchanged (now also require 42501 / permission denied text).

Cleanup always uses equality on the exact probe key string — never `LIKE`, never unqualified `DELETE FROM permissions`.

---

## 3. How permission-denied errors are recognized

Helper `isPermissionDenied(result)`:

- Process exit status must be non-zero.
- Combined stderr/stdout must match `/42501/` **or** `/permission denied/i`.

Unexpected success (`status === 0`) records failure with an explicit “UNEXPECTED SUCCESS” detail.

Platform SELECT denials use the same helper (stricter than “any non-zero exit”).

---

## 4. Unexpected successful writes

| Probe | If unexpectedly allowed |
| --- | --- |
| INSERT (`PROBE_INSERT_KEY`) | Exact-key DELETE via inspector; check recorded as **FAIL** even if cleanup succeeds |
| UPDATE | Check **FAIL**; probe row still present for subsequent DELETE probe / cleanup |
| DELETE | Check **FAIL** (row may already be gone); cleanup is idempotent |
| TRUNCATE | Not attempted live |

Post-probe assertions require count = 41 and zero leftover probe keys.

---

## 5. TRUNCATE safety decision

**Live TRUNCATE probe is not performed.**

If `dcmp_app` were wrongly granted TRUNCATE, a live probe would wipe all catalogue rows on `dcmp_c2_rbac`. That risk outweighs the incremental value of a session probe when ACL metadata already asserts `has_table_privilege(..., 'TRUNCATE') = false`.

The script records an explicit informational PASS noting the skip and that ACL metadata covers TRUNCATE.

---

## 6. Static checks performed (no DB)

- Confirmed only authorized files edited.
- Confirmed probe keys cannot collide with Matrix §7 keys (`__c21a_verify_*__` marker).
- Confirmed DELETE cleanup SQL uses exact `key = …` literals via `sqlLiteral`.
- Confirmed existing catalogue set/count/namespace, role, RLS, ledger, and `dcmp_c2_rbac`-only target assertions remain present.
- Confirmed no references to protected database names as targets.
- Confirmed S17 / runner / proposals SQL files not modified in this task.
- Script was **not** executed.

---

## 7. Confirmations

| Item | Status |
| --- | --- |
| No database connection | **Confirmed** |
| No database create/modify/grant/seed | **Confirmed** |
| No S17 promote / runner edit | **Confirmed** |
| No AWS/KMS/SES | **Confirmed** |
| No Git stage/commit/push/reset/clean/stash | **Confirmed** |
| Dirty/untracked files preserved | **Confirmed** |

---

## 8. Remaining limitations

1. **TRUNCATE** denial remains ACL-metadata-only by deliberate safety choice (documented in-script).
2. Script still **mutates** when executed (inspector probe insert/delete) — header now states this accurately; execute only against disposable `dcmp_c2_rbac` after PO authorization.
3. S17 apply / runner patch / DB create remain **unauthorized** until a separate PO execute prompt.
4. C2.1b role↔permission mappings remain out of scope.

---

## 9. Stop

L1 and L2 are addressed in the validation script. **Do not proceed to C2.1a execution** without separate product-owner authorization.
