# Phase 2.2 Milestone C1.1 — PostgreSQL Password Recovery Validation

| Field | Value |
| --- | --- |
| Date | 2026-11-23 |
| Stage A | Complete (security hardening) — accepted |
| Stage B | Executed under PO Stage B authorization prompt |
| Target DB | `dcmp_c11_password_recovery` @ `127.0.0.1:55432` (PG 16.10) |
| Recommendation | **PASS WITH LIMITATIONS** |

---

## 1. Executive summary

Stage B created isolated DB `dcmp_c11_password_recovery`, applied **S00–S15** (ledger **16/16**), and validated PostgreSQL AuthStore password recovery as **`dcmp_app`**.

**Proven on PostgreSQL:** hashed token persistence, org/user ownership, expiry, supersede, consume, concurrent single-winner reset, RLS fail-closed without GUC, atomic rollback when DEFINER errors, wrong-org non-issuance, password policy non-consume.

**Limitation:** `dcmp_security.consume_password_recovery_and_reset` fails with `permission denied for table refresh_idempotency_records` when active sessions exist, because `dcmp_sec_definer` lacks UPDATE on that table. Password update + token consume roll back atomically (safe). Full in-DEFINER session/idempotency revocation requires additive **S16** (proposed, **not applied**). Documented negative test confirms the gap.

Protected databases unchanged. Fixtures cleaned; DB + ledger retained.

---

## 2. Security hardening findings and fixes

(Stage A — unchanged)

- Test capture only when `NODE_ENV === 'test'`; `test_capture` override rejected elsewhere.
- Recovery pepper fail-closed outside test/development; no JWT/`dev` fallback in production-like envs.

---

## 3. Notification adapter environment restrictions

See Stage A. Re-validated via `test:auth:password-recovery-security` **17/17 PASS**.

---

## 4. Recovery pepper configuration behavior

See Stage A. Re-validated in security unit suite.

---

## 5. Database preflight findings

| Check | Result |
| --- | --- |
| PostgreSQL | **16.10** |
| Host/port | `127.0.0.1:55432` |
| C11 existed before Stage B | **No** |
| Roles | `dcmp_app`, `dcmp_migrator`, `dcmp_sec_definer`, `dcmp_val_super`, … present |
| Protected inventory (pre) | validation 9; b2 63/ledger 15; full_schema_validation 64; b5 63/ledger 15 |

---

## 6. Proposed disposable database procedure

Executed as approved (§ Stage B prompt). Allowlist addition: `dcmp_c11_password_recovery` only.

---

## 7. Product-owner approval status

| Item | Status |
| --- | --- |
| Stage B execution prompt (C1.1 Stage B) | **Treated as explicit PO authorization** for `dcmp_c11_password_recovery` |
| S16 idempotency grants | **Not approved / not applied** — proposed under `full-schema/proposals/` |

---

## 8. S15 application status

| Item | Evidence |
| --- | --- |
| DB created | `Creating database dcmp_c11_password_recovery (no drop)` |
| Ledger | **16** rows, S00…S15 inclusive |
| `password_recovery_tokens` | Exists; RLS ENABLE + FORCE |
| DEFINER functions | `create_password_recovery_token`, `consume_password_recovery_and_reset` |
| App identity | `current_user=session_user=dcmp_app`, `no_bypass=true` |

Protected post-Stage B (unchanged):

| Database | public tables | ledger |
| --- | --- | --- |
| `dcmp_validation` | 9 | n/a |
| `dcmp_full_schema_b2` | 63 | 15 |
| `dcmp_full_schema_validation` | 64 | n/a |
| `dcmp_b5_tenant_isolation` | 63 | 15 |

---

## 9. PostgreSQL integration test results

Command: `pnpm --filter @dcmp/backend test:auth:password-recovery:postgres`  
Env: `set-c11-postgres-env.ts` → **only** `dcmp_c11_password_recovery`

| # | Test | Result |
| --- | --- | --- |
| 1 | `dcmp_app` identity / no BYPASSRLS | **PASS** |
| 2 | Forgot → hashed token, org/user, expiry | **PASS** |
| 3 | Reissue supersedes prior | **PASS** |
| 4 | Valid reset (no active sessions) updates password + consumes | **PASS** |
| 5 | Active sessions → DEFINER permission denied; token **not** consumed (atomic) | **PASS** (documents S16 gap) |
| 6 | Invalid / expired / consumed / superseded rejected | **PASS** |
| 7 | Invalid password policy does not consume | **PASS** |
| 8 | Wrong org hint issues nothing | **PASS** |
| 9 | Concurrent reset → exactly one success | **PASS** |
| 10 | RLS: `dcmp_app` cannot SELECT token by hash without GUC | **PASS** |

**Suite: 10/10 PASS**

---

## 10. Concurrency and atomicity evidence

- Concurrent triple reset on one token: **1 fulfilled / 2 rejected**; row `consumed_at` set once.
- When DEFINER hits idempotency grant error with live sessions: exception; `consumed_at` remains null; password unchanged (statement rollback).

---

## 11. Session and refresh-token revocation evidence

| Path | Result |
| --- | --- |
| DEFINER path with active sessions | **Blocked** by missing `dcmp_sec_definer` UPDATE on `refresh_idempotency_records` |
| Atomic safety | Confirmed — no partial consume on that failure |
| Proposed fix | `infrastructure/database-validation/full-schema/proposals/S16_password_recovery_idempotency_grants.sql` (**not applied**; not in runner EXPECTED_STAGES) |

---

## 12. Regression results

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
| Legacy `postgres-auth.integration.spec.ts` on C11 | **FAIL / incompatible** (suite expects validation-track fixtures/behavior; **0** useful passes — not used as C1.1 gate) |
| `test:auth:postgres` vs `dcmp_validation` | **NOT RUN** (protected DB) |
| Live KMS / SES | **NOT RUN** |

---

## 13. Remaining limitations

1. **S16 required** for DEFINER-side refresh-idempotency invalidation during password reset when sessions exist.
2. Until S16: application should avoid relying on DEFINER session teardown alone, or clear/revoke sessions via existing `AuthStore.revokeSession` after a successful consume once a peek API exists — **not implemented in C1.1** (scope stop).
3. Legacy Phase 2.1.16 postgres suite is not a C1.1 acceptance gate on the full-schema C11 DB.
4. No production email provider (noop remains).

---

## 14. Confirmation of database and Git safety boundaries

| Boundary | Confirmed |
| --- | --- |
| Only `dcmp_c11_password_recovery` created/applied | Yes |
| No drop/recreate | Yes |
| Protected DBs unmodified | Yes |
| S00–S15 content unmodified | Yes |
| S16 not applied; kept under `proposals/` | Yes |
| Fixture cleanup only (ledger preserved = 16) | Yes |
| No AWS/KMS/SES | Yes |
| No C2/C3/D/Phase 3 | Yes |
| No git commit/push/reset/clean/stash | Yes |

---

## 15. Recommendation

### **PASS WITH LIMITATIONS**

Stage B delivered an isolated S15 database and demonstrated PostgreSQL recovery token lifecycle, hashing, supersede, concurrency, RLS, and atomic failure behavior as `dcmp_app`.

**Limitation blocking “complete” DEFINER session revocation:** missing grants for `dcmp_sec_definer` on `refresh_idempotency_records` (proposed S16).

**Recommended next (separate approval):** apply S16 on `dcmp_c11_password_recovery` only, re-run session-revocation + concurrent tests with live sessions, then accept C1.1 fully.

**Do not begin C2** until this report is independently reviewed.

---

## Appendix — Stage B commands executed

```text
# Allowlist: added dcmp_c11_password_recovery
node infrastructure/database-validation/tools/apply-full-schema-migrations.mjs \
  --database dcmp_c11_password_recovery \
  --confirm-database dcmp_c11_password_recovery \
  --create-database
# → SUCCESS: S00–S15 applied/verified with matching checksums.

node infrastructure/database-validation/tools/provision-c11-fixtures.mjs
pnpm --filter @dcmp/backend test:auth:password-recovery:postgres
node infrastructure/database-validation/tools/cleanup-c11-fixtures.mjs
# → SUCCESS: fixtures deleted; ledger_rows=16 (preserved)
```
