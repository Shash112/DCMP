# Phase 2.2 Milestone C2.1a — Execution Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Verdict | **PASS** |
| Target | `dcmp_c2_rbac` @ `127.0.0.1:55432` |
| PostgreSQL | **16.10** |
| Migration | S00–S17 (18 stages) |
| Verifier | `verify-c21a-catalogue.mjs` — **55/55 PASS** |

---

## 1. Execution summary and final verdict

C2.1a completed successfully on a newly created isolated database:

- Reviewed S17 SQL promoted byte-identical into `migrations/`.
- Runner patched per reviewed plan (S17 stage + `dcmp_c2_rbac` allowlist + S00–S17 messages).
- Database created (did not previously exist); S00–S17 applied with matching ledger SHA-256 values.
- Hardened verifier passed all catalogue, privilege, RLS, and ledger assertions.

**Final verdict: PASS**

C2.1b was not started. This is not production approval.

---

## 2. Exact files promoted or modified

| Path | Action |
| --- | --- |
| `full-schema/migrations/S17_rbac_catalogue_seed_and_permissions_select_grant.sql` | **Promoted** from proposals (new) |
| `tools/apply-full-schema-migrations.mjs` | Runner patch applied (EXPECTED_STAGES, allowlist, S00–S17 strings) |
| `tools/verify-c21a-catalogue.mjs` | Ledger query column fix: `checksum` → `sha256` (defect discovered at execute; see §13) |
| `doc/PHASE_2_2_MILESTONE_C2_1A_EXECUTION_REPORT.md` | This report |

Unchanged: S00–S16 SQL bodies, Prisma, Nest, AuthService, proposals content (source of promote), protected DBs.

---

## 3. Promoted S17 matches reviewed proposal

| Item | Value |
| --- | --- |
| Proposal SHA-256 | `A460616E168F411EF4C17E4E622418435DBCB1051A7782E73F724A8DF994D982` |
| Migrations copy SHA-256 | `A460616E168F411EF4C17E4E622418435DBCB1051A7782E73F724A8DF994D982` |
| Identical | **Yes** |

---

## 4. Runner patch summary

Applied exactly the reviewed changes from `S17_C21A_RUNNER_PATCH.md`:

1. Header/ledger comments → S00–S17  
2. Append `S17_rbac_catalogue_seed_and_permissions_select_grant.sql` after S16  
3. Allowlist `dcmp_c2_rbac` only as new entry  
4. Unknown-ledger / current / SUCCESS messages → S00–S17  
5. Dual `--confirm-database`, forbidden DBs, and other safety gates preserved  

---

## 5. Database target and PostgreSQL version

| Item | Value |
| --- | --- |
| Database | `dcmp_c2_rbac` |
| Host/port | `127.0.0.1:55432` |
| Version | PostgreSQL 16.10 (Visual C++ build 1944, 64-bit) |
| Pre-existence check | **Absent** before create (proceeded) |

---

## 6. Database creation confirmation

Runner log: `Creating database dcmp_c2_rbac (no drop)` then bootstrap ledger. No drop/recreate of any existing database.

---

## 7. S00–S17 migration ledger and checksum results

Apply command:

```text
node apply-full-schema-migrations.mjs --database dcmp_c2_rbac --confirm-database dcmp_c2_rbac --create-database --host 127.0.0.1 --port 55432
```

Result: `SUCCESS: S00–S17 applied/verified with matching checksums.`

| Check | Result |
| --- | --- |
| Ledger row count | **18** |
| All stage SHA-256 vs files | **Match** (verifier) |
| S00–S16 file contents | Unmodified |
| Applied only to `dcmp_c2_rbac` | **Yes** |

---

## 8. Exact catalogue counts and validation results

| Catalogue | Count | Result |
| --- | --- | --- |
| `public.permissions` (customer.*) | **41** | Exact key set PASS |
| `public.platform_permissions` (platform.*) | **24** | Exact key set PASS |
| `public.platform_roles` | **4** | `PLATFORM_SUPER_ADMIN`, `PLATFORM_OPS_ADMIN`, `PLATFORM_SUPPORT`, `PLATFORM_AUDITOR` |
| `platform_role_permissions` | **0** | PASS (C2.1a) |
| Customer role seeds | **None** | PASS |
| Duplicates / cross-namespace | **0** | PASS |

---

## 9. Live permission-denial probe results

| Probe | Result |
| --- | --- |
| `dcmp_app` SELECT `permissions` | PASS (41 rows) |
| Live UPDATE deny | PASS — `permission denied for table permissions` |
| Live DELETE deny | PASS — `permission denied for table permissions` |
| Live INSERT deny | PASS — `permission denied for table permissions` |
| Live platform_permissions SELECT deny | PASS |
| Live platform_roles SELECT deny | PASS |
| ACL metadata INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER | all false — PASS |
| Probe cleanup; count back to 41; no leftover probe keys | PASS |

---

## 10. RLS and database-role security results

| Check | Result |
| --- | --- |
| `dcmp_app` NOSUPERUSER / NOBYPASSRLS | `false,false` PASS |
| `dcmp_app` owns zero public relations | PASS |
| FORCE RLS on `roles` | PASS |
| FORCE RLS on `role_permissions` | PASS |
| FORCE RLS on `user_roles` | PASS |

---

## 11. TRUNCATE limitation

Live TRUNCATE was **not** attempted (unsafe if grant wrong). Denial remains covered by `has_table_privilege(..., 'TRUNCATE') = false`. Documented in verifier and hardening report.

---

## 12. Test and verifier output summaries

| Run | Outcome |
| --- | --- |
| Migration apply | SUCCESS S00–S17 |
| Verifier first run | 35/36 — ledger query used wrong column name `checksum` |
| Verifier after column fix `sha256` | **55/55 PASS** |

---

## 13. Failures or limitations

1. **Verifier defect (fixed during execute):** ledger column is `sha256` (bootstrap + runner), not `checksum`. First verify failed on ledger readability only; all catalogue/privilege checks had already passed. Fixed to query `sha256` without weakening assertions; re-ran to **55/55**.
2. **TRUNCATE** live probe intentionally skipped (safety).
3. **C2.1b** role↔permission mappings not performed (out of scope).
4. Success is **not** production approval.

---

## 14. Protected databases not modified

Read-only ledger inventory after apply:

| Database | Ledger count |
| --- | --- |
| `dcmp_validation` | no full-schema ledger / unchanged posture |
| `dcmp_full_schema_b2` | **15** (unchanged) |
| `dcmp_full_schema_validation` | no ledger count / unchanged posture |
| `dcmp_b5_tenant_isolation` | **15** (unchanged) |
| `dcmp_c11_password_recovery` | **17** (unchanged) |
| `dcmp_c2_rbac` | **18** (new) |

---

## 15. No AWS operations

Confirmed: no AWS/KMS/SES calls.

---

## 16. No Git stage/commit/push/reset/clean/stash

Confirmed. Working tree dirty/untracked files preserved (including `packages/database/`).

---

## 17. No C2.1b work

Confirmed: no role-permission mappings, no org bootstrap helper, no Nest RBAC, no PermissionsGuard, no `/auth/me` permission wiring.

---

## Stop

C2.1a execution complete. **Do not begin C2.1b** without separate product-owner authorization.
