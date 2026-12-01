# Phase 2.2 Milestone C2.1 — Preflight and Migration Proposal

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Nature | **Read-only** technical preflight — proposal only |
| Prerequisite | C2.0 PASS (`doc/PHASE_2_2_MILESTONE_C2_0_DECISIONS_AND_CATALOGUE_ALIGNMENT_REPORT.md`) |
| Decisions | D1–D8 locked (`doc/PHASE_2_2_MILESTONE_C2_PRODUCT_OWNER_DECISIONS.md`) |
| Design target DB | `dcmp_c2_rbac` @ `127.0.0.1:55432` (PostgreSQL 16) — **not created** |
| Proposed migration | **S17** (NOT APPLIED; not written into `migrations/`) |
| Recommendation | **READY WITH LIMITATIONS** |

---

## 1. Executive summary

C2.1 can proceed as a staged SQL migration on a **new** isolated database after separate product-owner authorization. The schema already supports dual catalogues (`public.permissions` for customer keys; `platform_permissions` / `platform_roles` for platform). S09 currently grants full DML on both catalogues to `dcmp_platform_admin` and **no** `SELECT` on `public.permissions` to `dcmp_app` (fail-closed; matches B3).

**Unambiguous C2.1 core:**

1. Seed **41** `customer.*` keys into `public.permissions` (idempotent).
2. Seed **24** `platform.*` keys into `public.platform_permissions` (idempotent).
3. Seed **4** platform baseline roles into `platform_roles` and attach platform role↔permission rows.
4. `GRANT SELECT ON public.permissions TO dcmp_app` only (no INSERT/UPDATE/DELETE; no `platform_*` grants to `dcmp_app`).
5. Provide an **org-scoped bootstrap helper** for the **7** customer system roles (roles require `organization_id` — global customer role rows are impossible).

**Limitation (must resolve before or during apply authorization):** Matrix §10 role→permission bundles are **representative**, not an exhaustive key list. Exact `platform_role_permissions` / customer bootstrap mappings require PO confirmation of the proposed interpretation tables in §6. Do **not** invent keys; do not silently expand beyond the matrix.

No SECURITY DEFINER function is required for catalogue seed or the SELECT grant.

---

## 2. C2.0 prerequisite verification

| Check | Result |
| --- | --- |
| C2.0 report exists and recommends PASS | Yes |
| D1–D8 recorded | Yes |
| TS catalogue uses Matrix §7 dot keys | Yes — `packages/shared-types/src/permissions.ts` |
| Counts: 65 keys / 24 platform / 41 customer / 11 roles | Yes (C2.0 report §3) |
| Platform Auditor + Checklist Author present | Yes (`PLATFORM_AUDITOR`, `CHECKLIST_AUTHOR`) |
| Colon-notation keys removed from canonical catalogue | Yes |
| C2.1 DB/grant/seed **not** executed in C2.0 | Confirmed |
| Runtime guards / AuthService changes | Still absent (correct for C2.1 scope) |

---

## 3. Exact catalogue counts and source comparison

Source: `docs/DCMP_User_Roles_and_Permissions_Matrix_v1.0.docx` §7 + Appendix A, cross-checked against C2.0 `permissions.ts`.

### 3.1 Permissions (65)

| Bucket | Count | SQL target table | Namespace |
| --- | --- | --- | --- |
| Platform | 24 | `public.platform_permissions` | `platform.*` |
| Customer | 41 | `public.permissions` | `customer.*` |
| **Total** | **65** | Split by design | — |

**Do not** insert `platform.*` into `public.permissions`. Customer `role_permissions.permission_id` FKs to `permissions`; mixing platform keys into that table would enable customer roles to reference platform capabilities via ordinary FK joins (escalation risk).

### 3.2 Baseline roles (11)

| Bucket | Count | Codes (Appendix A) | SQL target |
| --- | --- | --- | --- |
| Platform | 4 | `PLATFORM_SUPER_ADMIN`, `PLATFORM_OPS_ADMIN`, `PLATFORM_SUPPORT`, `PLATFORM_AUDITOR` | `platform_roles.name` |
| Customer | 7 | `ORG_OWNER`, `ORG_ADMIN`, `ORG_MANAGER`, `ORG_SUPERVISOR`, `CHECKLIST_AUTHOR`, `EMPLOYEE`, `ORG_AUDITOR` | `roles.name` **per organization** |

### 3.3 Exact permission keys required in SQL seed

**`platform_permissions.key` (24):**  
`platform.dashboard.read`, `platform.organizations.read`, `platform.organizations.create`, `platform.organizations.update`, `platform.organizations.suspend`, `platform.admins.manage`, `platform.plans.manage`, `platform.licenses.read`, `platform.licenses.manage`, `platform.devices.read`, `platform.devices.manage`, `platform.releases.manage`, `platform.monitoring.read`, `platform.logs.read`, `platform.logs.error.read`, `platform.logs.infrastructure.read`, `platform.license.logs.read`, `platform.device.logs.read`, `platform.support.manage`, `platform.support.access.request`, `platform.support.access.approve`, `platform.audit.read`, `platform.audit.export`, `platform.security.manage`

**`permissions.key` (41):**  
`customer.dashboard.read`, `customer.settings.read`, `customer.settings.update`, `customer.locations.manage`, `customer.departments.manage`, `customer.assets.manage`, `customer.users.read`, `customer.users.invite`, `customer.users.update`, `customer.users.deactivate`, `customer.roles.read`, `customer.roles.manage`, `customer.checklists.read`, `customer.checklists.create`, `customer.checklists.update`, `customer.checklists.publish`, `customer.checklists.archive`, `customer.assignments.read`, `customer.assignments.create`, `customer.assignments.update`, `customer.assignments.cancel`, `customer.schedules.manage`, `customer.inspections.read`, `customer.inspections.execute`, `customer.inspections.submit`, `customer.inspections.review`, `customer.inspections.approve`, `customer.inspections.reject`, `customer.inspections.reopen`, `customer.inspection.evidence.read`, `customer.inspection.evidence.upload`, `customer.issues.read`, `customer.issues.manage`, `customer.issues.verify`, `customer.audit.read`, `customer.audit.export`, `customer.reports.read`, `customer.reports.export`, `customer.notifications.manage`, `customer.activity.read`, `customer.license.read`

Spelling and namespaces match C2.0 / Matrix §7. No invented keys.

---

## 4. Existing schema and privilege assessment

### 4.1 Table definitions (S01)

| Table | Keys / constraints | Owner |
| --- | --- | --- |
| `permissions` | `id` PK; `key` UNIQUE; optional `description` | `dcmp_migrator` |
| `platform_permissions` | `id` PK; `key` UNIQUE; optional `description` | `dcmp_migrator` |
| `platform_roles` | `id` PK; `name` UNIQUE | `dcmp_migrator` |
| `platform_role_permissions` | PK `(role_id, permission_id)` | `dcmp_migrator` |
| `roles` | UNIQUE `(organization_id, name)`; **requires** `organization_id` | `dcmp_migrator` |
| `role_permissions` | PK `(role_id, permission_id)`; FK to org-scoped role + `permissions` | `dcmp_migrator` |
| `user_roles` | UNIQUE `(organization_id, user_id, role_id)` | `dcmp_migrator` |

### 4.2 RLS (S08)

- Tenant FORCE RLS applies to `roles`, `role_permissions`, `user_roles` (and other tenant tables).
- **`permissions` and all `platform_*` catalogues are not in the S08 tenant policy list** — no RLS on global catalogues (intentional platform-global classification; ADR register).
- Consequence: `GRANT SELECT ON permissions TO dcmp_app` is sufficient for reads; RLS will not hide rows. Acceptable for a global customer permission catalogue.

### 4.3 Grants today (S09)

| Object | `dcmp_app` | `dcmp_platform_admin` |
| --- | --- | --- |
| `roles`, `role_permissions`, `user_roles` | SELECT/INSERT/UPDATE/DELETE | (via tenant path / not catalogue owner) |
| `permissions` | **None** | SELECT/INSERT/UPDATE/DELETE |
| `platform_*` catalogues | **None** | SELECT/INSERT/UPDATE/DELETE |

### 4.4 Existing seed conflict risk

| Source | Risk |
| --- | --- |
| Staged migrations S00–S16 | **No** production catalogue inserts |
| `seed_tenant_pairs.sql` (phase-2.1.19 tests) | Fake `perm.a` / `ROLE-A` — **not** part of migration runner; irrelevant to fresh `dcmp_c2_rbac` |
| Empty `permissions` on full-schema DBs | Idempotent insert is safe |

### 4.5 Is S17 appropriate?

**Yes.** Next sequential stage after S16. Content is additive seed + least-privilege SELECT grant + optional bootstrap function. No rewrite of S00–S16 required. Follow S16 convention: draft under `full-schema/proposals/` first; promote to `migrations/` only under apply authorization.

### 4.6 Rerun / idempotency

Use:

```sql
INSERT INTO public.permissions (key, description) VALUES (...)
ON CONFLICT (key) DO UPDATE SET description = EXCLUDED.description;
```

(and the same pattern for `platform_permissions` / `platform_roles` on `name` / `key`). Junction inserts: `ON CONFLICT DO NOTHING`. Safe to re-run within a failed-retry story **only if** the runner allows re-entry; today the ledger records a stage once — prefer transactional apply so partial failure rolls back entirely (see §8).

---

## 5. Proposed S17 SQL design (NOT APPLIED)

**Filename (proposed):** `S17_rbac_catalogue_seed_and_permissions_select_grant.sql`  
**Location when authorized:** `infrastructure/database-validation/full-schema/proposals/` → promote to `migrations/`  
**Status:** Design only — **file not created in this preflight** (avoids breaking the runner’s unexpected-file check before `EXPECTED_STAGES` is updated).

### 5.1 Suggested structure (conceptual)

1. `\set ON_ERROR_STOP on`
2. Optional hardening CHECKs (recommended):
   - `permissions.key ~ '^customer\.'`
   - `platform_permissions.key ~ '^platform\.'`
3. Idempotent insert of 41 customer keys → `permissions`
4. Idempotent insert of 24 platform keys → `platform_permissions`
5. Idempotent insert of 4 platform roles → `platform_roles`
6. Idempotent `platform_role_permissions` for approved platform bundles (§6)
7. `CREATE OR REPLACE FUNCTION` org bootstrap for 7 customer system roles + `role_permissions` (INVOKER; **not** SECURITY DEFINER unless later justified)
8. `GRANT SELECT ON public.permissions TO dcmp_app;`
9. Explicit comments: no grants on `platform_*` to `dcmp_app`; no INSERT/UPDATE/DELETE on `permissions` for `dcmp_app`

### 5.2 Grant design (D2)

```sql
GRANT SELECT ON public.permissions TO dcmp_app;
-- Do NOT: GRANT INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER
-- Do NOT: GRANT any privilege on platform_* to dcmp_app
```

`dcmp_platform_admin` already has full DML on catalogues via S09 — leave unchanged unless a future least-privilege pass is separately authorized.

### 5.3 Customer system roles: bootstrap helper (required)

Because `roles.organization_id` is NOT NULL, **customer baseline roles cannot be global seed rows**.

**Proposed approach:**

- Migration seeds only **global** catalogues + platform roles/mappings + a function such as:
  - `public.bootstrap_organization_system_roles(p_organization_id uuid)`
- Function (security):
  - `SECURITY INVOKER` (runs as caller)
  - Inserts the 7 Appendix A role names for that org if missing
  - Attaches customer permission bundles from §6
  - Callable by `dcmp_app` only inside a TrustedTenant transaction for **that** org (grant EXECUTE to `dcmp_app` after review), **or** callable only by migrator/platform provisioning in Phase 3 — **PO must choose**
- C2.1 validation DB: create one fixture org and invoke bootstrap once under migrator to prove mappings; do not mass-bootstrap protected DBs

**Security implications:**

| Choice | Implication |
| --- | --- |
| EXECUTE to `dcmp_app` | App can create system roles for current tenant — needed for self-serve org setup later; must be tenant-GUC gated and permission-gated in Nest (C2.3+) |
| EXECUTE only to migrator/platform | Safer for C2.1; org bootstrap stays provisioning-time — aligns with Phase 3 onboarding |
| SECURITY DEFINER | **Not required** for seed; avoid unless INVOKER cannot see catalogue under RLS (catalogue has no RLS) |

**Recommendation for C2.1:** implement function as INVOKER; **GRANT EXECUTE to `dcmp_migrator` only** initially; Nest call path deferred. Document re-grant to `dcmp_app` as a later PO decision.

---

## 6. Proposed seed strategy and role–permission mappings

### 6.1 Unambiguous: catalogue rows

Seed all 65 keys into the correct tables with Matrix §7 descriptions. No mapping ambiguity.

### 6.2 Ambiguity notice

Matrix §10 lists **representative** bundles. §4/§5 use A/S/O/R/C/— symbols without a machine-readable key matrix. Therefore every role→key list below is a **proposed interpretation** for PO approval — not an invention of new keys, but a selection among official keys.

**AMBIGUITY — requires PO confirmation before apply.**

### 6.3 Platform role mappings (proposed)

| Role code | Proposed `platform.*` keys | Notes / ambiguity |
| --- | --- | --- |
| `PLATFORM_SUPER_ADMIN` | **All 24** platform keys | §10: all `platform.*`; exceptional content still policy-gated (no separate content key exists) |
| `PLATFORM_OPS_ADMIN` | `platform.dashboard.read`, `platform.monitoring.read`, `platform.logs.read`, `platform.logs.error.read`, `platform.logs.infrastructure.read`, `platform.license.logs.read`, `platform.device.logs.read`, `platform.licenses.read`, `platform.devices.read`, `platform.devices.manage`, `platform.releases.manage`, `platform.support.manage`, `platform.audit.read` | §10 “selected” logs / “if delegated” releases — confirm include/exclude `platform.organizations.*`, plan/license **manage**, `platform.security.manage` (**proposed: exclude**) |
| `PLATFORM_SUPPORT` | `platform.dashboard.read`, `platform.support.manage`, `platform.support.access.request`, `platform.licenses.read`, `platform.devices.read`, `platform.license.logs.read`, `platform.device.logs.read`, `platform.logs.read`, `platform.logs.error.read`, `platform.monitoring.read` | No business-content keys in catalogue; **exclude** `platform.support.access.approve` unless PO wants agents to approve (matrix: approve is separate) |
| `PLATFORM_AUDITOR` | `platform.dashboard.read`, `platform.organizations.read`, `platform.licenses.read`, `platform.devices.read`, `platform.monitoring.read`, `platform.audit.read` | §10: export only if separately granted → **exclude** `platform.audit.export` by default |

### 6.4 Customer role mappings (proposed for bootstrap)

| Role code | Proposed `customer.*` keys | Notes / ambiguity |
| --- | --- | --- |
| `ORG_OWNER` | **All 41** customer keys | §10: all allowed `customer.*` in own org |
| `ORG_ADMIN` | All 41 **except** none initially, **or** same as Owner minus nothing commercial (no separate commercial keys) | §10 lists domains; nearly overlaps Owner — **confirm whether Admin = Owner catalogue** |
| `ORG_MANAGER` | `customer.dashboard.read`, `customer.settings.read`, `customer.locations.manage`, `customer.departments.manage`, `customer.assets.manage`, `customer.users.read`, `customer.users.invite`, `customer.users.update`, `customer.roles.read`, `customer.checklists.read`, `customer.assignments.read`, `customer.assignments.create`, `customer.assignments.update`, `customer.assignments.cancel`, `customer.schedules.manage`, `customer.inspections.read`, `customer.issues.read`, `customer.issues.manage`, `customer.audit.read`, `customer.reports.read`, `customer.reports.export`, `customer.notifications.manage`, `customer.activity.read`, `customer.license.read` | §5 marks many Manager cells as **S** (scope) or **C** — scope is runtime; **C** keys (`roles.manage`, checklist publish, approve) **excluded** by default |
| `ORG_SUPERVISOR` | `customer.dashboard.read`, `customer.assignments.read`, `customer.inspections.read`, `customer.inspections.review`, `customer.inspections.approve`, `customer.inspections.reject`, `customer.inspection.evidence.read`, `customer.issues.read`, `customer.issues.manage`, `customer.issues.verify`, `customer.audit.read`, `customer.reports.read`, `customer.notifications.manage`, `customer.activity.read` | Execute/submit own work may also be needed if supervisors inspect — **confirm** add execute/submit/upload |
| `CHECKLIST_AUTHOR` | `customer.checklists.read`, `customer.checklists.create`, `customer.checklists.update`, `customer.checklists.publish`, `customer.checklists.archive` | §10 clear; no automatic inspection access |
| `EMPLOYEE` | `customer.assignments.read`, `customer.inspections.execute`, `customer.inspections.submit`, `customer.inspection.evidence.upload`, `customer.inspection.evidence.read`, `customer.issues.read`, `customer.notifications.manage`, `customer.activity.read`, `customer.dashboard.read` | Own-record scope enforced later; include `customer.inspections.read`? **Proposed: yes for own history** |
| `ORG_AUDITOR` | `customer.dashboard.read`, `customer.inspections.read`, `customer.inspection.evidence.read`, `customer.audit.read`, `customer.reports.read`, `customer.activity.read`, `customer.license.read` | Export **excluded** unless PO grants `customer.reports.export` / `customer.audit.export` separately |

### 6.5 Hard rules (non-negotiable)

- No customer role receives any `platform.*` key (structurally impossible if platform keys are not in `permissions`).
- No `dcmp_app` access to `platform_*` tables.
- Custom org roles (future) still constrained to `customer.*` only (Nest + optional DB CHECK).

---

## 7. Proposed grant design (summary)

| Privilege | `dcmp_app` | Rationale |
| --- | --- | --- |
| `SELECT` on `public.permissions` | **Yes (proposed)** | D2; resolve customer permission keys |
| INSERT/UPDATE/DELETE/TRUNCATE on `permissions` | **No** | Catalogue owned by migrator/platform |
| Any privilege on `platform_*` | **No** | Platform boundary |
| EXECUTE bootstrap function | Migrator only (proposed) | Least privilege for C2.1 |

Verify post-apply that `dcmp_app` remains NOSUPERUSER, NOBYPASSRLS, non-owner (unchanged by SELECT grant).

---

## 8. Migration runner changes required (NOT DONE)

File: `infrastructure/database-validation/tools/apply-full-schema-migrations.mjs`

| Change | Purpose |
| --- | --- |
| Append `S17_….sql` to `EXPECTED_STAGES` | Discover + checksum + ordered apply |
| Add `dcmp_c2_rbac` to `ALLOWED_DATABASES` | Isolated target (D8) |
| Update header/success strings `S00–S16` → `S00–S17` | Operator clarity |
| Keep `--confirm-database` dual-arg requirement | Prevent mis-target |
| Keep refusal of `dcmp_validation` and non-allowlisted names | Protect prior DBs |

**Checksum:** runner hashes file contents into `dcmp_migration.schema_migrations`. Changing S17 after apply on a DB requires a new stage or controlled re-ledger — do not edit applied checksummed files casually.

**Rollback:** runner applies stages in a transaction per file pattern used historically; on failure, stop — do not improvise. Recovery = fix SQL, recreate **disposable** `dcmp_c2_rbac` if needed (never drop protected DBs). No dependency on editing S00–S16.

**Provisioning:** `--create-database` already exists on the runner for allowlisted names; after allowlisting `dcmp_c2_rbac`, create then apply S00–S17 with dual confirmation.

---

## 9. Isolated database creation and validation plan

### 9.1 Design target (not executed)

| Item | Value |
| --- | --- |
| Database | `dcmp_c2_rbac` |
| Host/port | `127.0.0.1:55432` |
| Version | PostgreSQL 16.x |
| Protected (must not modify) | `dcmp_validation`, `dcmp_full_schema_b2`, `dcmp_full_schema_validation`, `dcmp_b5_tenant_isolation`, `dcmp_c11_password_recovery` |

### 9.2 Apply sequence (when authorized)

1. Allowlist + EXPECTED_STAGES update.
2. Promote reviewed S17 from proposals → migrations.
3. `CREATE DATABASE dcmp_c2_rbac` (or runner `--create-database`).
4. Apply S00–S17 with `--database dcmp_c2_rbac --confirm-database dcmp_c2_rbac`.
5. Expect ledger **18** rows (S00–S17); all checksums match.
6. Run probes below as `dcmp_app` / `dcmp_platform_admin` / migrator as appropriate.
7. Bootstrap one fixture org; verify 7 roles + mappings.
8. Cleanup only fixture rows; **preserve** DB + ledger.

### 9.3 Validation probes (read-only descriptions — do not execute in this preflight)

```sql
-- Catalogue counts
SELECT count(*) FROM public.permissions;              -- expect 41
SELECT count(*) FROM public.platform_permissions;     -- expect 24
SELECT count(*) FROM public.platform_roles;           -- expect 4

-- Uniqueness / namespaces
SELECT key FROM public.permissions WHERE key !~ '^customer\.';           -- expect 0
SELECT key FROM public.platform_permissions WHERE key !~ '^platform\.'; -- expect 0
SELECT key, count(*) FROM public.permissions GROUP BY key HAVING count(*) > 1; -- expect 0

-- Exact key set vs expected (compare to C2.0 lists)

-- Idempotency: re-run seed statements in a txn / or re-apply logic offline; counts unchanged

-- Platform boundary: no platform key reachable from customer role_permissions
SELECT 1 FROM public.role_permissions rp
JOIN public.permissions p ON p.id = rp.permission_id
WHERE p.key LIKE 'platform.%';  -- expect 0 (structurally)

-- Grants as dcmp_app
SELECT has_table_privilege('dcmp_app', 'public.permissions', 'SELECT');  -- true
SELECT has_table_privilege('dcmp_app', 'public.permissions', 'INSERT');  -- false
SELECT has_table_privilege('dcmp_app', 'public.permissions', 'UPDATE');  -- false
SELECT has_table_privilege('dcmp_app', 'public.permissions', 'DELETE');  -- false
SELECT has_table_privilege('dcmp_app', 'public.platform_permissions', 'SELECT'); -- false
SELECT has_table_privilege('dcmp_app', 'public.platform_roles', 'SELECT');       -- false

-- Role attributes unchanged
SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = 'dcmp_app'; -- f,f

-- RLS still forced on roles / role_permissions / user_roles
SELECT relrowsecurity, relforcerowsecurity FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relname IN ('roles','role_permissions','user_roles');

-- Ledger
SELECT count(*) FROM dcmp_migration.schema_migrations; -- 18
-- file SHA-256 == ledger checksum for each S00–S17
```

---

## 10. Security review and risks

| Topic | Assessment |
| --- | --- |
| Least privilege | SELECT-only on `permissions` for `dcmp_app` is minimal for key resolution |
| Platform/customer boundary | Separate tables + no `platform_*` grants to app; CHECK constraints recommended |
| Seed integrity | Idempotent upserts; transactional stage apply; checksum ledger |
| Role escalation | Prevented structurally if platform keys stay out of `permissions`; Nest still required for delegation ceiling (C2.4) |
| Partial failure | Prefer single-transaction stage; failed apply leaves prior ledger stages intact |
| Migration identity | Apply as existing migrator/bootstrap path consistent with S00–S16; not as `dcmp_app` |
| `dcmp_app` flags | SELECT grant does not alter NOSUPERUSER / NOBYPASSRLS / non-ownership |
| SECURITY DEFINER | **Not necessary** for C2.1 seed or SELECT grant |
| Mapping ambiguity | Primary residual risk — wrong bundle = over/under privilege; PO must confirm §6 tables |
| Bootstrap EXECUTE | Prefer migrator-only until Phase 3 / guarded Nest path |

---

## 11. Files that would need modification in the implementation stage

| File / path | Change |
| --- | --- |
| `full-schema/proposals/S17_….sql` | New proposal SQL |
| `full-schema/migrations/S17_….sql` | Promote on apply auth |
| `tools/apply-full-schema-migrations.mjs` | EXPECTED_STAGES + ALLOWED_DATABASES + messages |
| Optional: C2.1 provision/cleanup/verify scripts | Mirror C11 pattern for `dcmp_c2_rbac` only |
| Docs: C2.1 application/validation report | After apply |
| **Not required for C2.1:** Prisma models, Nest, `shared-types` (already aligned), AuthService |

---

## 12. Exact operations requiring separate authorization

The following are **not** authorized by this preflight:

1. Creating `dcmp_c2_rbac` (or any DB).
2. Writing/promoting S17 into `migrations/`.
3. Updating the migration runner.
4. Applying any migration.
5. Granting `SELECT` on `permissions` (or any grant).
6. Seeding catalogue or role rows.
7. Creating bootstrap functions or EXECUTE grants.
8. Confirming §6 role→permission interpretation tables (PO product decision).
9. Starting C2.2+ (resolver, guards, APIs).
10. Touching protected databases.
11. Git stage/commit/push.
12. AWS/KMS/SES, CI, dependency changes.

---

## 13. Git status before and after

### Before / after this preflight

| Item | Value |
| --- | --- |
| Branch | `main` |
| HEAD | `32b6b1ae42f8cc16a9ec5e08c4cd50455e3478d9` (unchanged) |
| Dirty/untracked | Pre-existing tree preserved (~64 porcelain entries), including `packages/database/`, C1/C2.0 docs, S15/S16, shared-types C2.0 work |
| This task mutation | **Only** added `doc/PHASE_2_2_MILESTONE_C2_1_PREFLIGHT_AND_MIGRATION_PROPOSAL.md` |
| Git operations | None (no add/commit/push/reset/clean/stash) |
| DB / SQL / runner / app code | **Unchanged** |

---

## 14. Final recommendation

**READY WITH LIMITATIONS**

C2.1 is technically ready for a **separate** product-owner authorization to:

1. Allowlist and create `dcmp_c2_rbac`.
2. Author/review/promote S17 (catalogue seed + SELECT grant + platform roles + org bootstrap helper).
3. Update the runner to S00–S17.
4. Apply and validate on `dcmp_c2_rbac` only.

**Limitation that must be addressed in that authorization (or an addendum):** explicit acceptance or revision of the **proposed** role→permission mapping tables in §6 (Matrix §10 is not a complete key matrix).

Optional split under one PO apply prompt:

- **C2.1a:** seed 65 keys into correct tables + `GRANT SELECT` + empty platform roles (names only).
- **C2.1b:** attach role↔permission rows after mapping sign-off.

**Stop.** Do not implement C2.1 automatically.
