# C1.1 S16 Security Review — Password Recovery Idempotency Grants

| Field | Value |
| --- | --- |
| Date | 2026-11-23 |
| Subject | `infrastructure/database-validation/full-schema/proposals/S16_password_recovery_idempotency_grants.sql` |
| Related | C1.1 Stage B report; S15 `consume_password_recovery_and_reset` |
| Review type | Security + least-privilege analysis (**no apply, no DB/Git changes**) |
| Recommendation | **REQUIRES REVISION** |

---

## 1. Root cause

### Call chain

1. `dcmp_app` executes `dcmp_security.consume_password_recovery_and_reset(token_hash, new_password_hash)`.
2. That function is `SECURITY DEFINER` **OWNER `dcmp_sec_definer`**, with  
   `SET search_path = pg_catalog, public, pg_temp`.
3. After locking the recovery token and updating password / marking the token consumed, it loops active sessions for `(v_row.organization_id, v_row.user_id)` and calls:

   `PERFORM public.invalidate_refresh_idempotency(v_row.organization_id, v_sid);`

4. `public.invalidate_refresh_idempotency` (S01) is **SECURITY INVOKER**, **OWNER `dcmp_migrator`**. Inside a DEFINER context it therefore runs as **`current_user = dcmp_sec_definer`**.

5. The helper body is:

```sql
UPDATE public.refresh_idempotency_records
   SET invalidated_at = clock_timestamp()
 WHERE organization_id = p_org AND session_id = p_session AND invalidated_at IS NULL;
```

### Exact failing privilege

Stage B error (C1.1 report):

`permission denied for table refresh_idempotency_records`  
at the `UPDATE` inside `invalidate_refresh_idempotency`, invoked from `consume_password_recovery_and_reset`.

S15 granted `dcmp_sec_definer` SELECT/UPDATE on `user_sessions` and `user_session_tokens`, but **not** on `refresh_idempotency_records`. Under **FORCE RLS**, there is also **no** existing permissive policy for `dcmp_sec_definer` on that table (S08 only defines `dcmp_app` policies). Both table privilege and RLS policy are missing; the observed ACL error is the table grant gap (RLS would be next after grants).

`dcmp_sec_definer` is `NOLOGIN`, `NOBYPASSRLS`, and must not be a member of runtime roles (S00 / S10).

---

## 2. Exact proposed SQL privilege changes (as written)

Proposed S16 currently does:

| Change | Object | Effect |
| --- | --- | --- |
| `GRANT SELECT, UPDATE ON public.refresh_idempotency_records TO dcmp_sec_definer` | Table | Full-row SELECT + UPDATE for definer role |
| Permissive RLS `SELECT` / `UPDATE` `USING (true)` / `WITH CHECK (true)` for `dcmp_sec_definer` | RLS | Allows definer to see/update all tenants’ rows at RLS layer |
| `GRANT EXECUTE ON FUNCTION public.invalidate_refresh_idempotency(UUID, UUID) TO dcmp_sec_definer` | Function | Explicit execute for definer |

No changes to `dcmp_app`, `dcmp_migrator`, or S00–S15 file contents.

---

## 3. Security analysis

### 3.1 Is the function change required?

**No.** The DEFINER function already scopes invalidation to sessions belonging to the recovery token’s `organization_id` + `user_id`. The failure is purely missing privileges for the existing `PERFORM invalidate_refresh_idempotency(...)` path. Grants + RLS policies for `dcmp_sec_definer` are the correct fix class; rewriting S15 is unnecessary if privileges are correct.

### 3.2 Minimum privilege for the UPDATE

| Need | Assessment |
| --- | --- |
| UPDATE on `invalidated_at` only | **Sufficient** for the helper’s `SET` list |
| Table-level UPDATE | **Works** but is **broader than necessary** at the ACL layer |
| SELECT | **Required** by PostgreSQL for columns used in `WHERE` (`organization_id`, `session_id`, `invalidated_at`) |
| SELECT on ciphertext / token-hash columns | **Not required** for this helper |

Mitigation already present: `trg_refresh_idempotency_immutable` rejects updates to all columns except `invalidated_at`. Table-level UPDATE therefore cannot rewrite ciphertext via this trigger path, but **column-level `UPDATE (invalidated_at)` is still the least-privilege ACL**.

### 3.3 SECURITY DEFINER boundaries (preserved)

| Control | Status |
| --- | --- |
| Owner `dcmp_sec_definer` | Yes (S15) |
| Fixed `search_path` | Yes |
| `NOLOGIN` / `NOBYPASSRLS` | Yes (S00) |
| Runtime roles not members of definer | Enforced by S10 catalog check |
| `EXECUTE` on consume granted only to `dcmp_app` (not PUBLIC in S15) | Yes |

### 3.4 Ownership validation before idempotency updates

`consume_password_recovery_and_reset`:

1. Locks recovery row by **token hash** (`FOR UPDATE`).
2. Rejects consumed / superseded / expired.
3. Updates `users` only for `(v_row.organization_id, v_row.user_id)`.
4. Selects sessions with the **same** `organization_id` and `user_id`.
5. Calls `invalidate_refresh_idempotency(v_row.organization_id, v_sid)` only for those session IDs.

There is **no** client-supplied organization ID in this path. Cross-tenant invalidation would require forging a recovery token hash that resolves to another tenant’s row (preimage of SHA-256 peppered token) or compromising `dcmp_sec_definer` / DEFINER code.

### 3.5 Impact on other roles

| Role | S16 effect |
| --- | --- |
| `dcmp_app` | **None** — already has table DML + tenant RLS (S09/S08); already `EXECUTE` on invalidate (S09) |
| `dcmp_migrator` | **None** — table owner |
| `dcmp_sec_definer` | Gains SELECT/UPDATE (+ RLS allow) on idempotency table; explicit EXECUTE on invalidate |

S16 does **not** grant new rights to `dcmp_app` that enable bypassing tenant GUC.

### 3.6 RLS and cross-tenant risk for the definer role

Proposed policies use `USING (true)` for `dcmp_sec_definer`, matching the S15 pattern for sessions/tokens. That means **at the table/RLS layer** the definer role could update any org’s idempotency rows **if** it had a login session or another DEFINER entry point that passed arbitrary org/session IDs.

Acceptable only because:

- `dcmp_sec_definer` is **NOLOGIN** and not grantable to app roles (S00/S10).
- The **only** intended caller path here is `consume_password_recovery_and_reset`, which binds org/session from the locked recovery token.
- `invalidate_refresh_idempotency` remains a thin helper; `dcmp_app` already could call it under its **own** tenant GUC (existing design).

**Residual risk (acceptable if documented):** any future SECURITY DEFINER function owned by `dcmp_sec_definer` that calls `invalidate_refresh_idempotency` with attacker-controlled org/session IDs would inherit this privilege. Future DEFINER code must continue to derive tenant scope from trusted server-side state.

### 3.7 Atomicity on failure

Already demonstrated in Stage B: when invalidate fails, the entire `consume_password_recovery_and_reset` statement errors and **does not** leave `consumed_at` set. S16 must preserve that single-statement transactional behavior (no autonomous transactions).

---

## 4. Least-privilege recommendation (required revision)

Replace table-level grants with column-scoped grants aligned to the helper and immutable trigger:

```sql
\set ON_ERROR_STOP on

-- Minimum ACL for invalidate_refresh_idempotency running as dcmp_sec_definer
GRANT SELECT (organization_id, session_id, invalidated_at)
  ON public.refresh_idempotency_records TO dcmp_sec_definer;
GRANT UPDATE (invalidated_at)
  ON public.refresh_idempotency_records TO dcmp_sec_definer;

-- FORCE RLS: allow definer role (NOLOGIN) to pass RLS for these ops
DROP POLICY IF EXISTS sec_definer_refresh_idem_sel ON public.refresh_idempotency_records;
CREATE POLICY sec_definer_refresh_idem_sel ON public.refresh_idempotency_records
  AS PERMISSIVE FOR SELECT TO dcmp_sec_definer
  USING (true);

DROP POLICY IF EXISTS sec_definer_refresh_idem_upd ON public.refresh_idempotency_records;
CREATE POLICY sec_definer_refresh_idem_upd ON public.refresh_idempotency_records
  AS PERMISSIVE FOR UPDATE TO dcmp_sec_definer
  USING (true) WITH CHECK (true);

GRANT EXECUTE ON FUNCTION public.invalidate_refresh_idempotency(UUID, UUID) TO dcmp_sec_definer;
```

**Optional hygiene (non-blocking):** confirm `EXECUTE` on `invalidate_refresh_idempotency` is revoked from `PUBLIC` if still present from S01 defaults; do not grant new rights to `dcmp_app`.

**Do not** change S15 function body for this fix.

---

## 5. Concerns / required changes to proposed S16

| # | Concern | Severity | Action |
| --- | --- | --- | --- |
| 1 | Table-level `SELECT, UPDATE` exceeds minimum needed columns | Medium (least-privilege) | **Revise** to column grants as above |
| 2 | RLS `USING (true)` for definer | Low (mitigated by NOLOGIN + scoped caller) | Accept; document residual future-DEFINER risk |
| 3 | Proposed file lives under `proposals/` | Process | Before apply: move/copy into `migrations/` as `S16_…sql`, add to runner `EXPECTED_STAGES`, allowlist unchanged for C11 |
| 4 | Applying S16 changes ledger from 16 → 17 on C11 only | Process | Do **not** rewrite S00–S15 checksums; additive only |

Proposed S16 as written is **functionally correct** and **does not expand `dcmp_app`**, but it is **not** the minimum privilege set requested by this review.

---

## 6. Post-migration validation plan (after revised S16 is authorized and applied)

Target: **`dcmp_c11_password_recovery` only** as `dcmp_app` for app ops; bootstrap for fixtures.

1. **No active sessions:** forgot → reset → password updated; token consumed.
2. **Multiple active sessions:** login twice (two refresh families) → reset → all sessions `is_active=false`; refresh tokens revoked; idempotency rows `invalidated_at` set for those sessions.
3. **Old refresh reuse:** post-reset refresh / recovery must fail (401 / reuse / revoked).
4. **Wrong org / wrong user:** cannot consume another account’s token; wrong-org forgot still no-ops.
5. **Concurrency:** three parallel resets on one token → exactly one success; single `consumed_at`.
6. **Failure rollback:** inject failure after consume path if feasible; confirm password + token unchanged on error (existing atomicity).
7. **Identity:** `current_user`/`session_user` = `dcmp_app`; `rolbypassrls` false.
8. **Privilege probe:** as `dcmp_app`, confirm still subject to tenant RLS on `refresh_idempotency_records`; as non-definer, cannot become `dcmp_sec_definer`.
9. **Regression:** `test:auth:password-recovery`, `test:auth:password-recovery:postgres` (extend session-revocation test from “expect permission denied” to “expect success + revoked sessions”), security unit suite, typecheck.

---

## 7. Migration compatibility

| Question | Answer |
| --- | --- |
| Additive without changing S00–S15 checksums? | **Yes** — new file only |
| Safe on isolated C11 DB? | **Yes**, after runner expects S16 and file is under `migrations/` |
| Apply to protected DBs? | **No** without separate approval |
| Current proposal path `proposals/` | Won’t be picked up by runner until promoted — correct for review stage |

---

## 8. Is S16 safe to authorize?

- **As currently written:** functionally safe relative to `dcmp_app` and existing DEFINER model, but **not least-privilege**.
- **After column-scoped revision above:** appropriate to authorize for apply on `dcmp_c11_password_recovery` under a dedicated PO prompt.

---

## 9. Explicit non-execution statement

**No database operations were performed.**  
**No grants, RLS, roles, data, or migration runner changes were made.**  
**Proposed S16 SQL file was not modified.**  
**No Git staging, commit, push, reset, clean, or stash.**  
**Existing dirty/untracked work was preserved.**

---

## 10. Recommendation

### **REQUIRES REVISION**

Revise S16 to column-level `SELECT` / `UPDATE (invalidated_at)` (and keep EXECUTE + RLS policies for `dcmp_sec_definer`) before separate product-owner authorization to apply. Do not apply the current table-level grant text as the final least-privilege baseline.

After revision + PO apply authorization, execute the §6 validation plan on `dcmp_c11_password_recovery` only.

**Stop.** Do not apply S16. Do not start C2.
