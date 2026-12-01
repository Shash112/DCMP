# C1.1 S16 Application and Validation Report

| Field | Value |
| --- | --- |
| Date | 2026-11-23 |
| Target DB | `dcmp_c11_password_recovery` @ `127.0.0.1:55432` (PG 16.10) |
| Migration | `S16_password_recovery_idempotency_grants.sql` (least-privilege column grants) |
| PO authorization | Explicit Stage B finalization prompt — C11 only |
| Recommendation | **PASS — C1.1 COMPLETE** |

---

## 1. Preflight results

| Check | Result |
| --- | --- |
| PostgreSQL version | **16.10** |
| Host/port | `127.0.0.1:55432` |
| C11 exists | **Yes** |
| Ledger before apply | **16** (S00–S15 exactly) |
| S00–S15 file vs ledger checksums | **All match** (0 mismatches) |
| Revised S16 proposal | Column SELECT/UPDATE only; RLS + EXECUTE; no `dcmp_app` grant |
| Proposal not yet in migrations | Confirmed before promotion |
| Protected DBs out of scope | validation 9; b2 63/15; full_schema_validation 64; b5 63/15 |

---

## 2. S16 promotion and application

| Step | Detail |
| --- | --- |
| Promoted to | `infrastructure/database-validation/full-schema/migrations/S16_password_recovery_idempotency_grants.sql` |
| SHA-256 (proposal = migrations copy) | `FE73FAD7C37E8DD01D38138D0B3A3861FC6479E830771546085DDED51A4D84F2` |
| Runner | `EXPECTED_STAGES` extended to S00–**S16**; allowlist already included C11 |
| Apply command | `apply-full-schema-migrations.mjs --database dcmp_c11_password_recovery --confirm-database dcmp_c11_password_recovery` |
| Result | `Pending stages: S16_…` → `Applied S16…` → `SUCCESS: S00–S16` |
| S00–S15 | **Not reapplied**; content unmodified |

---

## 3. Migration ledger and checksum evidence

| Item | Value |
| --- | --- |
| Ledger after apply | **17** |
| Last stage | `S16_password_recovery_idempotency_grants.sql` |
| All 17 file↔ledger checksums | **Match** (verified post-apply) |
| Protected ledgers | Unchanged (b2/b5 still **15**) |

---

## 4. Actual ACL and RLS verification

Catalog probe (`c11-s16-verify-acl.mjs`):

| Check | Result |
| --- | --- |
| `dcmp_sec_definer` SELECT columns | `organization_id`, `session_id`, `invalidated_at` only |
| `dcmp_sec_definer` UPDATE columns | `invalidated_at` only |
| Table-level privileges for definer on `refresh_idempotency_records` | **None** (`table_privileges_for_definer: []`) |
| Policies `sec_definer_refresh_idem_sel` / `_upd` | Present; roles `{dcmp_sec_definer}` |
| `EXECUTE` on `invalidate_refresh_idempotency` for definer | **true** |
| `dcmp_sec_definer` NOLOGIN / NOBYPASSRLS / not superuser | **Confirmed** |
| Runtime roles members of definer | **0** |
| `dcmp_app` still has its existing tenant RLS policies | Confirmed (app_* policies unchanged) |
| No new grants to `dcmp_migrator` in S16 | Confirmed |

---

## 5. Active-session revocation results

Suite: `test:auth:password-recovery:postgres` → **10/10 PASS**

Test **`S16: reset with multiple active sessions revokes them and invalidates idempotency`**:

- Two logins → ≥2 active sessions.
- Deterministic open idempotency row seeded for session 1.
- Forgot + reset succeeded.
- Active sessions for user → **0**.
- Idempotency for that session: open rows **0**; `invalidated_at IS NOT NULL` ≥ **1**.
- Recovery token `consumed_at` set.

---

## 6. Refresh idempotency invalidation results

Confirmed via SQL after reset: seeded row’s `invalidated_at` populated; no remaining non-invalidated rows for that session/org.

---

## 7. Old refresh-token rejection results

`auth.sessionStatus` on both pre-reset refresh tokens → **`active: false`**.

---

## 8. Concurrency and atomicity results

| Scenario | Result |
| --- | --- |
| Concurrent triple reset | Exactly **one** success (existing test) |
| No-session reset | Password updated + token consumed |
| Invalid/expired/consumed/superseded | Rejected |
| Wrong-org forgot | No token issued |
| Policy reject | Token not consumed |
| Prior S16 gap (permission denied with sessions) | **Resolved** — success path replaces documented failure |

Atomic failure-injection beyond the prior permission-denied case was not re-broken intentionally; S16 enables the success path while preserving single-statement DEFINER semantics.

---

## 9. Regression test counts

| Suite | Result |
| --- | --- |
| `test:auth:password-recovery` | **PASS 10/10** |
| `test:auth:password-recovery-security` | **PASS 17/17** |
| `test:auth:password-recovery:postgres` | **PASS 10/10** |
| `test:auth:memory` | **PASS 12/12** |
| `test:auth:kms-unit` | **PASS 21/21** |
| `test:database:unit` | **PASS 18/18** |
| `test:database:integration` | **PASS 5/5** |
| Backend typecheck / build / lint | **PASS** |
| Prisma validate | **PASS** |
| Legacy postgres-auth / `dcmp_validation` | **NOT RUN** (per scope) |

---

## 10. Cleanup evidence

```text
node infrastructure/database-validation/tools/cleanup-c11-fixtures.mjs
→ SUCCESS: C1.1 fixtures deleted; ledger_rows=17 (preserved)
```

Database retained. Protected inventories unchanged after cleanup.

---

## 11. Remaining limitations

1. Production email delivery still noop (by design until a provider is approved).
2. S16 applied only to `dcmp_c11_password_recovery`; other full-schema DBs remain at S14/S15 until separately authorized.
3. Proposal copy remains under `proposals/` as well as `migrations/` (identical content).

None block C1.1 password-recovery closure on the C11 validation database.

---

## 12. Database and Git safety confirmation

| Boundary | Confirmed |
| --- | --- |
| Only `dcmp_c11_password_recovery` modified | Yes |
| No drops / volume deletion | Yes |
| No S00–S15 content changes | Yes |
| No extra grants beyond S16 | Yes |
| No AWS/KMS/SES | Yes |
| No C2+ | Yes |
| No Git stage/commit/push/reset/clean/stash | Yes |
| Dirty/untracked preserved | Yes |

---

## 13. Recommendation

### **PASS — C1.1 COMPLETE**

S16 least-privilege column grants are applied and catalog-verified on C11. Password recovery with multiple active sessions now revokes sessions, invalidates refresh idempotency, consumes the recovery token, and rejects prior refresh tokens. Regressions are green.

**Stop.** Do not begin C2 automatically — await independent product-owner review.
