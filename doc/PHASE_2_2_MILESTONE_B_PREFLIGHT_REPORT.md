# Phase 2.2 Milestone B — Preflight Audit and Implementation Plan

| Field         | Value                                                                               |
| ------------- | ----------------------------------------------------------------------------------- |
| Document      | `doc/PHASE_2_2_MILESTONE_B_PREFLIGHT_REPORT.md`                                     |
| Date          | 2026-11-23                                                                          |
| Baseline HEAD | `32b6b1a` (`fix(ci): format Phase 2.1 files and correct jose v6 types`)             |
| Branch        | `main` (in sync with `origin/main` at audit time)                                   |
| Milestone A   | Complete (ADR-031…034 Accepted; runtime **not** implemented)                        |
| This task     | **READ-ONLY audit + plan** — no implementation, migrations, commits, or AWS changes |

**Legend used below:** Already implemented · Previously validated · Partially implemented · Not implemented · Not verified (this audit)

---

## 1. Executive summary

Milestone B (“Schema Runtime Adoption”) is **architecturally unblocked** by Milestone A ADRs, but **runtime readiness is not yet present**.

| Area                                                     | State                                                                                        |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Staged SQL (S00–S14)                                     | **Already implemented** as files; **previously validated** in Phase 2.1 disposable harnesses |
| Auth SQL track                                           | **Already implemented**; used by Nest `PostgresAuthStore` against `dcmp_validation`          |
| `@dcmp/database` Prisma (63 models)                      | **Partially implemented** locally (untracked); **not** wired to Nest; **not** in git         |
| Nest tenant GUC helper                                   | **Partially implemented** (`ValidationPgPool.withTenantTx`) for **auth** only                |
| Nest Prisma `DatabaseModule`                             | **Not implemented**                                                                          |
| Migration ledger / idempotent apply tool for app runtime | **Not implemented** (PS1 apply helpers exist for validation only)                            |
| Nest two-tenant product API isolation suite              | **Not implemented** (SQL-level RLS54 / pool tests **previously validated**)                  |
| Local PG 16 `:55432` / Redis during this audit           | **Not verified / unreachable** (TCP closed)                                                  |

**Readiness recommendation:** Proceed to Milestone B implementation **only after** product-owner approval of §14 items (especially: preserve/promote `packages/database/`, target database strategy vs dual SQL tracks, and environment bring-up). Do **not** confuse Phase 2.1 SQL validation with Nest+Prisma runtime integration.

---

## 2. Current Git and working-tree state

| Check                | Result                                                                                                            |
| -------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Branch               | `main`                                                                                                            |
| HEAD                 | `32b6b1ae42f8cc16a9ec5e08c4cd50455e3478d9`                                                                        |
| `origin/main`        | Same SHA (synced)                                                                                                 |
| Dirty tracked        | `doc/ARCHITECTURE_GAPS_AND_OPEN_DECISIONS.md`, `doc/PHASE_2_1_1_ARCHITECTURAL_DECISION_REGISTER.md` (Milestone A) |
| Untracked (preserve) | `doc/adr/`, Milestone A/audit/plan docs, **`packages/database/`**                                                 |
| Actions this audit   | No `add` / `commit` / `push` / `reset` / `clean` / `stash`                                                        |

**Critical preservation:** `packages/database/` must not be deleted, moved, regenerated, staged, or overwritten during Milestone B until an explicit promotion plan is approved.

---

## 3. Existing database package assessment (`packages/database/`)

| Item                | Finding                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------- |
| Package name        | `@dcmp/database@0.1.0` (private)                                                            |
| Workspace           | Included by `pnpm-workspace.yaml` `packages/*`; visible to `pnpm ls` while directory exists |
| Git                 | **Untracked** entire tree; `.gitignore` only ignores `packages/database/.env`               |
| Prisma              | `^6.16.0` (`prisma` + `@prisma/client`)                                                     |
| Schema layout       | Multi-file: `prisma/schema.prisma` + `prisma/models/01_…07_*.prisma` (**ADR-004**)          |
| Models              | **63** `model` declarations                                                                 |
| Generator           | `prisma-client-js` → `src/generated/client`                                                 |
| Datasource          | `postgresql` + `env("DATABASE_URL")`                                                        |
| Scripts             | `prisma:validate`, `prisma:generate`, `prisma:format`                                       |
| Nest dependency     | **None** — `@dcmp/backend` does not depend on `@dcmp/database`                              |
| Root scripts        | No special `@dcmp/database` build in root `package.json`                                    |
| Generated artifacts | Present under `src/generated/client/` (untracked with package)                              |
| Compat smoke        | `src/compat_smoke.cjs` / `.mjs` exist (Phase 2.1.19)                                        |

**Classification:** Package is a **local partial foundation**. Promotion, exports (`package.json` `main`/`exports`), and Nest DI are **not implemented**.

---

## 4. Existing SQL migration inventory

### 4.1 Full-schema staged SQL (authoritative for ADR-034 product schema)

Path: `infrastructure/database-validation/full-schema/migrations/`

| Stage | File                                         |
| ----- | -------------------------------------------- |
| S00   | `S00_roles_and_schemas.sql`                  |
| S01   | `S01_stage1_foundation.sql`                  |
| S02   | `S02_stage2_licensing_devices.sql`           |
| S03   | `S03_stage3_checklists.sql`                  |
| S04   | `S04_stage4_assignments.sql`                 |
| S05   | `S05_stage5_inspections.sql`                 |
| S06   | `S06_stage6_issues_sync.sql`                 |
| S07   | `S07_stage7_notifications_support_audit.sql` |
| S08   | `S08_apply_rls.sql`                          |
| S09   | `S09_grants_and_auth_helpers.sql`            |
| S10   | `S10_catalog_validate.sql`                   |
| S11   | `S11_security_gap_closure.sql`               |
| S12   | `S12_ssa_definer_policies.sql`               |
| S13   | `S13_ssa_b64url_pad.sql`                     |
| S14   | `S14_prisma_compat_uniques.sql`              |

**Previously validated** (Phase 2.1.18–2.1.19 reports/evidence) on disposable DB historically named `dcmp_full_schema_validation`. **Not re-verified** in this audit (PG unreachable).

### 4.2 Auth-focused SQL (Nest auth runtime today)

Path: `infrastructure/database-validation/sql/`

`00_…` through `10_login_identity_resolution.sql` plus Phase 2.1.20/21 additive scripts.

Used by Nest against default DB name **`dcmp_validation`** (`ValidationPgPool`).

### 4.3 Apply tooling (validation-oriented)

| Script                                                   | Role                      |
| -------------------------------------------------------- | ------------------------- |
| `infrastructure/database-validation/apply-sql.ps1`       | Apply SQL files           |
| `run-full-schema-validation.ps1`                         | Full-schema orchestration |
| `start-pg16-validation.ps1` / `stop-pg16-validation.ps1` | Local PG 16 lifecycle     |
| `run-tests.ps1`                                          | Test runner               |

**Gap:** No audited **migration ledger** (identity, checksum, env, git SHA, applied_at) for application/runtime environments. Historical rewrite of stage files must remain forbidden (ADR-034).

### 4.4 Dual-track risk

Auth DB schema (sql/) and full-schema stages (S00–S14) are **related but not identical apply paths**. Milestone B must decide whether Nest domain Prisma targets:

1. A DB built only from **S00–S14**, or
2. Continues auth on **`dcmp_validation` (auth SQL)** while domain uses another DB, or
3. Converges auth + domain onto one full-schema DB (preferred long-term; highest care for auth regression).

---

## 5. Existing PostgreSQL / RLS implementation assessment

### Already implemented in SQL

- Roles: `dcmp_migrator`, `dcmp_app`, `dcmp_platform_admin`, `dcmp_audit_writer`, `dcmp_sec_definer`, `dcmp_cleanup` with **`NOSUPERUSER` / `NOBYPASSRLS`** (S00).
- Catalog assert in S10 rejecting SUPERUSER/BYPASSRLS on runtime roles.
- ENABLE + FORCE RLS (S08) with dual-tier permissive/restrictive policies (ADR-025 lineage).
- Grants + SECURITY DEFINER login/token helpers (S09).
- Tenant GUC name: `app.current_organization_id`.
- Composite tenant FKs / ownership patterns in stage DDL (ADR-002 lineage).

### Previously validated (SQL harness)

- Phase 2.1.19 `test_b_full_rls.py` (RLS54-style empty GUC / cross-tenant / spoof).
- `test_c_pool_isolation.py` (multi-connection GUC isolation).
- Support SSA / audit gap tests in same suite.

### Nest runtime

- Auth uses `SET SESSION AUTHORIZATION dcmp_app` + `withTenantTx` GUC (**partial** ADR-031 for auth persistence).
- **No** Nest domain repositories using RLS via Prisma.
- Tenant middleware documents that client org headers must not authorize (**already implemented** claim annotation; membership APIs still missing).

### Not verified now

- Live role attributes on a running instance.
- Whether `dcmp_validation` vs `dcmp_full_schema_validation` currently exist (PG port **55432 closed** during audit).

---

## 6. Existing NestJS database integration assessment

| Component                                      | State                                                                                           |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `ValidationPgPool`                             | **Implemented** — host/port/db/user from `DCMP_VALIDATION_*`; refuses 5432/5433 unless override |
| `withAppClient`                                | **Implemented** — `SET SESSION AUTHORIZATION dcmp_app`                                          |
| `withTenantTx`                                 | **Implemented** — `BEGIN` + `set_config(..., true)` + commit/rollback                           |
| `PostgresAuthStore`                            | **Implemented** — raw SQL auth persistence                                                      |
| Support session service                        | **Implemented** — mixed pool usage / SSA paths                                                  |
| PrismaService / DatabaseModule                 | **Not implemented**                                                                             |
| Shared `withTenantTransaction` for Prisma `tx` | **Not implemented**                                                                             |
| Domain modules (orgs, users, …)                | Stubs — **not implemented**                                                                     |
| Error mapping layer for Prisma/PG              | **Not implemented** (auth has its own patterns)                                                 |

**Do not replace auth `pg` persistence in Milestone B** (per task + ADR-033 transition note). Add Prisma alongside; converge later with regression gates.

---

## 7. Existing environment / database assessment

| Probe                                  | Result (this audit)                                                               |
| -------------------------------------- | --------------------------------------------------------------------------------- |
| `DCMP_VALIDATION_PG*` process env      | Unset (defaults would apply if tests ran)                                         |
| TCP `127.0.0.1:55432` (validation PG)  | **Closed / timeout**                                                              |
| TCP `127.0.0.1:5432` (compose default) | **Closed / timeout**                                                              |
| TCP `127.0.0.1:6379` / `56379`         | **Closed / timeout**                                                              |
| Docker Compose (`docker-compose.yml`)  | Defines `postgres:16` + `redis:7` on 5432/6379 — **not started** here             |
| Validation compose                     | `infrastructure/docker/docker-compose.pg16-validation.yml` — **not started** here |
| Known DB names (historical)            | `dcmp_validation`, `dcmp_full_schema_validation` — **existence not verified**     |
| AWS / KMS                              | **Not probed** (live AWS tests forbidden in this audit)                           |

**Implication:** Milestone B implementation and validation require bringing up PG 16 validation (and Redis for auth regression) **without** destroying existing data volumes — use documented start scripts; do not `docker compose down -v` without approval.

Env **names** (values not displayed): `DCMP_VALIDATION_PGHOST|PORT|DATABASE|USER`, `DATABASE_URL`, `AUTH_STORE_DRIVER`, `AUTH_REDIS_*`, `REDIS_*`, `DCMP_KMS_*`, `AWS_PROFILE`, etc.

---

## 8. Gap analysis vs ADR-031 … ADR-034

| ADR     | Requirement                                                         | Repo state                                                                                                          |
| ------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| **031** | App authz + RLS; trusted tenant context; fail closed; pool-safe GUC | SQL RLS **previously validated**; Nest GUC **partial (auth)**; app RBAC / product API isolation **not implemented** |
| **032** | Next.js BFF + HttpOnly cookies                                      | **Out of Milestone B core**; **not implemented** (plan later)                                                       |
| **033** | Prisma default + raw SQL GUC; Nest DI                               | Package **partial**; Nest wiring **not implemented**                                                                |
| **034** | Staged SQL authority; Prisma sync; ledger; CI consistency           | SQL files **exist**; ledger/CI **not implemented**; Prisma sync **not verified** this audit                         |

---

## 9. Detailed B1–B5 implementation plan

### Workstream B1 — Database package adoption

**Goal:** Safely make `@dcmp/database` a first-class workspace package Nest can import **without** destroying the existing untracked tree.

**Plan:**

1. Inventory current files; decide **promotion strategy** (PO approval):
   - **Option P1:** Commit schema + `package.json` + smoke scripts; **gitignore** `src/generated/` and generate in CI/`postinstall`.
   - **Option P2:** Commit schema + generated client (larger diffs; offline builds easier).
   - **Option P3:** Keep untracked locally only (blocks CI/reproducibility — **not recommended** for Milestone B exit).
2. Add proper `package.json` `exports` / `types` pointing at generated client (or a thin `src/index.ts` re-export) — **after** PO chooses P1/P2.
3. Add `@dcmp/database` dependency to `@dcmp/backend`.
4. Ensure root `build:packages` / `typecheck` include the package (may need a `build` script that runs `prisma generate` if client not committed).
5. **Do not** regenerate client in the first PR unless necessary; prefer validate-only until promotion decided.
6. Never commit `packages/database/.env`.

**Proposed files (future):**

- `packages/database/package.json` (exports/scripts)
- optional `packages/database/src/index.ts`
- `apps/backend/package.json` (dependency)
- possibly root `package.json` / CI generate step
- `.gitignore` entries **only if PO approves** (not in audit)

---

### Workstream B2 — Database migration application

**Goal:** Ordered, checksummed, fail-closed apply of staged SQL (ADR-034).

**Recommended Milestone B stage set:**

| Scope                                  | Stages                                                                 | Rationale                                                     |
| -------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------- |
| Minimum Stage-1 + RLS usable surface   | **S00–S01, S08–S10**                                                   | Roles, foundation tables, RLS, grants, catalog checks         |
| Recommended for Prisma 63-model parity | **S00–S14** (full sequence)                                            | Matches Prisma models; avoids partial-schema Client surprises |
| Auth regression DB                     | Keep **auth SQL** on `dcmp_validation` until convergence plan approved | Avoid breaking Phase 2.1 auth tests                           |

**Ledger design (new):**

- Table e.g. `dcmp_schema_migrations(id, filename, sha256, applied_at, git_sha, environment, applied_by)` owned/applied by migrator role.
- Apply algorithm: sort stages → for each file compute SHA-256 → if row exists with same hash skip → if row exists with different hash **ABORT** → else apply in transaction when safe / document non-transactional DDL policy → insert ledger row.
- Refuse unknown extra objects policy: optional strict mode.

**Proposed files (future):**

- `infrastructure/database-validation/full-schema/migration-ledger.sql` (or S00 additive — prefer **new forward file**, do not rewrite S00 casually)
- `infrastructure/database-validation/tools/apply-full-schema.mjs` (or extend `apply-sql.ps1`)
- Docs: apply runbook section in Milestone B completion report later

**Commands (future validation):** fresh disposable DB → apply S00–S14 → ledger lists all → re-run apply is no-op → tamper file hash → fail.

---

### Workstream B3 — Runtime database role

**Goal:** Nest Prisma/runtime uses least-privilege `dcmp_app` (no SUPERUSER, no BYPASSRLS).

**Already in SQL:** S00 creates `dcmp_app` with `NOBYPASSRLS`; S10 asserts. Nest auth already `SET SESSION AUTHORIZATION dcmp_app` after connecting as validation superuser.

**Plan:**

1. Prefer connecting **directly as `dcmp_app`** for Prisma (password via secrets/env), rather than permanent superuser + `SET SESSION AUTHORIZATION`, for production-like posture.
2. Keep migrator role separate for apply tooling.
3. Platform/audit roles remain separate connections (not Milestone B feature build, but do not grant their rights to app).
4. Add a Nest boot check query asserting `rolbypassrls = false` and `rolsuper = false` for current_user.
5. **Do not create new roles** unless S10-equivalent gaps appear on the target DB — verify after env is up.

**Missing migrations:** None identified for basic `dcmp_app` creation; **verify** after DB is reachable. Production must **not** reuse validation passwords embedded in S00 — replace with secret-managed role passwords (PO/security).

---

### Workstream B4 — Prisma and tenant transactions

**Goal:** Nest `DatabaseModule` + `withTenantTransaction(orgId, fn)` using **same** Prisma transaction client for GUC + queries (ADR-031/033).

**Design:**

```text
DatabaseModule
  PrismaService (OnModuleInit/Destroy)
  tenantTransaction(orgId, (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_organization_id', ${orgId}, true)`
    return fn(tx)
  })
```

Rules:

- `orgId` from `verifiedAuth` / membership only — never from `tenantClaim`.
- Repositories add `where: { organizationId: orgId }` anyway.
- Map Prisma errors to safe API errors.
- Auth store remains on `ValidationPgPool` initially.

**Proposed files (future):**

- `apps/backend/src/database/database.module.ts`
- `apps/backend/src/database/prisma.service.ts`
- `apps/backend/src/database/tenant-transaction.ts`
- `apps/backend/src/database/database-errors.ts`
- wire into `AppModule`
- env: `DATABASE_URL` for Prisma pointing at full-schema DB as `dcmp_app`

---

### Workstream B5 — Tenant isolation validation

| #    | Scenario                             | Existing?                                    | Milestone B action                                                        |
| ---- | ------------------------------------ | -------------------------------------------- | ------------------------------------------------------------------------- |
| 1–2  | Org A/B own rows                     | SQL RLS54 **previously validated**           | Add Nest+Prisma integration twin                                          |
| 3    | A cannot read B                      | SQL **previously validated**                 | Nest+Prisma required                                                      |
| 4–5  | Missing/invalid GUC fail closed      | SQL **previously validated**                 | Nest helper unit/integration                                              |
| 6    | Spoofed org headers                  | Middleware comment + auth tests partial      | Explicit Nest API test                                                    |
| 7    | No membership                        | **Not implemented** (no membership API)      | Minimal fixture or defer strict API to Milestone C with DB-level test now |
| 8    | Pool reuse no leak                   | SQL pool test **previously validated**       | Nest Prisma pool test                                                     |
| 9–10 | Prisma & raw SQL under RLS           | **Not implemented**                          | New tests                                                                 |
| 11   | Background jobs set context          | **Not implemented** (no workers)             | Spec + stub test or defer with documented waiver                          |
| 12   | Platform ops not via app role bypass | SQL role separation **previously validated** | Nest: ensure Prisma URL is `dcmp_app`                                     |

**Do not** mark ADR-031 complete on SQL-only evidence.

---

## 10. Exact proposed file changes (by workstream)

| WS   | Create/modify (planned)                                                            | Must not touch without approval                 |
| ---- | ---------------------------------------------------------------------------------- | ----------------------------------------------- |
| B1   | `packages/database/package.json` exports; backend dep; optional index; CI generate | Blind regenerate; delete package; commit `.env` |
| B2   | Apply tool + ledger SQL (new forward artifact); runbook                            | Rewrite historical S00–S14 in place             |
| B3   | Boot assert helper; env samples (names only)                                       | Weaken `NOBYPASSRLS`; use prod AWS              |
| B4   | `apps/backend/src/database/*`; `app.module.ts` import                              | Refactor/replace `PostgresAuthStore`            |
| B5   | New Nest test file(s) under auth or `database/__tests__`                           | Change auth crypto / DPoP semantics             |
| Docs | Milestone B completion report (later)                                              | Overwrite ADR-031…034 decisions                 |

ADR-032 BFF files are **not** Milestone B deliverables.

---

## 11. Required commands and validation procedures

### Environment bring-up (before implementation testing)

1. Start PG 16 validation per `start-pg16-validation.ps1` / docker validation compose (**do not** wipe volumes without approval).
2. Confirm TCP `:55432` (or documented port) and DB names.
3. Start Redis if running auth redis/kms suites.

### Package / typecheck (after B1)

```bash
pnpm --filter @dcmp/database run prisma:validate
pnpm run build:packages
pnpm run typecheck
pnpm run build:apps
```

### Migration apply (after B2 tooling)

```powershell
# Illustrative — exact wrapper TBD in implementation
# apply S00..S14 to disposable DB; then re-apply; then checksum tamper expect fail
```

### Tenant / Prisma tests (after B4/B5)

```bash
# New Nest tests (to be added)
pnpm --filter @dcmp/backend run test:database:tenant  # proposed script name
```

### Auth regression (must remain green)

```bash
pnpm --filter @dcmp/backend run test:auth:kms-unit
pnpm --filter @dcmp/backend run test:auth:memory
pnpm --filter @dcmp/backend run test:auth:postgres
pnpm --filter @dcmp/backend run test:auth:access
pnpm --filter @dcmp/backend run test:auth:redis
pnpm --filter @dcmp/backend run test:auth:failure
# Live AWS (expensive; not in this audit):
pnpm --filter @dcmp/backend run test:auth:kms
pnpm --filter @dcmp/backend run test:auth:kms:persist
pnpm --filter @dcmp/backend run test:auth:kms:multikey
```

### SQL harness (optional re-confirm)

```powershell
# infrastructure/database-validation/run-tests.ps1 / phase-2.1.19 run_all.py
```

---

## 12. Risks and mitigations

| Risk                                                    | Mitigation                                                            |
| ------------------------------------------------------- | --------------------------------------------------------------------- |
| Destroying `packages/database/` or regenerating blindly | Explicit PO promotion plan; no generate until approved                |
| Dual schema tracks break auth                           | Keep auth DB stable; isolate Prisma URL; regress auth suites every PR |
| Applying S00–S14 onto `dcmp_validation` unintentionally | Separate DBs; refuse apply without `--database` confirm               |
| Pool GUC leak with Prisma                               | Interactive transactions only; port Phase 2.1.19 pool tests           |
| Validation passwords in S00 used in real envs           | Secret-manage role passwords; never ship lab passwords to prod        |
| Claiming “RLS done” after SQL only                      | Require Nest+Prisma B5 gate                                           |
| PG/Redis down on workstation                            | Bring up validation stack before coding checkpoints                   |
| Committing secrets in `.env`                            | Keep ignored; scan PRs                                                |

---

## 13. Dependencies and execution order

```text
PO approvals (§14)
  → Env: PG16 (+ Redis for auth) reachable
  → B2 tooling + apply S00–S14 on disposable full-schema DB
  → B3 verify dcmp_app attributes
  → B1 promote/wire @dcmp/database (Prisma generate if required)
  → B4 DatabaseModule + withTenantTransaction
  → B5 Nest isolation tests
  → Auth regression (memory/postgres/redis; kms-unit always; live KMS as available)
  → Stop for Milestone B completion review (no Phase 3 feature creep)
```

ADR-032 (BFF) remains **after** B or parallel only if it does not block B exit.

---

## 14. Items requiring product-owner approval

1. **Authorize Milestone B implementation** under this plan.
2. **`packages/database/` promotion** (P1 gitignore generated vs P2 commit generated vs defer).
3. **Target DB strategy:** converge auth onto full-schema DB vs dual-DB temporary.
4. **Stage set for B exit:** S00–S14 full vs Stage-1 subset (recommend **full S00–S14** for Prisma parity).
5. **Whether `.gitignore` may change** for generated Prisma client.
6. **Permission to start/stop local validation PG/Redis** (without volume wipe).
7. **Deferral waiver** for B5 item 11 (background jobs) if no worker framework yet.
8. Confirm **no FarmersWing / prod AWS** use during B.

---

## 15. Recommended implementation checkpoints

| CP  | Exit criteria                                                                |
| --- | ---------------------------------------------------------------------------- |
| CP0 | PO approvals recorded                                                        |
| CP1 | PG reachable; full-schema DB applied S00–S14; ledger OK; re-apply idempotent |
| CP2 | `dcmp_app` asserts NOBYPASSRLS; Prisma validates against DB                  |
| CP3 | Nest builds with `DatabaseModule`; sample tenant tx sets GUC                 |
| CP4 | B5 Nest tests 1–10,12 green; auth memory + kms-unit + postgres green         |
| CP5 | Milestone B completion report; **no** commit until separate authorization    |

---

## 16. Final readiness recommendation

| Question                                  | Answer                                                                                         |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Can Milestone B start coding immediately? | **Not until** §14 approvals + local PG bring-up                                                |
| Is architecture clear?                    | **Yes** (ADR-031/033/034)                                                                      |
| Is SQL foundation adequate?               | **Yes** (S00–S14 + auth SQL), pending live re-verify                                           |
| Is Nest Prisma ready?                     | **No**                                                                                         |
| Is tenant isolation “complete”?           | **No** — SQL validated historically; Nest product path missing                                 |
| Biggest blockers                          | Untracked package promotion decision; dual SQL/DB tracks; PG/Redis currently down on this host |

**Recommendation:** Approve this preflight, bring up validation PostgreSQL 16, then execute B2→B3→B1→B4→B5 in that order.

---

## Appendix A — Auth regression command map

| Suite                 | Command                                              |
| --------------------- | ---------------------------------------------------- |
| KMS unit              | `pnpm --filter @dcmp/backend run test:auth:kms-unit` |
| Memory / DPoP gateway | `test:auth:memory`                                   |
| PostgreSQL auth       | `test:auth:postgres`                                 |
| Access-token          | `test:auth:access`                                   |
| Redis HTTP            | `test:auth:redis`                                    |
| Failure recovery      | `test:auth:failure`                                  |
| Live KMS              | `test:auth:kms`                                      |
| KMS persist           | `test:auth:kms:persist`                              |
| Multi-key             | `test:auth:kms:multikey`                             |

Live AWS suites **not executed** in this audit.

---

## Appendix B — Commands/tests executed during this audit

| Action                                           | Result                                                |
| ------------------------------------------------ | ----------------------------------------------------- |
| `git status` / `git log` / compare `origin/main` | Synced at `32b6b1a`; Milestone A docs dirty/untracked |
| List S00–S14 and auth SQL                        | Inventory complete                                    |
| Read ADR-031…034 / readiness plan                | Loaded                                                |
| Read `packages/database/package.json` + schema   | Prisma 6.16; 63 models                                |
| Read `ValidationPgPool` / tenant middleware      | Partial GUC; header non-auth documented               |
| Grep roles/RLS in SQL                            | `dcmp_app` NOBYPASSRLS; FORCE RLS present             |
| `pnpm ls` for `@dcmp/database`                   | Present as workspace package on disk                  |
| TCP probe 55432/5432/6379/56379                  | All closed                                            |
| Live AWS / migrate apply / prisma generate       | **Not run**                                           |

---

## Appendix C — Confirmation

- No TypeScript/JS/Dart/Flutter source modified for implementation.
- No SQL/Prisma/package/CI/Docker/env modifications for implementation.
- No database create/drop/role/RLS/AWS changes.
- No `git add` / `commit` / `push`.
- `packages/database/` preserved untracked.

**Stop — await product-owner review before Milestone B implementation.**
