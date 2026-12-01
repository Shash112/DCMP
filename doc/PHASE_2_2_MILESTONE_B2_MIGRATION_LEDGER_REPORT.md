# Phase 2.2 Milestone B — B2 Completion Report

**Migration ledger + staged SQL apply (S00–S14)**  
**Date:** 2026-11-23  
**Branch:** `main` @ `32b6b1ae42f8cc16a9ec5e08c4cd50455e3478d9`  
**Scope:** B2 only (no B1 / B3 / B4 / B5)

---

## 1. Executive summary

B2 is complete. A separate bootstrap creates a non-tenant migration ledger (`dcmp_migration.schema_migrations`), and a controlled Node.js runner applies the authoritative historical sequence S00–S14 with SHA-256 checksums, ordered pending-only application, fail-closed safety checks, and one transaction per stage (SQL + ledger insert).

Validation used disposable database `dcmp_full_schema_b2` on local PostgreSQL **16.10** (`127.0.0.1:55432`). Auth database `dcmp_validation` was refused as a target and remained unchanged (9 public tables). Pre-existing `dcmp_full_schema_validation` (64 public tables, no ledger) was **not** auto-baselined; see §9 reconciliation.

Automated suite: **19/19 PASS**. No AWS, NestJS, Prisma, auth-persistence, `.gitignore`, or historical S00–S14 file changes. No git add/commit/push.

---

## 2. Exact files created or modified

### Created

| Path | Purpose |
|------|---------|
| `infrastructure/database-validation/full-schema/bootstrap/00_migration_ledger.sql` | Idempotent ledger bootstrap |
| `infrastructure/database-validation/full-schema/bootstrap/README.md` | Bootstrap rationale |
| `infrastructure/database-validation/tools/apply-full-schema-migrations.mjs` | Controlled apply runner |
| `infrastructure/database-validation/tools/test-b2-migration-ledger.mjs` | Disposable-DB test suite |
| `doc/PHASE_2_2_MILESTONE_B2_MIGRATION_LEDGER_REPORT.md` | This report |

### Modified

None of the historical S00–S14 files. No Nest/Prisma/auth/AWS/`.gitignore` edits in this task.

### Pre-existing working tree (preserved, not part of B2 edits)

- Modified: `doc/ARCHITECTURE_GAPS_AND_OPEN_DECISIONS.md`, `doc/PHASE_2_1_1_ARCHITECTURAL_DECISION_REGISTER.md`
- Untracked: Phase 2.2 docs, `doc/adr/`, `packages/database/`, plus the B2 paths above

---

## 3. Migration ledger schema

**Schema:** `dcmp_migration` (not tenant-owned; no RLS inheritance from application schemas)

**Table:** `dcmp_migration.schema_migrations`

| Column | Type | Notes |
|--------|------|-------|
| `filename` | `text` PK | Migration id / stage filename |
| `sha256` | `char(64)` | Hex SHA-256 of file bytes; CHECK hex |
| `applied_at` | `timestamptz` | UTC-aware `now()` default |
| `git_sha` | `text` | Applying repo HEAD (or `--git-sha`) |
| `environment` | `text` | e.g. `local-validation` |
| `applied_by` | `text` | Connecting role name |
| `duration_ms` | `integer` | Stage duration ≥ 0 |

**Privileges:** `PUBLIC` revoked. After S00, runner hardens: `dcmp_app` none; `dcmp_migrator` `USAGE` + `SELECT, INSERT`.

---

## 4. Bootstrap mechanism and rationale

Historical S00–S14 must not be rewritten, yet a ledger row cannot be recorded until the ledger exists. Bootstrap is therefore **outside** the historical sequence:

1. Connect to an explicitly confirmed allowlisted database as bootstrap role (`dcmp_val_super` for local validation).
2. Apply `00_migration_ledger.sql`.
3. If the table is absent → create it.
4. If present → verify required columns; **abort** on unexpected structure (no silent repair).
5. Only then discover/apply pending S00–S14.

Bootstrap does not create application roles or tenant schemas and does not depend on S00. Safe to re-run when structure matches. Documented in `full-schema/bootstrap/README.md`.

**Apply role note:** Cluster bootstrap role applies bootstrap + S00–S14 because historical stages require elevated privileges (`CREATE ROLE`, `ALTER … OWNER TO`). Runtime app role `dcmp_app` is never used. Ledger INSERT grants are issued to `dcmp_migrator` for future migrator-owned workflows (B3+).

---

## 5. S00–S14 execution order

Authoritative directory: `infrastructure/database-validation/full-schema/migrations/`

| Order | Filename |
|------:|----------|
| 0 | `S00_roles_and_schemas.sql` |
| 1 | `S01_stage1_foundation.sql` |
| 2 | `S02_stage2_licensing_devices.sql` |
| 3 | `S03_stage3_checklists.sql` |
| 4 | `S04_stage4_assignments.sql` |
| 5 | `S05_stage5_inspections.sql` |
| 6 | `S06_stage6_issues_sync.sql` |
| 7 | `S07_stage7_notifications_support_audit.sql` |
| 8 | `S08_apply_rls.sql` |
| 9 | `S09_grants_and_auth_helpers.sql` |
| 10 | `S10_catalog_validate.sql` |
| 11 | `S11_security_gap_closure.sql` |
| 12 | `S12_ssa_definer_policies.sql` |
| 13 | `S13_ssa_b64url_pad.sql` |
| 14 | `S14_prisma_compat_uniques.sql` |

Runner requires exactly these 15 files and no others.

---

## 6. Transaction strategy for every stage

Inspection: stages use PL/pgSQL `BEGIN` blocks only; no outer `COMMIT`/`ROLLBACK`, no `CREATE INDEX CONCURRENTLY`, no `VACUUM`, no `CREATE DATABASE` inside migrations.

**Strategy (all S00–S14):** one transaction per stage:

1. `BEGIN`
2. Start temp timer
3. `\i` stage SQL
4. `INSERT` ledger row (checksum, metadata, duration)
5. `COMMIT`

On failure the transaction rolls back → **no successful ledger row** for that stage; runner stops and does not apply later stages.

---

## 7. Database target safety controls

- `--database` and `--confirm-database` required and must match.
- Allowlist only: `dcmp_full_schema_validation`, `dcmp_full_schema_b2`, `dcmp_b2_mig_test`, `dcmp_b2_mig_test_empty`, `dcmp_b2_mig_test_fail`.
- Forbidden: `dcmp_validation`, `postgres`, `template0`, `template1`.
- Refuses production-like `--environment` labels (`prod`, `production`, `farmerswing`).
- Refuses ports `5432`/`5433` unless `DCMP_ALLOW_NON_VALIDATION_PORT=true`.
- Logs host/port/database/user only — never passwords.
- `--create-database` creates if missing; **never drops**.

---

## 8. Checksum and idempotency behavior

- SHA-256 of each stage file computed before apply.
- Existing ledger rows verified against current files; mismatch → abort before any further SQL.
- Unknown ledger filenames → abort.
- Out-of-order gaps (later applied, earlier missing) → abort.
- Second run on unchanged DB: verify all checksums, apply nothing, report current.
- Empty ledger + existing `public` relations → abort (no automatic baseline).

---

## 9. Failure / recovery / preexisting DB reconciliation

### Runner failure behavior

- Failed stage name reported; subsequent stages not executed.
- Failed stage not recorded as applied.
- Recovery: fix cause; re-run apply (pending stages only). Do not hand-edit ledger to force consistency.

### Reconciliation: `dcmp_full_schema_validation` (pre-existing)

| Check | Result |
|-------|--------|
| Public tables | **64** |
| `dcmp_migration` schema / ledger | **Absent** |
| Action taken | **None** — refused automatic baseline per B2 rules |

This database appears to be a prior full-schema validation apply without a B2 ledger. Product-owner review required before any future baselining or rebuild. Fresh validation evidence lives in `dcmp_full_schema_b2`.

---

## 10. Tests executed and actual results

Command:

```text
node infrastructure/database-validation/tools/test-b2-migration-ledger.mjs
```

| # | Test | Result |
|---|------|--------|
| 1 | Fresh bootstrap creates ledger | **PASS** |
| 1b | Expected columns present (≥7) | **PASS** (7) |
| 2 | Bootstrap repeatable | **PASS** |
| 3 | Unexpected ledger structure fails | **PASS** |
| 4 | Fresh DB applies S00–S14 | **PASS** |
| 5 | 15 ledger records present | **PASS** |
| 6 | All checksums match files | **PASS** |
| 7 | Second run applies no SQL | **PASS** |
| 8 | Checksum mismatch fails closed (fixture copy) | **PASS** |
| 9 | Unknown ledger entry fails closed | **PASS** |
| 10 | Missing stage file fails before apply | **PASS** |
| 10b | Missing stage before ledger/migrations | **PASS** |
| 11 | Objects + empty ledger fails | **PASS** |
| 12 | Failed migration has no success ledger row | **PASS** |
| 12/13 | Failed stage reported | **PASS** |
| 13 | Subsequent stages not applied | **PASS** |
| 14 | `dcmp_validation` rejected | **PASS** |
| 15 | Credentials never in logs | **PASS** |
| — | Auth DB table count unchanged (9→9) | **PASS** |

**Summary: 19/19 PASS**

---

## 11. Database identity and environment used for validation

| Item | Value |
|------|-------|
| PostgreSQL | 16.10 (local validation binary under `infrastructure/database-validation/.tools/pgsql16`) |
| Host / port | `127.0.0.1` / `55432` |
| Bootstrap/apply user | `dcmp_val_super` (trust auth local; passwords not logged) |
| Success evidence DB | `dcmp_full_schema_b2` (15 ledger rows; checksums verified) |
| Auth DB | `dcmp_validation` — preserved, never targeted for S00–S14 |
| Environment label | `local-validation` |
| Git SHA recorded | repo HEAD at apply time |

---

## 12. Git working-tree changes

```text
 M doc/ARCHITECTURE_GAPS_AND_OPEN_DECISIONS.md
 M doc/PHASE_2_1_1_ARCHITECTURAL_DECISION_REGISTER.md
?? doc/DCMP_COMPLETE_PROJECT_PROGRESS_AUDIT.md
?? doc/PHASE_2_2_MILESTONE_A_COMPLETION_REPORT.md
?? doc/PHASE_2_2_MILESTONE_B_PREFLIGHT_REPORT.md
?? doc/PHASE_2_2_READINESS_AND_IMPLEMENTATION_PLAN.md
?? doc/PHASE_2_2_MILESTONE_B2_MIGRATION_LEDGER_REPORT.md
?? doc/adr/
?? infrastructure/database-validation/full-schema/bootstrap/
?? infrastructure/database-validation/tools/
?? packages/database/
```

HEAD remains `32b6b1ae42f8cc16a9ec5e08c4cd50455e3478d9`. No commit or push performed.

---

## 13. Remaining risks

1. **`dcmp_full_schema_validation`** still has full schema without a ledger — must not be assumed B2-managed until explicit PO reconciliation.
2. Historical S00 embeds local validation role passwords in SQL (pre-existing); runner does not print them, but files remain sensitive in-repo as before.
3. Apply currently uses bootstrap superuser because S00–S14 need elevated DDL; migrating day-2 applies fully onto `dcmp_migrator` is deferred.
4. Cluster-global roles from S00 are shared across DBs on the same instance (historical design); disposable DBs rely on `IF NOT EXISTS` / duplicate_object handling in S00.
5. B3+ (runtime `dcmp_app` connection, Nest tenant wiring) not in scope.

---

## 14. Explicit confirmations

| Control | Status |
|---------|--------|
| No AWS CLI / KMS / IAM / FarmersWing profile | **Confirmed** |
| No production database connections | **Confirmed** |
| No auth persistence changes | **Confirmed** |
| No Prisma schema / generated client changes | **Confirmed** |
| No NestJS source changes | **Confirmed** |
| No `.gitignore` changes | **Confirmed** |
| No modifications to historical S00–S14 | **Confirmed** |
| `dcmp_validation` preserved | **Confirmed** (9 tables before/after) |
| `packages/database/` present, untracked, untouched by B2 | **Confirmed** |
| No `git add` / `commit` / `push` / `reset` / `clean` / `stash` | **Confirmed** |
| Volumes not deleted; no `docker compose down -v` | **Confirmed** |
| B3 / B1 / B4 / B5 not started | **Confirmed** |

---

## Handoff

B2 is ready for product-owner review. **Do not begin B3, B1, B4, or B5 without explicit authorization.**
