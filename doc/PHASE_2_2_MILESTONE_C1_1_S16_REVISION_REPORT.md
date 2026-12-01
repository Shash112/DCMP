# C1.1 S16 Revision Report — Least-Privilege Column Grants

| Field | Value |
| --- | --- |
| Date | 2026-11-23 |
| Authority | `doc/PHASE_2_2_MILESTONE_C1_1_S16_SECURITY_REVIEW.md` |
| Revised file | `infrastructure/database-validation/full-schema/proposals/S16_password_recovery_idempotency_grants.sql` |
| Applied to PostgreSQL | **No** |
| Recommendation | **READY FOR SEPARATE PO APPLY AUTHORIZATION** |

---

## 1. Original versus revised privilege model

| Aspect | Original proposal | Revised proposal |
| --- | --- | --- |
| SELECT | Table-level `GRANT SELECT, UPDATE ON … TO dcmp_sec_definer` | Column-level `GRANT SELECT (organization_id, session_id, invalidated_at)` |
| UPDATE | Table-level (same GRANT) | Column-level `GRANT UPDATE (invalidated_at)` |
| RLS SELECT policy | Permissive `USING (true)` for `dcmp_sec_definer` | **Preserved** |
| RLS UPDATE policy | Permissive `USING (true) WITH CHECK (true)` for `dcmp_sec_definer` | **Preserved** |
| EXECUTE on `invalidate_refresh_idempotency` | Explicit to `dcmp_sec_definer` | **Preserved** |
| `dcmp_app` / `dcmp_migrator` | Unchanged | **Unchanged** |
| S15 function body | Untouched | **Untouched** |

---

## 2. Exact revised SQL

```sql
\set ON_ERROR_STOP on

GRANT SELECT (organization_id, session_id, invalidated_at)
  ON public.refresh_idempotency_records TO dcmp_sec_definer;
GRANT UPDATE (invalidated_at)
  ON public.refresh_idempotency_records TO dcmp_sec_definer;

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

(File also retains header comments documenting authority and non-goals.)

---

## 3. Column-level privilege verification

| Check | Result |
| --- | --- |
| No table-level `GRANT SELECT` / `GRANT UPDATE` on `refresh_idempotency_records` for `dcmp_sec_definer` | **Confirmed** — only column grants remain |
| SELECT columns exactly `organization_id`, `session_id`, `invalidated_at` | **Confirmed** |
| UPDATE limited to `invalidated_at` | **Confirmed** |
| No SELECT/UPDATE on ciphertext, token hashes, or other columns | **Confirmed** |

Matches the minimum ACL required by `invalidate_refresh_idempotency` (`SET invalidated_at … WHERE organization_id … AND session_id … AND invalidated_at IS NULL`).

---

## 4. RLS and EXECUTE grant verification

| Check | Result |
| --- | --- |
| Policy `sec_definer_refresh_idem_sel` — SELECT, `TO dcmp_sec_definer`, `USING (true)` | **Present** |
| Policy `sec_definer_refresh_idem_upd` — UPDATE, `TO dcmp_sec_definer`, `USING (true) WITH CHECK (true)` | **Present** |
| Policies target only `dcmp_sec_definer` (not `dcmp_app`) | **Confirmed** |
| `GRANT EXECUTE ON FUNCTION public.invalidate_refresh_idempotency(UUID, UUID) TO dcmp_sec_definer` | **Present** |

---

## 5. Application-role privileges

| Role | Change in revised S16 |
| --- | --- |
| `dcmp_app` | **None** — no new GRANT |
| `dcmp_migrator` | **None** — no new GRANT |
| `dcmp_sec_definer` | Column SELECT/UPDATE + RLS policies + EXECUTE (intended) |

---

## 6. Static validation results and limitations

### Performed

- Static comparison of revised proposal against security-review §4 recommended SQL.
- Grep/read confirmation: no table-level SELECT/UPDATE grant; S15 consume function unchanged; proposal remains under `proposals/` (not `migrations/`).
- Confirmed additive shape suitable for a future S16 stage (does not rewrite S00–S15).

### Not performed (by design)

- No PostgreSQL apply.
- No live `\dp` / catalog privilege probe.
- No migration-runner `EXPECTED_STAGES` update.
- No move into `migrations/`.

### Limitations

Live privilege verification and the Stage B session-revocation test plan remain deferred until separate PO apply authorization on `dcmp_c11_password_recovery` (or another approved disposable DB).

---

## 7. Safety / non-execution confirmation

| Boundary | Confirmed |
| --- | --- |
| S16 not applied | Yes |
| No DB/role/grant/RLS/data changes executed | Yes |
| Proposal not moved into `migrations/` | Yes |
| Migration runner / EXPECTED_STAGES untouched | Yes |
| S00–S15 untouched | Yes |
| No AWS/KMS/SES | Yes |
| No C2+ work | Yes |
| No Git stage/commit/push/reset/clean/stash | Yes |
| Dirty/untracked work preserved | Yes |

---

## 8. Recommendation

### **READY FOR SEPARATE PO APPLY AUTHORIZATION**

The revised proposal matches the security review’s least-privilege specification. Authorize a dedicated apply prompt before promoting the file into `migrations/`, updating the runner expect-list, and executing S16 on `dcmp_c11_password_recovery` only.

**Stop. Do not apply S16.**
