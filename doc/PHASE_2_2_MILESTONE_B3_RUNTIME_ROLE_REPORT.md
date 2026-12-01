# Phase 2.2 Milestone B — B3 Completion Report

**Runtime database role verification and least-privilege validation (`dcmp_app`)**  
**Date:** 2026-11-23  
**Branch:** `main` @ `32b6b1ae42f8cc16a9ec5e08c4cd50455e3478d9`  
**Scope:** B3 only (no B1 / B4 / B5)  
**Result:** **PASS WITH LIMITATIONS**

---

## 1. Executive summary

On `dcmp_full_schema_b2` (PostgreSQL 16.10, `127.0.0.1:55432`), live inspection confirms `dcmp_app` is a least-privilege login role suitable as the intended application runtime database identity:

- `NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`, `NOREPLICATION`, `NOBYPASSRLS`, `LOGIN`, `NOINHERIT`
- No membership in elevated roles
- Owns no tables/schemas
- Cannot create objects in `public`, cannot access `dcmp_migration` / ledger
- Tenant tables with `organization_id` and tenant-root `organizations` have **RLS + FORCE RLS**
- Direct authentication as `dcmp_app` succeeds (local validation trust); `current_user` = `session_user` = `dcmp_app`

**Limitations (not counted as configuration failures):**

1. Cross-tenant data isolation is **not proven** with real rows — the B2 DB has no seed organizations; B3 did not invent tenant IDs or mutate data.
2. Global catalog tables (`permissions`, `license_plans`, platform_* catalogs, etc.) intentionally lack `dcmp_app` DML; whether runtime needs read access is a product-owner decision for B4+.
3. `security_events` has SELECT policies for `dcmp_app` but **no GRANT SELECT** — policies are inert without grants (fail-closed; audit path uses `dcmp_audit_writer`).
4. Historical S00 embeds local validation role passwords; production must use secret-managed credentials (already noted in B preflight). No password printed or rotated in B3.

No role/grant/ownership/RLS mutations were performed. No AWS / Nest / Prisma / auth / migration-file changes. No commit or push.

---

## 2. Scope and safety boundaries

| Boundary | Status |
|----------|--------|
| Target DB only `dcmp_full_schema_b2` | Observed |
| `dcmp_validation` untouched | Confirmed (9 public tables) |
| `dcmp_full_schema_validation` not used/modified | Confirmed |
| No DROP/TRUNCATE/role mutation/password reset | Confirmed |
| No AWS / production connections | Confirmed |
| No NestJS / Prisma / `packages/database/` changes | Confirmed |
| No S00–S14 or migration runner changes | Confirmed |
| No git add/commit/push/reset/clean/stash | Confirmed |

---

## 3. Environment and target database evidence

| Item | Value |
|------|-------|
| PostgreSQL | 16.10 |
| Host / port | `127.0.0.1` / `55432` |
| Target database | `dcmp_full_schema_b2` |
| B2 ledger rows | 15 (`dcmp_migration.schema_migrations`) |
| Inspector role (metadata queries) | `dcmp_val_super` |
| Runtime role under test | `dcmp_app` (direct login) |
| Auth DB | `dcmp_validation` — 9 public tables, unchanged |

```text
current_database() = dcmp_full_schema_b2
ledger count       = 15
```

---

## 4. Role security matrix

Live `pg_roles` (not assumed from SQL alone):

| Role | SUPERUSER | CREATEDB | CREATEROLE | REPLICATION | BYPASSRLS | LOGIN | INHERIT | Conn limit |
|------|-----------|----------|------------|-------------|-----------|-------|---------|------------|
| `dcmp_app` | f | f | f | f | f | t | f | -1 |
| `dcmp_migrator` | f | f | f | f | f | t | f | -1 |
| `dcmp_platform_admin` | f | f | f | f | f | t | f | -1 |
| `dcmp_audit_writer` | f | f | f | f | f | t | f | -1 |
| `dcmp_cleanup` | f | f | f | f | f | t | f | -1 |
| `dcmp_sec_definer` | f | f | f | f | f | f | f | -1 |
| `dcmp_val_super` | t | t | t | t | t | t | t | -1 |

**Memberships:** none among `dcmp_*` roles (`pg_auth_members` empty for these relationships).

**`dcmp_app` is not a member of** `dcmp_val_super`, `dcmp_migrator`, `dcmp_platform_admin`, or any other role.

**Role settings (`pg_db_role_setting`):** none for `dcmp_*` roles.

S00 SQL definitions match live attributes for `dcmp_app` (least-privilege flags).

---

## 5. Ownership and membership analysis

| Object class | Owner | Notes |
|--------------|-------|-------|
| Database `dcmp_full_schema_b2` | `dcmp_val_super` | Expected for validation DB |
| Schema `public` | `pg_database_owner` | `dcmp_app` has USAGE only (no CREATE) |
| Schema `dcmp_security` | `dcmp_sec_definer` | `dcmp_app` has USAGE |
| Schema `dcmp_migration` | `dcmp_val_super` | `dcmp_app` has **no** USAGE |
| 63 public tables | `dcmp_migrator` | Historical migrations `ALTER … OWNER TO dcmp_migrator` |
| `dcmp_security.*` tables | `dcmp_sec_definer` | Definer-only data |
| Sequences | none in public | N/A |
| Functions | mix of `dcmp_val_super`, `dcmp_sec_definer`, `dcmp_migrator` | Login helpers owned by `dcmp_sec_definer` |

**Critical:** `dcmp_app` owns **zero** relations → no table-owner RLS bypass path. Tenant tables use **FORCE RLS**, so even `dcmp_migrator` (owner) cannot bypass RLS without `BYPASSRLS` (which it lacks).

---

## 6. Database / schema / table / function permission analysis

### Database / schema

| Privilege check (`dcmp_app`) | Result |
|------------------------------|--------|
| CONNECT | true |
| CREATE on database | false |
| TEMP | true |
| USAGE on `public` | true |
| CREATE on `public` | false |
| USAGE on `dcmp_security` | true |
| CREATE on `dcmp_security` | false |
| USAGE / CREATE on `dcmp_migration` | false / false |

Direct probes as `dcmp_app`:

- `CREATE TABLE public…` → **denied**
- `INSERT INTO dcmp_migration.schema_migrations…` → **denied** (schema USAGE)

### Table grants (`dcmp_app`)

| Privilege | Count (public) |
|-----------|----------------|
| SELECT | 52 |
| INSERT | 51 |
| UPDATE | 51 |
| DELETE | 51 |

**`organizations` (special):** SELECT + column-limited UPDATE (`display_name`, `timezone`, `locale`, `updated_at`) only. INSERT/DELETE denied. Aligns with ADR-029 lifecycle restrictions.

### Tables with **no** `dcmp_app` SELECT (by design or decision)

| Table | Classification |
|-------|----------------|
| `platform_admins`, `platform_roles`, `platform_permissions`, `platform_admin_role_assignments`, `platform_role_permissions` | **Not required** for tenant app role (platform admin path) |
| `platform_admin_audit_logs` | **Not required** |
| `application_releases`, `license_plans`, `license_plan_entitlements` | **Requires product-owner decision** — may be needed for entitlement checks |
| `permissions` (global catalog) | **Requires product-owner decision** — RBAC catalog reads |
| `security_events` | **Not required** via table DML for `dcmp_app` today; audit writer inserts. Policies exist without GRANT (inert). |

### Functions executable by `dcmp_app`

Intended SECURITY DEFINER helpers (EXECUTE granted):

- `dcmp_security.count_users_for_login`
- `dcmp_security.lookup_user_for_login` (overloads)
- `dcmp_security.lookup_user_by_id`
- `dcmp_security.lookup_token_by_hash`
- `public.invalidate_refresh_idempotency`

Also executable: `pgcrypto` / extension helpers and trigger functions typically granted to `PUBLIC`. Treat as **acceptable for local validation**; production should confirm extension ACLs.

### Migration privilege separation

| Role | `public` CREATE | Ledger INSERT | Intended use |
|------|-----------------|---------------|--------------|
| `dcmp_app` | no | no | Runtime |
| `dcmp_migrator` | yes | yes | Migration / schema owner |
| `dcmp_val_super` | elevated | owner | Validation bootstrap only |

---

## 7. RLS and FORCE RLS coverage

### Tenant-owned tables (`organization_id` present)

All such public tables: **RLS enabled + FORCE RLS enabled**. Dual-tier policies for `dcmp_app`:

- Permissive `FOR ALL` (or split sel/ins/upd for `refresh_idempotency_records`)
- Restrictive `FOR ALL` binding `organization_id` to `current_setting('app.current_organization_id', true)::uuid`

### Tenant root

`organizations`: RLS + FORCE RLS; restrictive policies bind `id` to the same GUC. No `organization_id` column (expected).

### Counts (live)

| Metric | Value |
|--------|-------|
| Public tables with RLS+FORCE | 54 |
| Restrictive policies for `dcmp_app` | 54 |
| Total policies mentioning `dcmp_app` | 110 |

### Global tables without RLS (expected catalog)

`application_releases`, `license_plans`, `license_plan_entitlements`, `permissions`, `platform_admins`, `platform_roles`, `platform_permissions`, `platform_admin_role_assignments`, `platform_role_permissions` — no tenant RLS; `dcmp_app` also lacks grants (fail-closed).

### SECURITY DEFINER path

`dcmp_security.*` tables: FORCE RLS; policies only for `dcmp_sec_definer`. Login helpers owned by `dcmp_sec_definer` with EXECUTE to `dcmp_app`.

### Critical bypass checks

| Check | Result |
|-------|--------|
| `dcmp_app` SUPERUSER | false |
| `dcmp_app` BYPASSRLS | false |
| Owns protected tables | no |
| Inherits bypass via membership | no |
| Intended runtime identity | `dcmp_app` (not `dcmp_val_super` / `dcmp_migrator`) |

**Distinction:** RLS configuration inspection = **PASS**. Cross-tenant access testing with real multi-org data = **NOT PROVEN** (empty dataset; B3 forbids inventing orgs / mutating business rows).

---

## 8. Migration privilege separation

Confirmed:

- `dcmp_app` cannot run schema migrations (no CREATE on `public` / database).
- `dcmp_app` cannot alter the migration ledger (no schema USAGE; no table privileges).
- `dcmp_migrator` remains separate (CREATE on `public`, ledger SELECT/INSERT).
- Elevated bootstrap role remains validation/migration concern only.

Migration runner and ledger design were **not** modified in B3.

---

## 9. Direct connection test results

| Step | Result |
|------|--------|
| Authenticate as `dcmp_app` (not `SET ROLE` / not `SET SESSION AUTHORIZATION`) | **PASS** (local validation trust auth) |
| `current_user` / `session_user` | `dcmp_app` / `dcmp_app` |
| `current_database()` | `dcmp_full_schema_b2` |
| Server version | 16.10 |
| Role attributes via `pg_roles` as self | least-privilege confirmed |
| `app.current_organization_id` | unset (empty) — no invented org |
| `SELECT count(*) FROM organizations/users` | 0 / 0 (empty + RLS fail-closed without GUC) |
| CREATE TABLE probe | denied |
| Ledger INSERT probe | denied |

**Not run:** tenant-scoped read with a real organization GUC (no safe pre-existing test org in this DB). Classified **NOT APPLICABLE / NOT RUN** for B3 — defer multi-tenant behavioral proof to B4/B5 with seeded fixtures.

Credentials: local validation uses trust authentication for the PG 16 harness; historical S00 password strings were not printed, logged, committed, or rotated.

---

## 10. Connection pooling and tenant GUC safety review (B4 prep)

Requirements for future Prisma/Nest integration (documentation only):

1. Runtime connections must authenticate **directly as `dcmp_app`**.
2. Tenant GUC must be **transaction-scoped**: `set_config('app.current_organization_id', <uuid>, true)` or `SET LOCAL`.
3. GUC setup and tenant queries must share the **same transaction and connection**.
4. Tenant context must not leak across pooled connections/requests.
5. Rollback / release must not leave session-level tenant context.
6. Runtime role must not gain BYPASSRLS / ownership bypass.
7. Prisma interactive transaction (or equivalent) must use one client for GUC + queries.

**Note:** Phase 2.1 auth path historically used `SET SESSION AUTHORIZATION dcmp_app` after connecting as validation superuser. That is **not** the production-like model for B4; prefer direct `dcmp_app` `DATABASE_URL`.

---

## 11. Validation scripts and test evidence

### Script created

`infrastructure/database-validation/tools/verify-dcmp-app-runtime-role.mjs`

- Read-only
- Requires `--database` / `--confirm-database` = `dcmp_full_schema_b2`
- Rejects other databases
- Never prints secrets
- Non-zero exit on FAIL; exit 2 on BLOCKED

### Command

```text
node infrastructure/database-validation/tools/verify-dcmp-app-runtime-role.mjs \
  --database dcmp_full_schema_b2 --confirm-database dcmp_full_schema_b2
```

### Results (actual)

| Assertion | Status |
|-----------|--------|
| Target DB identity + B2 ledger (15) | **PASS** |
| 1. `dcmp_app` exists | **PASS** |
| 2. Least-privilege attributes | **PASS** |
| 3. No elevated membership | **PASS** |
| 5. Owns no relations | **PASS** |
| 6. Tenant `organization_id` tables RLS+FORCE | **PASS** |
| 6b. `organizations` RLS+FORCE | **PASS** |
| 7. No migration CREATE privileges | **PASS** |
| 8. No ledger privileges | **PASS** |
| 9. Runtime SELECT grants present | **PASS** (52) |
| 9b. `organizations` INSERT/DELETE denied | **PASS** |
| 10. Direct login as `dcmp_app` | **PASS** |
| 10b. Tenant GUC unset by default | **PASS** |
| 10c. Cannot CREATE TABLE | **PASS** |
| 10d. Cannot write ledger | **PASS** |

**Summary: 15/15 PASS** (0 FAIL, 0 BLOCKED)

---

## 12. Findings by severity

### High

None observed for `dcmp_app` least-privilege / RLS bypass posture on `dcmp_full_schema_b2`.

### Medium

1. **Global catalog read grants for runtime** — `permissions`, `license_plans`, `license_plan_entitlements`, `application_releases` have no `dcmp_app` SELECT. If product APIs need them under the app role, grants require PO approval (not a bypass risk; fail-closed).
2. **Cross-tenant behavioral proof deferred** — configuration verified; multi-org data tests not executed in B3.

### Low

1. **`security_events` policies for `dcmp_app` without GRANT** — dead policy / documentation mismatch; currently fail-closed.
2. **`pgcrypto` PUBLIC EXECUTE** — common extension default; confirm production ACL posture later.
3. **S00 local validation passwords in SQL** — pre-existing; production must not reuse (out of B3 mutation scope).

### Informational

- Table ownership by `dcmp_migrator` + FORCE RLS is consistent with migration-authoritative design.
- Nest `SET SESSION AUTHORIZATION` remains a B4 integration concern, not a SQL-role defect.

---

## 13. Required changes

**No mandatory role mutations for B3 completion.**

Optional (PO decision only — **not executed**):

### A. If runtime must read global license/permission catalogs as `dcmp_app`

```sql
-- PROPOSAL ONLY — do not execute without product-owner approval
-- Database: dcmp_full_schema_b2 (validation) / future env equivalent
-- Reversible: REVOKE SELECT ... FROM dcmp_app;

GRANT SELECT ON public.permissions TO dcmp_app;
GRANT SELECT ON public.license_plans TO dcmp_app;
GRANT SELECT ON public.license_plan_entitlements TO dcmp_app;
GRANT SELECT ON public.application_releases TO dcmp_app;
```

**Why:** enable entitlement/RBAC catalog reads without platform-admin role.  
**Security:** read-only global catalogs; no RLS on these tables — ensure application authorization still scopes usage.  
**Affects:** four public catalog tables.  
**Does not grant:** INSERT/UPDATE/DELETE, migration, or BYPASSRLS.

### B. If `security_events` SELECT policies for `dcmp_app` are intentional

```sql
-- PROPOSAL ONLY — do not execute without product-owner approval
GRANT SELECT ON public.security_events TO dcmp_app;
```

Otherwise, consider removing unused policies in a future migration (out of B3; would touch historical/policy SQL — requires separate approval).

### C. Production credential hygiene (ops, not B3 SQL)

Replace validation passwords for `dcmp_app` (and siblings) with secret-managed credentials. **Do not** embed in repo or this report.

---

## 14. Exact SQL proposals for mutations

See §13. **None executed.** Stopped for approval if any grant is desired.

---

## 15. B4 readiness checklist

- [ ] `DATABASE_URL` / Prisma datasource authenticates **directly as `dcmp_app`** (not superuser + `SET SESSION AUTHORIZATION`).
- [ ] Secret-managed password for `dcmp_app` (no S00 validation password in prod).
- [ ] Interactive transaction (or equivalent) sets `app.current_organization_id` with `is_local=true` before tenant queries.
- [ ] Same Prisma/transaction client used for GUC + queries.
- [ ] Pooling mode compatible with transaction-local GUC (no session leak).
- [ ] Integration tests: missing GUC → zero tenant rows; wrong org → deny; GUC does not leak across requests.
- [ ] Decide PO grants for global catalogs (§13A) before relying on them in repositories.
- [ ] Do not connect Prisma as `dcmp_migrator` or `dcmp_val_super` for app traffic.
- [ ] Keep `packages/database` schema synchronized with staged SQL (ADR-034) — B1/B4 coordination.

---

## 16. Limitations and unverified claims

| Claim | Status |
|-------|--------|
| `dcmp_app` least-privilege attributes | **Verified** |
| No RLS bypass via ownership/membership/BYPASSRLS | **Verified** (configuration) |
| Tenant RLS+FORCE coverage for `organization_id` tables | **Verified** |
| Migration / ledger separation | **Verified** |
| Direct `dcmp_app` login | **Verified** (local trust) |
| Cross-tenant isolation with real multi-org data | **Not verified** |
| Nest/Prisma runtime wiring | **Not implemented** (out of scope) |
| Production credential posture | **Not verified** |
| Global catalog runtime read requirements | **PO decision pending** |

Do **not** interpret this report as proof that NestJS tenant isolation is complete.

---

## 17. Final milestone recommendation

**Recommend B3 as complete: PASS WITH LIMITATIONS.**

`dcmp_app` on `dcmp_full_schema_b2` is correctly configured as a least-privilege runtime identity separate from migrator/bootstrap roles, with FORCE RLS on tenant tables and no migration/ledger privileges. Remaining work is integration (B4), optional catalog grants (PO), and multi-org behavioral tests — not remediation of a broken runtime role.

**Do not begin B1, B4, or B5 without explicit product-owner authorization.**

---

## Appendix A — Files created by B3

| Path | Purpose |
|------|---------|
| `infrastructure/database-validation/tools/verify-dcmp-app-runtime-role.mjs` | Read-only verification script |
| `doc/PHASE_2_2_MILESTONE_B3_RUNTIME_ROLE_REPORT.md` | This report |

## Appendix B — Git working tree

### Initial (B3 start)

```text
 M doc/ARCHITECTURE_GAPS_AND_OPEN_DECISIONS.md
 M doc/PHASE_2_1_1_ARCHITECTURAL_DECISION_REGISTER.md
?? doc/DCMP_COMPLETE_PROJECT_PROGRESS_AUDIT.md
?? doc/PHASE_2_2_MILESTONE_A_COMPLETION_REPORT.md
?? doc/PHASE_2_2_MILESTONE_B2_MIGRATION_LEDGER_REPORT.md
?? doc/PHASE_2_2_MILESTONE_B_PREFLIGHT_REPORT.md
?? doc/PHASE_2_2_READINESS_AND_IMPLEMENTATION_PLAN.md
?? doc/adr/
?? infrastructure/database-validation/full-schema/bootstrap/
?? infrastructure/database-validation/tools/
?? packages/database/
```

HEAD: `32b6b1ae42f8cc16a9ec5e08c4cd50455e3478d9` on `main`  
`packages/database/`: present, untracked

### Final (B3 end)

Same as initial, plus:

```text
?? doc/PHASE_2_2_MILESTONE_B3_RUNTIME_ROLE_REPORT.md
```

and the new verify script under the already-untracked `infrastructure/database-validation/tools/` directory.

No commit or push performed.
