# Phase 2.2 Milestone C2.1b — Implementation Execution Plan

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Purpose | Read-only plan for seeding approved role→permission mappings |
| Authoritative mapping | `doc/PHASE_2_2_MILESTONE_C2_1B_FINAL_MAPPING_LOCK.md` (216 Yes grants) |
| Locked decisions | D-C21B-01…17 (do not reinterpret) |
| Implementation | **Not performed / not authorized by this document** |
| Plan readiness | **READY** for separate Product Owner execution authorization |

---

## 0. Explicit non-implementation statement

This document is planning and verification only.

- No SQL migrations, bootstrap scripts, Prisma, runner, verifier, Nest, or shared-types files were created or modified (except this plan document).
- No role-permission rows were inserted.
- No grants, migrations, AWS/KMS, or Git write operations were performed.
- Protected databases were inspected read-only for ledger counts only.

---

## 1. Verified current baseline

### 1.1 Live read-only inspection — `dcmp_c2_rbac` (2026-11-24)

| Check | Expected | Verified |
| --- | --- | --- |
| Database | `dcmp_c2_rbac` | Present on `127.0.0.1:55432` |
| Ledger rows | 18 (S00–S17) | **18** |
| Ledger stages | S00…S17 filenames | **Match** runner `EXPECTED_STAGES` |
| `public.permissions` | 41 `customer.*` | **41**; non-`customer.*` = **0** |
| `public.platform_permissions` | 24 `platform.*` | **24**; non-`platform.*` = **0** |
| `public.platform_roles` | 4 Appendix A codes | **4** (`PLATFORM_AUDITOR`, `PLATFORM_OPS_ADMIN`, `PLATFORM_SUPER_ADMIN`, `PLATFORM_SUPPORT`) |
| `public.platform_role_permissions` | 0 | **0** |
| `public.roles` | 0 (pre-bootstrap) | **0** |
| `public.role_permissions` | 0 | **0** |
| `roles.organization_id` nullable | NO | **NO** |
| FORCE RLS on `roles` / `role_permissions` | true,true | **true,true** |
| `dcmp_app` SELECT on `permissions` | true | **true** |
| `dcmp_app` INSERT/UPDATE/DELETE on `permissions` | false | **false** |
| `dcmp_app` SELECT on `platform_permissions` / `platform_roles` | false | **false** |
| `dcmp_app` INSERT on `platform_role_permissions` | false | **false** |
| `dcmp_app` rolsuper / rolbypassrls | false,false | **false,false** |

### 1.2 Privilege note (important for design)

| Object | `dcmp_app` | Implication |
| --- | --- | --- |
| `permissions` | SELECT only | Catalogue resolution only — keep |
| `platform_*` RBAC tables | No SELECT/INSERT observed for mappings | Platform boundary intact — keep |
| `roles` / `role_permissions` | SELECT + INSERT + UPDATE + DELETE | Already granted for tenant custom-role workflows under FORCE RLS; **do not expand**; **do not use `dcmp_app` for C2.1b baseline seed** |

### 1.3 Protected databases (read-only ledger)

| Database | Ledger count | Status |
| --- | --- | --- |
| `dcmp_full_schema_b2` | 15 | Unchanged; do not modify |
| `dcmp_b5_tenant_isolation` | 15 | Unchanged; do not modify |
| `dcmp_c11_password_recovery` | 17 | Unchanged; do not modify |
| `dcmp_c2_rbac` | 18 | Isolated C2 target only |

### 1.4 Approved mapping totals (authoritative lock)

| Scope | Count |
| --- | --- |
| Platform Yes grants | **55** |
| Customer Yes grants (one complete org baseline) | **161** |
| Overall Yes for one complete baseline set | **216** |
| Cross-namespace grants | **0** |
| Baseline roles | **11** (4 platform + 7 customer) |
| Permission keys | **65** |

Per-role Yes counts (locked): SA 24 · Ops 14 · Support 11 · Plat. Auditor 6 · Owner 41 · Admin 38 · Manager 29 · Supervisor 24 · Author 6 · Employee 13 · Org Auditor 10.

### 1.5 Schema facts used by the plan

| Object | Constraint / shape |
| --- | --- |
| `platform_role_permissions` | PK `(role_id, permission_id)`; FK → `platform_roles`, `platform_permissions` |
| `roles` | UNIQUE `(organization_id, name)`; `organization_id` NOT NULL |
| `role_permissions` | PK `(role_id, permission_id)`; includes `organization_id`; FK `(organization_id, role_id)` → `roles` |
| Customer permissions FK | `role_permissions.permission_id` → `permissions` only (cannot reference platform keys) |

---

## 2. Proposed implementation architecture

### 2.1 Split: global platform seed vs org-scoped customer bootstrap

| Concern | Mechanism | Why |
| --- | --- | --- |
| Platform mappings (55) | New staged migration **S18** on allowlisted DBs | Global, deterministic, checksum-ledgered; roles already exist from S17 |
| Customer baseline roles + mappings (161/org) | Controlled **bootstrap function** + migrator-only invoke | `organization_id` NOT NULL; cannot global-seed customer roles |
| Fixture proof | Disposable org(s) on `dcmp_c2_rbac` only | Prove counts/idempotency without touching protected DBs |
| Runtime Nest bootstrap | **Out of C2.1b scope** | Deferred; migrator-only EXECUTE initially |

### 2.2 Authoritative sources

| Artifact | Authority |
| --- | --- |
| Which keys per role | `PHASE_2_2_MILESTONE_C2_1B_FINAL_MAPPING_LOCK.md` |
| Decision rationale | Decision register D-C21B-01…17 |
| Key/role codes | Matrix §7 / Appendix A; `packages/shared-types/src/permissions.ts` |
| Apply order / allowlist | `apply-full-schema-migrations.mjs` (update only when authorized) |

### 2.3 High-level components (proposed; not created)

1. `full-schema/proposals/S18_….sql` → promote to `migrations/` on apply auth  
2. Runner patch: append S18 to `EXPECTED_STAGES` (ledger becomes 19)  
3. Optional: `tools/verify-c21b-mappings.mjs` (read + controlled fixture lifecycle on `dcmp_c2_rbac` only)  
4. Optional: `tools/bootstrap-c21b-org-fixture.mjs` wrapping migrator call to bootstrap function  

Do **not** implement these in this planning task.

---

## 3. Platform mapping seed design

### 3.1 Scope

Insert exactly the **55** locked `platform_role_permissions` rows for the four existing `platform_roles`.

Do **not** re-seed catalogues or platform role names (already done in S17).

### 3.2 Insert pattern (proposed)

```sql
-- Pseudocode pattern only — not an executable migration
INSERT INTO public.platform_role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.platform_roles r
JOIN public.platform_permissions p ON p.key = <locked_key>
WHERE r.name = <locked_role_code>
ON CONFLICT (role_id, permission_id) DO NOTHING;
```

Bundle as explicit VALUES of `(role_name, permission_key)` derived **only** from the final lock matrix (55 pairs). Prefer a single statement or a CTE of pairs for auditability.

### 3.3 Validation gates inside the migration (pre-insert asserts)

Before inserts, fail the stage if any of the following fail:

1. `count(*) FROM platform_roles` = 4 and names match Appendix A exactly.  
2. `count(*) FROM platform_permissions` = 24.  
3. Every key in the 55-pair list exists in `platform_permissions`.  
4. Every role code in the 55-pair list exists in `platform_roles`.  
5. No pair uses a `customer.*` key (structurally impossible via FK; still assert keys `LIKE 'platform.%'`).  
6. Optional pre-condition: `platform_role_permissions` count = 0 on first apply (or accept ≥0 with idempotent upsert).

### 3.4 Idempotency and duplicates

| Mechanism | Effect |
| --- | --- |
| PK `(role_id, permission_id)` | Duplicate insert fails or is absorbed by `ON CONFLICT DO NOTHING` |
| Rerun S18 on already-applied DB | Runner ledger prevents re-apply of same stage; offline re-exec of INSERT statements must leave count = 55 |
| Proof | After seed: count = 55; re-run INSERT block in a transaction/`DO` block; count still 55; no new rows |

### 3.5 Transaction boundaries and failure handling

| Rule | Detail |
| --- | --- |
| Stage transaction | Follow existing runner pattern: one migration file, fail → abort stage |
| Partial failure | No commit of partial 55 if asserts fail mid-script — keep asserts first, then inserts |
| Rollback | Failed apply leaves prior ledger (S00–S17) intact; disposable DB may be recreated; **never** drop protected DBs |
| Correction after bad apply | New stage preferred over editing applied S18 checksummed file |

### 3.6 Expected post-seed platform state

| Metric | Value |
| --- | --- |
| `platform_role_permissions` | **55** |
| Per-role counts | 24 / 14 / 11 / 6 |
| Cross-namespace | Impossible via FK to `platform_permissions` |

---

## 4. Customer role bootstrap design

### 4.1 Why bootstrap is required

`roles.organization_id` is **NOT NULL**. Customer baseline roles cannot be inserted as global rows. Each organization needs its own seven roles and 161 mappings.

### 4.2 Proposed function

**Name (proposed):** `public.bootstrap_organization_system_roles(p_organization_id uuid)`

| Property | Recommendation |
| --- | --- |
| Security | `SECURITY INVOKER` (no DEFINER) |
| Owner | `dcmp_migrator` |
| EXECUTE grant (C2.1b) | **`dcmp_migrator` only** (and optionally `dcmp_platform_admin` if needed for ops); **not** `dcmp_app` yet |
| Input validation | Org must exist; reject NULL |
| Transaction | Caller wraps in a single transaction; function itself uses one transactional unit |

### 4.3 Algorithm (per organization)

1. **Validate** `organizations.id = p_organization_id` exists; else raise.  
2. **For each** of the 7 locked role codes in Appendix A order:  
   - `INSERT INTO roles (organization_id, name, description) … ON CONFLICT (organization_id, name) DO NOTHING`  
   - Capture role id via `SELECT id FROM roles WHERE organization_id = … AND name = …`.  
3. **For each** locked customer Yes pair for that role:  
   - Resolve `permissions.id` by key (`customer.*` only).  
   - `INSERT INTO role_permissions (organization_id, role_id, permission_id) … ON CONFLICT (role_id, permission_id) DO NOTHING`.  
4. **Post-conditions** (raise if fail):  
   - Exactly 7 baseline role names present for org.  
   - Exactly **161** `role_permissions` rows for those 7 roles.  
   - Per-role counts match lock (41/38/29/24/6/13/10).  
   - Zero permission keys not in the lock for those baseline roles (optional strict mode).

### 4.4 Idempotency and partial completion

| Scenario | Behavior |
| --- | --- |
| First call | Creates 7 roles + 161 mappings |
| Second call | Roles conflict-noop; mappings conflict-noop; post-condition still 161 |
| Roles exist, mappings missing | Inserts only missing mappings; completes to 161 |
| Abort mid-function | Outer transaction rolls back; no partial commit if caller uses single txn |
| Custom roles present | Untouched (different `name` values); UNIQUE `(organization_id, name)` protects baseline names |

### 4.5 Custom role protection

- Bootstrap only upserts the **seven exact Appendix A names**.  
- Never DELETE/UPDATE arbitrary roles.  
- Never remove mappings from non-baseline roles.  
- Optional: refuse to attach baseline mappings to a role whose name matches baseline but was manually altered outside process (out of scope unless PO requires).

### 4.6 Multi-organization counting

| Metric | Formula |
| --- | --- |
| Platform mappings (global) | Always **55** |
| Customer mappings | **161 × N** where N = orgs with complete baseline bootstrap |
| Total mapping rows in DB | **55 + 161×N** |
| Verifier for “complete baseline set” | For a given `organization_id`, customer Yes = **161**; do not expect global customer count = 161 after multiple orgs |

### 4.7 Fixture strategy on `dcmp_c2_rbac`

1. Create org A (and optionally org B) as disposable fixtures.  
2. Call bootstrap for A (and B).  
3. Assert 161 for A; 161 for B; total customer mappings 322 if both complete.  
4. Re-call bootstrap; counts unchanged.  
5. Cleanup fixture orgs/roles/mappings only; preserve ledger and catalogues.

---

## 5. Database privilege model

### 5.1 Who executes mapping inserts

| Operation | Role |
| --- | --- |
| S18 platform seed | Migration runner identity (**`dcmp_migrator`**) |
| Customer bootstrap function body | Invoker = **`dcmp_migrator`** (C2.1b) |
| Nest/`dcmp_app` baseline bootstrap | **Not authorized** in C2.1b |

### 5.2 How privileges are obtained

- `dcmp_migrator` already owns RBAC tables and has full DML (S01/S09).  
- S18 should **not** grant new privileges to `dcmp_app`.  
- Bootstrap function EXECUTE granted only to migrator (and optionally platform admin).  

### 5.3 Why runtime must not expand

| Expansion | Risk |
| --- | --- |
| `dcmp_app` write on `permissions` / `platform_permissions` | Catalogue tampering / privilege minting |
| `dcmp_app` access to `platform_role_permissions` | Platform RBAC escape |
| Unscoped bootstrap EXECUTE to `dcmp_app` without TrustedTenant + authz | Cross-tenant role creation |

Keep C2.1a posture: `dcmp_app` **SELECT-only** on `permissions`; **no** `platform_*` grants.

### 5.4 Verify `dcmp_app` cannot modify catalogues / platform mappings

Proposed checks (execute only during authorized verification):

```sql
SELECT has_table_privilege('dcmp_app','public.permissions','INSERT');  -- expect false
SELECT has_table_privilege('dcmp_app','public.permissions','UPDATE');  -- false
SELECT has_table_privilege('dcmp_app','public.permissions','DELETE');  -- false
SELECT has_table_privilege('dcmp_app','public.platform_role_permissions','INSERT'); -- false
SELECT has_table_privilege('dcmp_app','public.platform_permissions','SELECT'); -- false
SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname='dcmp_app'; -- f,f
```

Note: `dcmp_app` may already INSERT into tenant `roles` / `role_permissions` under FORCE RLS for future custom roles. C2.1b must **not** widen that further and must **not** rely on it for baseline seed.

---

## 6. Exact validation checks (proposed; not executed)

### 6.1 Platform

```sql
-- Expect 55
SELECT count(*) FROM public.platform_role_permissions;

-- Per-role counts
SELECT r.name, count(*) 
FROM platform_role_permissions prp
JOIN platform_roles r ON r.id = prp.role_id
GROUP BY r.name ORDER BY 1;
-- Expect: AUDITOR 6, OPS 14, SUPER_ADMIN 24, SUPPORT 11

-- No unknown roles
SELECT count(*) FROM platform_role_permissions prp
JOIN platform_roles r ON r.id = prp.role_id
WHERE r.name NOT IN (
  'PLATFORM_SUPER_ADMIN','PLATFORM_OPS_ADMIN','PLATFORM_SUPPORT','PLATFORM_AUDITOR');
-- Expect 0

-- All FKs resolve; all keys platform.*
SELECT count(*) FROM platform_role_permissions prp
JOIN platform_permissions p ON p.id = prp.permission_id
WHERE p.key !~ '^platform\.';
-- Expect 0

-- Exact pair set vs lock file (55 pairs) — implement in verifier by comparing (role_name, key) set
```

### 6.2 Customer (per organization)

```sql
-- Baseline roles present
SELECT name FROM roles WHERE organization_id = :org
  AND name IN ('ORG_OWNER','ORG_ADMIN','ORG_MANAGER','ORG_SUPERVISOR',
               'CHECKLIST_AUTHOR','EMPLOYEE','ORG_AUDITOR');
-- Expect 7 rows

-- Total mappings for baseline roles only
SELECT count(*) FROM role_permissions rp
JOIN roles r ON r.organization_id = rp.organization_id AND r.id = rp.role_id
WHERE r.organization_id = :org
  AND r.name IN (...seven...);
-- Expect 161

-- Per-role counts vs lock
SELECT r.name, count(*) FROM role_permissions rp
JOIN roles r ON ... WHERE r.organization_id = :org AND r.name IN (...seven...)
GROUP BY r.name;
-- Expect 41,38,29,24,6,13,10

-- Customer keys only
SELECT count(*) FROM role_permissions rp
JOIN permissions p ON p.id = rp.permission_id
JOIN roles r ON ... WHERE r.organization_id = :org AND r.name IN (...seven...)
  AND p.key !~ '^customer\.';
-- Expect 0

-- No duplicate pairs
SELECT role_id, permission_id, count(*) FROM role_permissions
WHERE organization_id = :org
GROUP BY 1,2 HAVING count(*) > 1;
-- Expect 0 rows
```

### 6.3 Cross-namespace / unapproved

```sql
-- Structural: customer role_permissions cannot FK to platform_permissions
-- Still assert no platform.* keys via permissions table join (expect 0)

-- Unapproved extras on baseline roles: compare actual (role,key) set to lock set; expect symmetric difference empty
```

### 6.4 Idempotency

1. Record counts.  
2. Re-run platform INSERT block / bootstrap function.  
3. Counts unchanged; no new PK conflicts left unhandled.  

### 6.5 Global interpretation with N orgs

| Assertion | Expectation |
| --- | --- |
| Platform total | 55 always |
| Customer total | 161 × complete bootstrapped orgs |
| “216 complete baseline set” | 55 platform + 161 for **one** org under test |

---

## 7. Security and regression test plan

| # | Test | PASS criteria |
| --- | --- | --- |
| T1 | Idempotent platform seed | After two insert attempts, `platform_role_permissions` = 55 |
| T2 | Idempotent customer bootstrap | Two calls on same org → roles = 7 baseline, mappings = 161 |
| T3 | Two-organization isolation | Org A and B each 161; no shared role ids; mappings scoped by `organization_id` |
| T4 | Invalid organization ID | Bootstrap raises; no roles/mappings created |
| T5 | Invalid role codes in seed data | Migration assert fails before insert (static/pair validation) |
| T6 | Missing permission keys | Migration/bootstrap raises; no partial commit |
| T7 | Partial transaction failure | Forced error after some inserts inside txn → rollback to prior counts |
| T8 | Custom role preservation | Pre-create `CUSTOM_ROLE` with mappings; bootstrap leaves it intact |
| T9 | Application privilege restrictions | `dcmp_app` cannot INSERT catalogue/platform mappings; flags unchanged |
| T10 | Protected DB preservation | b2/b5/C11 ledger counts unchanged after C2.1b work on `dcmp_c2_rbac` |
| T11 | Exact lock pair set | Verifier compares DB pairs to final lock matrix; 0 missing / 0 extras on baseline roles |
| T12 | Support SSA boundary | Mapping includes Super Admin approve + Support request; Support approve absent; content still policy-gated (document-only in C2.1b) |

---

## 8. Migration and rollback approach

### 8.1 Recommendation: **combination**

| Piece | Vehicle | Authoritative content |
| --- | --- | --- |
| Platform 55 mappings | **S18 staged SQL migration** | Final mapping lock platform Yes cells |
| Bootstrap function DDL | **Same S18** (or S18a if split preferred) | Final mapping lock customer Yes cells encoded as data/CTE |
| Org fixture + invoke | **Tooling script** (migrator), not a migration | Test/ops procedure |
| Runner allowlist/stages | Patch `apply-full-schema-migrations.mjs` when authorized | Expect S00–S18; ledger 19 |

**Why not migration-only for customer rows:** cannot insert org roles without a real `organization_id`.  
**Why not script-only for platform:** platform seed should be ledgered, checksummed, and replayable like S17.

### 8.2 Rollback

| Situation | Action |
| --- | --- |
| S18 fails on `dcmp_c2_rbac` | Fix proposal; recreate disposable DB or compensate with new stage — never edit applied checksummed file casually |
| Bad mappings applied | Prefer corrective **new stage** deleting/rebuilding platform pairs on disposable DB; document ops procedure |
| Bootstrap mistake on fixture org | Delete fixture org cascade/roles/mappings; re-bootstrap |
| Production (future) | Out of scope; require separate change control |

### 8.3 Explicit non-goals

- No C2.2 PermissionsGuard  
- No C2.3 scope engine  
- No EXECUTE grant to `dcmp_app` for bootstrap (unless later PO decision)  
- No reinterpretation of D-C21B-01…17  

---

## 9. Sequential execution plan and acceptance criteria

### Checkpoint 1 — Pre-execution baseline verification

| PASS | FAIL |
| --- | --- |
| `dcmp_c2_rbac` ledger 18; catalogues 41/24; platform roles 4; PRP=0; roles/RP=0 | Any mismatch or protected DB drift |
| Final lock still shows 216 / 55 / 161 | Lock file missing or altered without PO |

### Checkpoint 2 — Implementation preparation (authorized only)

| PASS | FAIL |
| --- | --- |
| S18 proposal reviewed; pair list = lock matrix; runner patch drafted | Any key/role not in lock; scope creep |

### Checkpoint 3 — Static validation

| PASS | FAIL |
| --- | --- |
| 55 platform pairs; 161 customer pairs; namespaces correct; no P cells | Count or namespace errors |

### Checkpoint 4 — Isolated database execution

| PASS | FAIL |
| --- | --- |
| S18 applied only to `dcmp_c2_rbac`; ledger 19; checksums match | Apply to non-allowlisted/protected DB; checksum mismatch |

### Checkpoint 5 — Post-execution mapping verification

| PASS | FAIL |
| --- | --- |
| Platform 55 with per-role 24/14/11/6; fixture org customer 161 with per-role lock counts; cross-namespace 0 | Any count drift or extra pairs |

### Checkpoint 6 — Idempotency verification

| PASS | FAIL |
| --- | --- |
| Re-exec inserts/bootstrap → counts unchanged | Row growth or unique violations unhandled |

### Checkpoint 7 — Security regression testing

| PASS | FAIL |
| --- | --- |
| T9–T10 pass; `dcmp_app` catalogue/platform posture unchanged; custom roles preserved | Privilege expansion; protected DB change |

### Checkpoint 8 — Final audit report

| PASS | FAIL |
| --- | --- |
| Written C2.1b execution/audit report with evidence; states implementation complete on isolated DB only; confirms no C2.2 start | Missing evidence or unauthorized scope |

---

## 10. Risks, assumptions, and unresolved questions

### Risks

| Risk | Mitigation |
| --- | --- |
| Encoding wrong pairs vs lock | Generate pairs from final lock; verifier set-diff |
| Using `dcmp_app` for baseline seed | Migrator-only policy for C2.1b |
| Multi-org count confusion | Document 161×N; verify per org |
| Bootstrap EXECUTE later to app | Separate PO decision; TrustedTenant + authz required |
| Editing applied S18 | Forbid; new stage for fixes |

### Assumptions

1. Final mapping lock remains authoritative (216 / 55 / 161).  
2. C2.1b targets `dcmp_c2_rbac` only.  
3. Customer bootstrap is migrator-invoked for validation fixtures.  
4. D-C21B-17 scope engine remains C2.3+.  

### Unresolved questions (do not block planning; need PO at execute time)

1. Confirm S18 filename/stage numbering and whether bootstrap DDL ships in S18 vs S18b.  
2. Confirm whether `dcmp_platform_admin` receives EXECUTE on bootstrap in addition to migrator.  
3. Confirm fixture cleanup policy (delete orgs vs retain for later C2.2).  
4. Confirm whether verifier should hard-fail on any baseline-role mapping not in the lock (strict) vs allow supersets (not recommended).  

---

## 11. Execution summary (this planning task)

| Item | Result |
| --- | --- |
| Files read | Final mapping lock; mapping proposal; decision register; preflight; C2.1 preflight; S01/S09/S17; runner; Prisma identity model; live DB catalogs/privileges |
| Files created | **`doc/PHASE_2_2_MILESTONE_C2_1B_IMPLEMENTATION_EXECUTION_PLAN.md`** (this file only) |
| Files modified | **None** (other than creating this new plan doc) |
| Database access | **Read-only** SELECT on `dcmp_c2_rbac` + ledger counts on protected DBs |
| Database writes | **None** |
| AWS/KMS | **None** |
| Git operations | **None** |
| Implementation started | **No** |
| Plan status | **READY** for separate Product Owner execution authorization |

---

## Stop

Do not implement S18, bootstrap function, runner changes, verifiers, or mapping inserts until explicitly authorized. C2.2 / C2.3 remain out of scope.
