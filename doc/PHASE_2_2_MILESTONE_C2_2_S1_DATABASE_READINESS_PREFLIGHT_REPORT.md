# Phase 2.2 Milestone C2.2-S1 — Database Readiness Preflight Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Mode | **READ-ONLY** preflight |
| Scope | C2.2-S1 prerequisites: runtime DB, C2.1 RBAC data, Prisma, fixtures |
| Implementation | **Not performed / not authorized** |
| **Final verdict** | **READY WITH CONDITIONS** |

---

## 1. Executive summary

Live read-only inspection confirms that isolated validation database **`dcmp_c2_rbac`** still holds a complete C2.1b baseline (S00–S18 ledger, 41 customer permissions including `customer.roles.read`, Org A/B with 7 baseline roles and 161 mappings each, platform 55 mappings). Runtime role `dcmp_app` is non-superuser / NOBYPASSRLS and can read tenant RBAC rows **only inside a transaction with tenant GUC** — matching `TenantTransactionService`.

The NestJS Prisma **runtime target is not configured** for C2.2-S1:

- No project-root / `apps/backend` `.env`
- Process `DCMP_PRISMA_RUNTIME` is **UNSET**
- Process `DATABASE_URL` points at non-allowlisted `dcmp_ci_placeholder`
- `packages/database/.env` points at **protected** `dcmp_full_schema_validation` as `dcmp_val_super` (unsuitable for Nest Prisma)

Org A/B **role/mapping** fixtures exist; **`users` / `user_roles` are empty** (0/0) — permission-resolution integration tests will need separately authorized fixture users/assignments.

`customer.roles.read` is **technically verified**. Product Owner acknowledgement is now **APPROVED / LOCKED** (2026-11-24 follow-on to D-C22-05; see `doc/PHASE_2_2_MILESTONE_C2_2_S1_PERMISSION_KEY_APPROVAL_REPORT.md`). The pilot permission-key blocker is **resolved**. Key approval does **not** authorize implementation, Nest env configuration, or fixture creation.

**This preflight does not authorize C2.2-S1.**

---

## 2. Actual environment configuration findings

Secrets and full connection strings are **not** reproduced.

| Source | Finding |
| --- | --- |
| `.env` / `.env.local` (repo root) | **ABSENT** |
| `apps/backend/.env` | **ABSENT** |
| `packages/database/.env` | **PRESENT** — `DATABASE_URL` user=`dcmp_val_super`, host=`127.0.0.1`, port=`55432`, database=`dcmp_full_schema_validation` (password absent in URL) |
| Process `DATABASE_URL` | **SET** — user=`dcmp_app`, host=`127.0.0.1`, port=`55432`, database=`dcmp_ci_placeholder` |
| Process `DCMP_PRISMA_RUNTIME` | **UNSET** |
| Process `PGHOST` / `PGPORT` / `PGUSER` | `127.0.0.1` / `55432` / `dcmp_val_super` |
| Process validation PG* vars | **UNSET** |
| `.env.example` | Documents Prisma path: `DCMP_PRISMA_RUNTIME=true` + `DATABASE_URL` as **`dcmp_app`**; example DB `dcmp_full_schema_b2`; warns not to use `dcmp_validation` / elevated users |
| Docker compose validation | `infrastructure/docker/docker-compose.pg16-validation.yml` — Postgres 16 on `127.0.0.1:55432`, bootstrap DB `dcmp_validation` |
| Port `55432` | **Reachable** (TcpTestSucceeded) |
| Cluster databases observed (names only) | `dcmp_b5_tenant_isolation`, `dcmp_c11_password_recovery`, `dcmp_c2_rbac`, `dcmp_full_schema_b2`, `dcmp_full_schema_validation`, `dcmp_validation`, `postgres` |

---

## 3. Database target identification

| Candidate | Role | Nest Prisma suitability |
| --- | --- | --- |
| **`dcmp_c2_rbac`** | Isolated C2.1b allowlisted DB; live-verified this preflight | **Best candidate** for C2.2-S1 PG tests **if** Nest is explicitly pointed here as `dcmp_app` |
| `dcmp_ci_placeholder` | Process `DATABASE_URL` target | **Not allowlisted**; not verified; **not** an approved C2.1 target |
| `dcmp_full_schema_validation` | `packages/database/.env` target | **Protected**; Prisma runtime asserts refuse this DB and refuse `dcmp_val_super` |
| `dcmp_full_schema_b2` | `.env.example` illustration / protected prior milestone | **Protected**; historical ledger stopped before S17/S18 (prior audit); **not** assumed C2.1-complete |
| `dcmp_validation`, `dcmp_b5_tenant_isolation`, `dcmp_c11_password_recovery` | Protected / other milestones | **Not** C2.2-S1 Nest targets |

**Conclusion:** No Nest runtime database is currently **identified and configured**. The only live-verified C2.1-complete allowlisted DB is **`dcmp_c2_rbac`**, and it is **not** the configured Nest `DATABASE_URL`.

---

## 4. Database safety and allowlist determination

| Database | Classification | Action this preflight |
| --- | --- | --- |
| `dcmp_validation` | Protected | Not connected as inspection target |
| `dcmp_full_schema_b2` | Protected | Not connected |
| `dcmp_full_schema_validation` | Protected | Not connected (despite local `.env` pointer) |
| `dcmp_b5_tenant_isolation` | Protected | Not connected |
| `dcmp_c11_password_recovery` | Protected | Not connected |
| `dcmp_c2_rbac` | Isolated C2.1 allowlisted | **Read-only inspection** as `dcmp_val_super` + read-only as `dcmp_app` (ROLLBACK-only tx) |
| `dcmp_ci_placeholder` | Ambiguous / not allowlisted | **Not connected** |

No writes, seeds, privilege changes, migrations, service start/stop, AWS/KMS, or Git operations occurred.

---

## 5. Migration ledger verification (`dcmp_c2_rbac`)

Ledger table: `dcmp_migration.schema_migrations` (columns: `filename`, `sha256`, `applied_at`, `git_sha`, `environment`, `applied_by`, `duration_ms`).

| Check | Result |
| --- | --- |
| Row count | **19** |
| Stages present | S00–S18 filenames match `EXPECTED_STAGES` in `apply-full-schema-migrations.mjs` |
| Includes S17 catalogue seed | **Yes** |
| Includes S18 platform mappings | **Yes** |
| Applied by | `dcmp_val_super` |
| Environment | `local-validation` |

**PASS** for C2.1b migration baseline on `dcmp_c2_rbac`.

On-disk file SHA re-hash vs ledger was **not** re-computed in this preflight (filename set equality verified against expected stage list). Treat byte-level checksum revalidation as optional follow-up if PO requires it before S1.

---

## 6. Customer permission catalogue verification

| Check | Result |
| --- | --- |
| `permissions` rows with `customer.%` | **41** |
| Total `permissions` rows | **41** (platform keys live in `platform_permissions`) |
| `customer.roles.read` present | **Yes** |
| Duplicate permission keys | **0** |

**PASS.**

---

## 7. Baseline customer role verification

Organizations present:

| Org | UUID |
| --- | --- |
| Org A | `c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` |
| Org B | `c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb` |

Each org has **exactly 7** roles:

`ORG_OWNER`, `ORG_ADMIN`, `ORG_MANAGER`, `ORG_SUPERVISOR`, `CHECKLIST_AUTHOR`, `EMPLOYEE`, `ORG_AUDITOR`

**PASS.**

---

## 8. Role-permission mapping verification

| Org | `role_permissions` count | Notes |
| --- | --- | --- |
| Org A | **161** | Matches locked customer baseline |
| Org B | **161** | Matches locked customer baseline |
| Platform `platform_role_permissions` | **55** | Matches locked platform baseline |

### `customer.roles.read` matrix (both orgs identical)

| Role | Granted |
| --- | --- |
| ORG_OWNER | **Y** |
| ORG_ADMIN | **Y** |
| ORG_MANAGER | **Y** |
| ORG_SUPERVISOR | N |
| CHECKLIST_AUTHOR | N |
| EMPLOYEE | N |
| ORG_AUDITOR | N |

No mapping repairs performed.

**PASS** for baseline mappings / pilot-key grants.

---

## 9. Runtime database-role security findings

Inspected on the validation cluster (via `dcmp_c2_rbac` connection):

| Role | Superuser | BYPASSRLS | Login |
| --- | --- | --- | --- |
| `dcmp_app` | **false** | **false** | true |
| `dcmp_migrator` | false | false | true |
| `dcmp_platform_admin` | false | false | true |
| `dcmp_val_super` | true | true | true (validation admin only) |

| Table | Owner | RLS | FORCE RLS |
| --- | --- | --- | --- |
| `permissions` | `dcmp_migrator` | false | false |
| `roles` | `dcmp_migrator` | true | **true** |
| `role_permissions` | `dcmp_migrator` | true | **true** |
| `user_roles` | `dcmp_migrator` | true | **true** |

`dcmp_app` grants observed on `dcmp_c2_rbac`:

- `permissions`: **SELECT** only
- `roles` / `role_permissions` / `user_roles`: SELECT/INSERT/UPDATE/DELETE (tenant DML under FORCE RLS — expected app posture; **not** migration-ledger privileges)

`dcmp_app` connectivity to `dcmp_c2_rbac`:

- Direct auth as `dcmp_app` / `session_user=dcmp_app` **OK**
- Autocommit `set_config(..., true)` then separate `SELECT` → **0** roles (GUC does not survive statement boundary)
- Single transaction: set GUC + SELECT → **7** roles / **161** mappings for Org A; **ROLLBACK** executed

**PASS** for `dcmp_app` security posture on this cluster/DB, with the mandatory interactive-transaction requirement confirmed.

---

## 10. Prisma runtime readiness

| Check | Result |
| --- | --- |
| `DCMP_PRISMA_RUNTIME=true` | **FAIL** — unset in process; no backend `.env` enabling it |
| Nest `DatabaseModule` gated | Confirmed in `app.module.ts` — module loads only when env flag is `true` |
| `DATABASE_URL` for Nest | **Not correctly configured** for C2.2-S1 (see §3) |
| `assertDirectDcmpAppDatabaseUrl` | Requires user `dcmp_app`; refuses `dcmp_val_super` and `dcmp_validation` / `dcmp_full_schema_validation` |
| Generated client | Present under `packages/database/src/generated/client` (types/entrypoints referenced by package.json) |
| Schema vs C2.1 SQL | Prisma models include `user_roles`, `roles`, `role_permissions`, `permissions` — compatible for S1 queries; **no regeneration performed** |
| Ability to query as runtime role | **Proven** for `dcmp_app`@`dcmp_c2_rbac` inside a transaction (not via Nest boot) |

**Overall Prisma Nest runtime config: FAIL / not ready until env is explicitly set to an allowlisted DB as `dcmp_app` with `DCMP_PRISMA_RUNTIME=true`.**

---

## 11. TenantTransactionService readiness

| Check | Result |
| --- | --- |
| Source present | `apps/backend/src/database/tenant-context/tenant-transaction.service.ts` |
| Behavior | Interactive Prisma `$transaction` + `set_config('app.current_organization_id', …, true)` |
| Aligns with live RLS behavior | **Yes** — confirmed by `dcmp_app` tx probe (§9) |
| Module export | `DatabaseModule` exports service when Prisma runtime enabled |

**PASS** (source + behavioral confirmation). Activation still depends on Prisma runtime env (§10).

---

## 12. Organization A/B fixture readiness

| Fixture element | Org A | Org B | Status |
| --- | --- | --- | --- |
| Organization row | Present | Present | **PASS** |
| 7 baseline roles | Present | Present | **PASS** |
| 161 role-permission mappings | Present | Present | **PASS** |
| `customer.roles.read` grants | Correct | Correct | **PASS** |
| Users | **0** | **0** | **FAIL / missing** |
| `user_roles` assignments | **0** | **0** | **FAIL / missing** |

B5 / C2.1b patterns can be **reused for org+role+mapping** isolation tests. For S1 permission resolution via `user_roles → …`, **user and assignment fixtures are required** and must be created only under **separate Product Owner authorization** (Option A / `dcmp_val_super` on `dcmp_c2_rbac`, or equivalent approved method). This preflight did **not** create them.

Recommended fixture shape (request separately; do not implement now):

- Per org: at least one user with a role that includes `customer.roles.read` (e.g. ORG_ADMIN) and one without (e.g. EMPLOYEE).
- Optional: multi-role user for union tests.
- Keep org UUIDs aligned with existing C2.1b fixtures unless PO directs otherwise.

---

## 13. `customer.roles.read` verification and PO acknowledgement

| Aspect | Status |
| --- | --- |
| Present in DB catalogue | **Yes** (live) |
| Present in TS / S17 / mapping lock / inventory | **Yes** (prior readiness review + live DB) |
| Baseline grants | Owner/Admin/Manager **Y**; others **N** (live) |
| Mapping change needed | **No** |
| Product Owner acknowledgement | **APPROVED / LOCKED** (2026-11-24) |

**Recorded status: Technically verified; Product Owner acknowledgement APPROVED / LOCKED.**

Historical note: at the time of this preflight’s original write-up, acknowledgement was pending. It has since been recorded against D-C22-05. The acknowledgement confirms the key only and does **not** authorize C2.2-S1, Nest Prisma configuration, fixtures, migrations, or grants.

---

## 14. PASS / FAIL / NOT VERIFIED checklist

| # | Item | Result |
| --- | --- | --- |
| 1 | Runtime database identified (Nest target) | **FAIL** — Nest target ambiguous/`dcmp_ci_placeholder`; candidate `dcmp_c2_rbac` identified but not configured |
| 2 | Runtime database allowlisted | **FAIL** for current Nest URL; **PASS** for candidate `dcmp_c2_rbac` |
| 3 | C2.1 migration baseline verified | **PASS** (`dcmp_c2_rbac`, S00–S18 / 19 rows) |
| 4 | Customer permission catalogue verified | **PASS** (41; `customer.roles.read` present) |
| 5 | Seven baseline customer roles verified | **PASS** (both orgs) |
| 6 | Baseline role-permission mappings verified | **PASS** (161×2 + roles.read matrix) |
| 7 | `customer.roles.read` verified | **PASS** (technical) |
| 8 | Runtime database role security verified | **PASS** (`dcmp_app` NOSUPERUSER/NOBYPASSRLS; FORCE RLS; SELECT catalogue) |
| 9 | Prisma runtime configuration verified | **FAIL** (`DCMP_PRISMA_RUNTIME` unset; wrong/ absent Nest URL) |
| 10 | `TenantTransactionService` ready | **PASS** (source + live GUC-tx behavior) |
| 11 | Organization A/B fixtures available | **FAIL** for users/`user_roles`; **PASS** for orgs/roles/mappings |
| 12 | No schema or migration change required | **PASS** (for S1 design) |
| 13 | Product Owner permission-key acknowledgement obtained | **PASS** — `customer.roles.read` APPROVED / LOCKED (2026-11-24); key-only |

---

## 15. Outstanding blockers

1. **Configure Nest Prisma runtime** to an allowlisted DB (`dcmp_c2_rbac` recommended) as **`dcmp_app`**, with `DCMP_PRISMA_RUNTIME=true` (local `.env` — do not commit secrets).
2. **Do not** point Nest Prisma at protected DBs or elevated users (`dcmp_val_super`, `dcmp_full_schema_validation`, `dcmp_validation`, etc.).
3. **Authorize and create** Org A/B **users + `user_roles`** fixtures before meaningful S1 integration tests (separate PO authorization; Option A style on `dcmp_c2_rbac`).
4. ~~Obtain Product Owner acknowledgement of pilot key `customer.roles.read`.~~ — **RESOLVED** (APPROVED / LOCKED 2026-11-24; key-only).
5. Obtain **explicit Product Owner authorization** for C2.2-S1 implementation (S0 / this preflight / key acknowledgement do not grant it).
6. Keep resolver queries inside `TenantTransactionService` interactive transactions (confirmed necessary by FORCE RLS + local GUC).

---

## 16. Final readiness verdict

### **READY WITH CONDITIONS**

**Why not NOT READY:** The C2.1 data plane on `dcmp_c2_rbac` is live-verified and suitable as the allowlisted S1 test database once Nest is pointed at it; `dcmp_app` security posture and `TenantTransactionService` behavior are confirmed; no schema/migration change is required for S1.

**Why not unconditional READY FOR C2.2-S1 PRODUCT OWNER AUTHORIZATION:** Nest runtime env is unset/mis-targeted; user/`user_roles` fixtures are missing; S1 implementation authorization is still outstanding. The pilot permission-key acknowledgement is **resolved**.

**Conditions to clear before/at S1 authorization:**

1. Explicit PO S1 implementation authorization.
2. Explicit Nest runtime target = allowlisted `dcmp_c2_rbac` (or another PO-approved C2.1-complete DB) as `dcmp_app`.
3. `DCMP_PRISMA_RUNTIME=true` for Nest Prisma path.
4. Separately authorized user/`user_roles` fixtures.
5. ~~PO acknowledgement of `customer.roles.read`.~~ — **RESOLVED**.

---

## 17. Explicit implementation authorization boundary

| Statement | Status |
| --- | --- |
| This preflight authorizes C2.2-S1 coding | **No** |
| Application / test / Prisma / SQL changes | **None** |
| Database writes / fixture creation | **None** |
| Privilege / RLS / AWS / Git / service lifecycle | **None** |
| Next step | Product Owner review → optional authorize Nest env config + fixture provisioning + S1 |

**Recommended first authorized steps (when PO approves):** (1) Nest env binding to `dcmp_c2_rbac` as `dcmp_app`, (2) fixture users/`user_roles`, (3) then C2.2-S1 permission resolution service implementation.

---

## Stop

Database readiness preflight complete. No implementation and no database writes occurred. Await Product Owner review.
