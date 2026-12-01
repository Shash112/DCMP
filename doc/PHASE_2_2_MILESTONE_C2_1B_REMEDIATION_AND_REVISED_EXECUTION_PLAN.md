# Phase 2.2 Milestone C2.1b — Remediation and Revised Execution Plan

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Purpose | Resolve verification findings B1, M1–M4; revise C2.1b execution plan |
| Supersedes (planning) | Gaps in `PHASE_2_2_MILESTONE_C2_1B_IMPLEMENTATION_EXECUTION_PLAN.md` |
| Does not replace | Final mapping lock; decision register; verification report (retain as audit trail) |
| Mapping authority | `PHASE_2_2_MILESTONE_C2_1B_FINAL_MAPPING_LOCK.md` (216 Yes; D-C21B-01…17) |
| Implementation | **Not performed / not authorized by this document** |
| Planning readiness | **D-C21B-B1-A LOCKED**; **D-C21B-IMPL AUTHORIZED & EXECUTED** on `dcmp_c2_rbac` (2026-11-24) |

---

## 0. Non-implementation statement

This document is planning and remediation design only.

- Original implementation plan and verification report were **not** overwritten.
- No SQL, Prisma, runner, verifier, Nest, or shared-types files were created or modified.
- No RLS, FORCE RLS, BYPASSRLS, grants, roles, or mapping rows were changed.
- No database writes; no protected-DB access; no AWS/KMS; no Git operations.
- Options A–D are analyzed; **none are implemented**.

---

## 1. B1 root-cause explanation

### 1.1 Facts (repository SQL)

| Fact | Source |
| --- | --- |
| `roles` / `role_permissions` have ENABLE + **FORCE** RLS | S08 |
| Tenant policies on those tables are **`TO dcmp_app` only** | S08 dual-tier `app_%` policies |
| No policies exist for `dcmp_migrator` on those tables | S08 |
| `dcmp_migrator` is a non-superuser login role (default **NOBYPASSRLS**) | S00 `CREATE ROLE dcmp_migrator …` (no SUPERUSER/BYPASSRLS) |
| Table ownership does **not** bypass FORCE RLS | PostgreSQL FORCE RLS semantics |
| Prior plan proposed `SECURITY INVOKER` bootstrap with EXECUTE for **`dcmp_migrator`** | Original execution plan §4.2 |

**Root cause:** Under FORCE RLS, an INVOKER call as `dcmp_migrator` has **no applicable policy**, so inserts into `roles` / `role_permissions` are denied. The original plan did not specify a FORCE RLS-safe caller identity.

### 1.2 Verified runner / privilege identities (do not assume)

| Identity | How configured | Superuser? | Role in C2.1b |
| --- | --- | --- | --- |
| **`dcmp_val_super`** | Local validation cluster bootstrap user (`POSTGRES_USER` / `initdb -U`); runner default `DCMP_FULLSCHEMA_PGUSER \|\| PGUSER \|\| 'dcmp_val_super'` | **Yes** (cluster owner/superuser for validation Postgres) | Migration apply + privileged fixture provisioning |
| **`dcmp_migrator`** | Created in S00; owns RBAC tables; ledger INSERT | **No**; no BYPASSRLS | Table owner / DDL owner; **not** a FORCE RLS bypass |
| **`dcmp_app`** | S00 + S09 tenant DML; S17 SELECT on `permissions` | **No**; NOBYPASSRLS | Runtime app only |
| **`dcmp_platform_admin`** | S09 INSERT/SELECT/UPDATE on `organizations`; platform catalogue DML | **No**; NOBYPASSRLS | Org lifecycle (platform); **no** policies on `roles`/`role_permissions` |

**Conclusion:** The migration **runner identity** (`dcmp_val_super` by default) **is** a validation-cluster superuser and **can** perform tenant DML despite FORCE RLS. The role named **`dcmp_migrator` is not** a superuser and **cannot** safely be treated as the bootstrap invoker without additional RLS design.

Prior fixtures (`provision-c11-fixtures.mjs`, B5 provisioners) already document: *Bootstrap identity: `dcmp_val_super`. Application tests run as `dcmp_app`.*

---

## 2. Comparison of execution models A–D

### Option A — Controlled privileged provisioning (`dcmp_val_super`)

**Model:** Customer baseline bootstrap for **isolated validation** runs under the same controlled administrative connection used to apply migrations (`dcmp_val_super`), not under Nest/`dcmp_app`.

| Topic | Design |
| --- | --- |
| Can runner identity perform this? | **Yes**, when configured as default `dcmp_val_super` (verified in runner + docker/initdb). Must fail closed if `PGUSER` is overridden to a non-superuser without an alternate approved model. |
| Is superuser necessary? | **For Option A without RLS changes: yes** — FORCE RLS blocks `dcmp_migrator` and `dcmp_platform_admin` on `roles`/`role_permissions`. Superuser bypasses RLS. |
| Isolation from app runtime | Credentials live only in local validation env (same as migration apply). Nest connection strings must continue to use `dcmp_app` only (`.env.example` already warns against `dcmp_val_super`). Tooling must not log passwords. |
| Org validation | Bootstrap requires `organizations.id` exists; reject NULL/unknown UUID; operate only on allowlisted DB `dcmp_c2_rbac`. |
| Transaction / audit | Single explicit `BEGIN`…`COMMIT` per org bootstrap; optional ledger note in execution report (not schema_migrations for per-org data). |
| Scope limit | **Isolated C2.1b validation only.** Does **not** authorize production, multi-tenant SaaS provisioning, or embedding superuser in application code. |

**Pros:** No RLS policy change; no BYPASSRLS; matches C1.1/B5 fixture pattern; keeps `dcmp_app` catalogue posture intact.  
**Cons:** Uses superuser privilege; must be tightly gated; must never leak into app runtime.

### Option B — Tenant-context `dcmp_app`

**Model:** `SET LOCAL app.current_organization_id = '<org>'` then insert as `dcmp_app` (policies already allow tenant-scoped ALL).

| Topic | Design |
| --- | --- |
| GUC | `SET LOCAL` inside an explicit transaction only; never leave GUC set on pooled connections |
| Pool safety | Requires dedicated short-lived connection or strict txn reset; unsafe if connection reused without reset |
| Policy coverage | Existing S08 policies **do** permit `dcmp_app` INSERT/UPDATE/DELETE/SELECT on `roles`/`role_permissions` when GUC matches `organization_id` |
| Least privilege | Expands **usage** of app role for system baseline seed (app already has table DML for custom roles); does not expand catalogue/platform grants |
| Conflict with migration/bootstrap separation | **Yes for C2.1b** — blurs “controlled provisioning” vs “runtime app”; needs Nest TrustedTenant + authz before production |

**Pros:** Uses intended RLS model; no superuser for data path.  
**Cons:** Wrong layer for C2.1b isolated seed; pool/GUC footguns; conflicts with prior “migrator/provisioning, not app” posture unless PO revises.

### Option C — Dedicated `dcmp_migrator` RLS policies

**Model:** Add policies allowing `dcmp_migrator` to DML `roles`/`role_permissions`.

| Topic | Design |
| --- | --- |
| Scope required | At minimum: FOR ALL TO `dcmp_migrator` with USING/WITH CHECK on `organization_id` — but migrator has **no tenant GUC convention** today |
| Cross-tenant risk | A permissive `USING (true)` policy would grant **cross-tenant** visibility — high risk |
| Org-specific restriction | Could require `current_setting('app.current_organization_id')` also for migrator — then migrator must set GUC like app |
| Boundary change | **Yes — changes RLS policy behavior** |
| Authorization | **Separate Product Owner authorization required** before any Sxx policy migration |

**Pros:** Avoids superuser for bootstrap DML.  
**Cons:** Security-boundary change; easy to over-grant; not needed if Option A is limited to isolated validation.

### Option D — `SECURITY DEFINER` bootstrap

**Model:** Function runs as owner; owner’s privileges/RLS apply.

| Topic | Risk |
| --- | --- |
| Ownership | If owned by superuser → full RLS bypass inside function (DEFINER as superuser). If owned by `dcmp_migrator` → **still fails FORCE RLS** (owner subject to FORCE; no policies). |
| Effective RLS | DEFINER as non-bypass role does **not** solve B1 without Option C policies or superuser owner |
| Search_path | Must fix `search_path` to `pg_catalog, public` (or empty + qualified names) to avoid hijack |
| EXECUTE | Must remain tightly granted; never PUBLIC |
| Org validation | Mandatory `EXISTS (SELECT 1 FROM organizations WHERE id = p_org)` before any DML |
| Injection | Use typed `uuid` param only; no dynamic SQL of role names from unconstrained text without allowlist |
| vs other options | **Less safe** than A for isolated validation (hidden privilege); **does not beat** B/C without careful ownership. **Not required** for C2.1b if A is accepted |

### Decision table

| Criterion | A Privileged provisioner | B `dcmp_app` + GUC | C Migrator RLS policies | D SECURITY DEFINER |
| --- | --- | --- | --- | --- |
| Solves FORCE RLS without new policies | **Yes** (superuser) | Yes | N/A (adds policies) | Only if owner bypasses RLS |
| Changes RLS / BYPASSRLS | **No** | No | **Yes** (needs PO) | Risk of hidden bypass |
| Matches existing validation tooling | **Yes** | Partial | No | No |
| Keeps Nest/`dcmp_app` out of C2.1b seed | **Yes** | **No** | Yes | Yes |
| Suitable as production runtime path | **No** | Future candidate | Unclear | Generally discouraged |
| Recommended for isolated C2.1b | **Yes** | No (defer) | No (unless PO rejects A) | No |

---

## 3. Recommended approach and Product Owner decision required

### 3.1 Recommendation (isolated C2.1b only)

**Adopt Option A** for C2.1b on `dcmp_c2_rbac`:

1. **S18** (ledgered migration) applied by the migration runner as **`dcmp_val_super`** (existing default): seed **55** `platform_role_permissions`; optionally create bootstrap **function DDL** as `SECURITY INVOKER` (for structure/documentation), **without** granting EXECUTE to `dcmp_app`.  
2. **Customer baseline data** (7 roles + 161 mappings per org) applied by a **controlled fixture/provisioning tool** connecting as **`dcmp_val_super`**, allowlisted to `dcmp_c2_rbac` only — same pattern as C1.1 fixtures.  
3. Explicitly **forbid** for C2.1b: granting `BYPASSRLS`; adding migrator RLS policies (Option C); SECURITY DEFINER bootstrap (Option D); Nest/`dcmp_app` baseline seed (Option B).

### 3.2 Scope separation (mandatory)

| Environment | Allowed under this recommendation | Not authorized |
| --- | --- | --- |
| **Controlled isolated validation** (`dcmp_c2_rbac`) | Option A provisioning + S18 platform seed | — |
| **Future application-runtime customer role bootstrap** | Separate design (likely Option B + TrustedTenant + authz) | Not part of C2.1b |
| **Production execution** | Out of scope | Not authorized by C2.1b |

Isolated-validation acceptance of Option A **does not** authorize production use of superuser provisioning.

### 3.3 Product Owner decisions required

| Decision ID (proposed) | Ask | Why |
| --- | --- | --- |
| **D-C21B-B1-A** | Approve Option A for **isolated C2.1b validation only** on `dcmp_c2_rbac`, using `dcmp_val_super` for fixture org create + customer baseline bootstrap invoke | Resolves B1 without RLS/BYPASSRLS changes |
| **D-C21B-IMPL** | Separate explicit authorization to implement/apply S18 + fixtures (unchanged process) | Mapping lock ≠ implementation auth |

**Not requested now:** Option C RLS changes; Option D DEFINER; Option B runtime bootstrap; production rollout.

### 3.4 Forbidden “fixes”

Implementers must **not**:

- `ALTER ROLE … BYPASSRLS`
- Add S08-style policies for migrator without **D-C21B** RLS authorization
- Put `dcmp_val_super` credentials into Nest, Prisma runtime, or committed secrets
- Expand `dcmp_app` grants on `permissions` or any `platform_*` table

---

## 4. M2 — Mandatory exact-set acceptance criteria

Counts alone are **insufficient**. A correct count with wrong pairs **FAILS**.

### 4.1 Platform (global)

| Check | PASS | FAIL |
| --- | --- | --- |
| Row count | `platform_role_permissions` = **55** | ≠ 55 |
| Set equality | Actual `(role_name, permission_key)` set ≡ lock platform Yes set | Any missing or extra pair |
| Duplicates | No duplicate `(role_id, permission_id)` | Any duplicate |
| Referential integrity | Every row joins to existing `platform_roles` + `platform_permissions` | Orphan FK |
| Namespace | All keys `platform.*`; zero `customer.*` | Any foreign namespace |

### 4.2 Customer (per organization)

| Check | PASS | FAIL |
| --- | --- | --- |
| Baseline roles | Exactly the 7 Appendix A names present for org | Missing/extra baseline name collision mishandled |
| Row count | Baseline-role mappings = **161** | ≠ 161 |
| Set equality | Actual `(role_name, permission_key)` ≡ lock customer Yes set for that org | Missing or unapproved pair |
| Duplicates | None | Any |
| Referential integrity | Roles + `permissions` resolve | Orphans |
| Namespace | All keys `customer.*` | Any `platform.*` or other |

### 4.3 Combined baseline (one platform + one fully bootstrapped org)

| Check | PASS |
| --- | --- |
| Total approved baseline mappings | **216** = 55 + 161 |
| Multi-org | Customer mappings = **161 × N**; platform remains **55** |

### 4.4 Failure behavior

- Migration S18: assert set equality after insert; raise → stage txn abort.  
- Org bootstrap: assert set equality before commit; raise → txn rollback.  
- Verifier: exit non-zero on any asymmetric difference vs generated inventory.

**Strict mode is mandatory** (replaces “optional” language in the original plan).

---

## 5. M1 — Machine-readable mapping inventory generation

### 5.1 Authority chain

1. **Authoritative:** `doc/PHASE_2_2_MILESTONE_C2_1B_FINAL_MAPPING_LOCK.md` (do not modify).  
2. **Derived artifact (proposed, not created in this task):** e.g. `infrastructure/database-validation/full-schema/generated/c21b_mapping_inventory.json` (or under `doc/generated/` if preferred).  
3. **Consumers:** S18 SQL generation review, bootstrap seed data, verifier set-diff.

### 5.2 Deterministic generation design (proposed tool; not implemented)

| Rule | Requirement |
| --- | --- |
| Input | Final mapping lock markdown only (sections §5 platform + §6 customer matrices) |
| Parse | Rows matching ``| `key` | Y/N … |``; ignore headers/separators |
| Output pairs | Only cells with **Y**; record `{ "role", "permission_key", "namespace" }` |
| Split | `platform` array (expect **55**) + `customer` array (expect **161**) |
| Totals | `overall = 216`; fail generation if counts mismatch |
| Determinism | Stable sort by `(namespace, role, permission_key)`; UTF-8; trailing newline normalized |
| Verification | Independent recount: regenerate → compare SHA-256 of artifact; also re-diff against lock Y cells |
| Forbidden | Hand-typing pairs; inventing keys; editing the lock |

### 5.3 Pre-execution gate

Before applying S18 or bootstrapping an org:

1. Regenerate inventory (or verify committed artifact hash).  
2. Confirm 55 / 161 / 216.  
3. Confirm zero pairs outside namespaces.  
4. Diff inventory ↔ lock matrices = empty.  
5. Only then generate/review SQL VALUES from inventory.

---

## 6. M3 — Migration / bootstrap packaging

### 6.1 Proposal (clear split)

| Artifact | Contents | Ledger? |
| --- | --- | --- |
| **S18** (single stage) | (1) Pre-asserts catalogues/roles; (2) Insert **55** platform pairs from inventory; (3) Mandatory post-assert set equality; (4) Optional: `CREATE OR REPLACE FUNCTION` bootstrap stub as `SECURITY INVOKER` **without** EXECUTE to `dcmp_app` | **Yes** — `EXPECTED_STAGES` → 19 rows |
| **S18b** | **Not used** for C2.1b | — |
| **Controlled provisioning tool** (proposed; not created) | Create fixture org(s); invoke customer baseline inserts (inline SQL or CALL function) as `dcmp_val_super`; exact-set verify; cleanup | **No** — org data is not a global migration |
| **Verifier tool** (proposed) | Read-only + disposable fixture lifecycle on `dcmp_c2_rbac` only | N/A |

### 6.2 Why not put customer rows in S18

`roles.organization_id` is NOT NULL. Global customer role seed is impossible without fabricating orgs inside a migration (undesirable coupling). Provisioning remains org-scoped and repeatable per org.

### 6.3 Sequence and transaction boundaries

```
[CP0] Generate/verify mapping inventory (M1) — offline
[CP1] Pre-exec baseline verify on dcmp_c2_rbac (ledger 18, PRP=0, …)
[CP2] Promote S18 + patch runner EXPECTED_STAGES (authorized impl only)
[CP3] Apply S18 via runner as dcmp_val_super — ONE transaction (runner wrapper)
        → platform_role_permissions = 55 + exact set PASS
[CP4] Provisioning txn 1: create fixture org A (dcmp_val_super)
[CP5] Provisioning txn 2: bootstrap org A baseline — ONE transaction
        → 7 roles + 161 mappings + exact set PASS
[CP6] Optional org B same pattern; assert 161×2 customer; platform still 55
[CP7] Idempotency: re-run S18 inserts offline / re-bootstrap → no growth
[CP8] Security regression (privileges, no BYPASSRLS, protected DB ledgers)
[CP9] Audit report
```

### 6.4 EXECUTE grants (C2.1b)

| Grantee | Bootstrap function EXECUTE |
| --- | --- |
| `dcmp_app` | **Denied** |
| `dcmp_platform_admin` | **Denied** for C2.1b (avoid ambiguity; org create uses table privileges / superuser path) |
| `dcmp_migrator` | Optional/no-op for Option A (superuser invoke does not need it) |
| Validation tooling | Connects as `dcmp_val_super` |

---

## 7. M4 — Fixture organization creation

### 7.1 S09 privilege model (verified)

| Role | `organizations` privileges |
| --- | --- |
| `dcmp_app` | SELECT + UPDATE limited columns only; **no INSERT** |
| `dcmp_platform_admin` | SELECT + INSERT + UPDATE lifecycle columns; RLS policies `padmin_org_*` allow INSERT/SELECT/UPDATE |
| `dcmp_val_super` | Superuser — can INSERT regardless of RLS |

`dcmp_migrator` is **not** granted INSERT on `organizations` in S09.

### 7.2 C2.1b isolated validation choice

Under **Option A**, fixture organizations are created by the provisioning tool as **`dcmp_val_super`** (consistent with C1.1/B5).

Alternative (`dcmp_platform_admin`) is viable for org INSERT alone but **cannot** complete role mapping inserts without Option B/C/A-superuser — therefore **not** chosen as the sole C2.1b identity.

### 7.3 Ownership / cleanup / exclusion

| Topic | Rule |
| --- | --- |
| Ownership | Fixture org rows owned as normal `organizations` rows; no special owner column beyond DB role that inserted |
| Naming | Deterministic fixture UUIDs/names reserved for C2.1b (document in tool header when implemented) |
| Cleanup | Delete fixture orgs (CASCADE/dependent roles & `role_permissions`) in reverse order; preserve catalogues, platform mappings, ledger |
| Exclusion | Tool hard-codes allowlist DB = `dcmp_c2_rbac`; refuse `dcmp_full_schema_b2`, `dcmp_b5_tenant_isolation`, `dcmp_c11_password_recovery`, `dcmp_validation`, etc. |

Do **not** create organizations in this planning task.

---

## 8. Revised execution sequence (with PASS/FAIL)

### Checkpoint R0 — Inventory (M1)

| PASS | FAIL |
| --- | --- |
| Generated inventory 55+161=216; hash stable; lock diff empty | Count/hash/diff mismatch |

### Checkpoint R1 — Pre-execution baseline

| PASS | FAIL |
| --- | --- |
| `dcmp_c2_rbac` ledger 18; catalogues 41/24; platform roles 4; PRP=0; roles/RP=0 | Any drift |
| PO decisions D-C21B-01…17 locked; D-C21B-B1-A approved | Missing PO B1 decision |

### Checkpoint R2 — S18 platform apply

| PASS | FAIL |
| --- | --- |
| Ledger 19; PRP count 55; **exact set** vs inventory | Count-only match with wrong pairs |
| Applied only to `dcmp_c2_rbac` | Any other DB |

### Checkpoint R3 — Fixture org + customer bootstrap (Option A)

| PASS | FAIL |
| --- | --- |
| Org created as `dcmp_val_super`; 7 roles; 161 mappings; **exact set** | RLS errors; wrong identity; set mismatch |
| FORCE RLS remains enabled/forced; no new policies; no BYPASSRLS | Any privilege/RLS boundary change |

### Checkpoint R4 — Multi-org / idempotency / security

| PASS | FAIL |
| --- | --- |
| Org B isolated 161; total customer 161×N; platform 55 | Cross-org leakage |
| Re-run seed/bootstrap → no row growth | Growth/duplicates |
| `dcmp_app` SELECT-only on permissions; no platform_* access; protected ledgers unchanged | Any expansion/drift |

### Checkpoint R5 — Final audit

| PASS | FAIL |
| --- | --- |
| Written C2.1b execution/audit report; confirms Option A isolated-only; no C2.2 | Missing evidence / scope creep |

---

## 9. Security and regression tests (revised)

| ID | Test | PASS criteria |
| --- | --- | --- |
| T1 | Idempotent platform seed | Count 55; set unchanged after re-exec |
| T2 | Idempotent customer bootstrap | 161; set unchanged |
| T3 | Two-org isolation | Distinct role ids; 161 each; no cross `organization_id` |
| T4 | Invalid org id | Bootstrap raises; zero rows created |
| T5 | Missing permission key | Abort; txn rolled back |
| T6 | Wrong pair / swapped key | Exact-set FAIL despite plausible counts |
| T7 | Partial failure mid-txn | Rollback to prior counts |
| T8 | Custom role preservation | `CUSTOM_ROLE` untouched |
| T9 | App privilege restrictions | Unchanged vs C2.1a posture |
| T10 | Protected DB preservation | b2/b5/C11 ledger counts unchanged |
| T11 | Exact lock pair set | Symmetric diff empty vs inventory |
| T12 | Support SSA boundary (mapping-level) | Approve only on Super Admin; Support request retained |
| **T13** | **FORCE RLS-safe invocation** | Bootstrap succeeds **only** via approved Option A identity; attempt as `dcmp_migrator` without policies **fails** (negative control) |
| **T14** | **No BYPASSRLS / no unauthorized RLS changes** | `dcmp_app`/`dcmp_migrator`/`dcmp_platform_admin` rolbypassrls false; policy catalog unchanged vs pre-S18 baseline (except none expected) |
| T15 | Runner identity guard | Tooling refuses non-allowlisted DB; documents required `dcmp_val_super` for provisioning |

---

## 10. Remaining risks and unresolved decisions

| Item | Status |
| --- | --- |
| D-C21B-B1-A (Option A isolated-only) | **APPROVED / LOCKED** (2026-11-24) — see decision register |
| D-C21B-IMPL (implement/apply) | **AUTHORIZED & EXECUTED** on `dcmp_c2_rbac` (2026-11-24) |
| Production / Nest bootstrap | **Out of scope** — future Option B design |
| Option C RLS policies | **Rejected for C2.1b** unless PO rejects A |
| Live re-verify of `rolsuper` on cluster | Not re-queried this session; configuration inferred from docker/initdb/runner defaults — confirm at pre-exec R1 |
| Inventory file path / committed vs generate-on-apply | Choose at implementation prep; rules in §5 bind either way |

---

## 11. Final readiness recommendation

| Layer | Status |
| --- | --- |
| Mapping baseline (216 / lock / decisions) | Locked — unchanged |
| Original plan B1 gap | **Remediated in this document** via Option A design |
| M1 / M2 / M3 / M4 | **Resolved** at planning level herein |
| Planning readiness for PO review | **COMPLETE** — B1-A accepted |
| D-C21B-B1-A | **APPROVED / LOCKED** (isolated Option A only) |
| Implementation authorization | **Granted & executed** on isolated `dcmp_c2_rbac` — see execution/audit reports |
| Production authorization | **Not requested** |

**Verdict:** Product Owner has **LOCKED D-C21B-B1-A** (Option A, isolated `dcmp_c2_rbac` only). This remediation plan remains the execution design authority for that model. It is **not** an implementation authorization (**D-C21B-IMPL** still pending) and does **not** authorize Option B/C/D, BYPASSRLS, RLS edits, production provisioning, or C2.2/C2.3.

---

## 12. Execution summary (this remediation task)

| Item | Result |
| --- | --- |
| Files created | `doc/PHASE_2_2_MILESTONE_C2_1B_REMEDIATION_AND_REVISED_EXECUTION_PLAN.md` |
| Files modified | **None** (original plan + verification report preserved) |
| Database writes | **None** |
| AWS/KMS / Git | **None** |
| Models implemented | **None** (A–D analyzed only) |

---

## Stop

D-C21B-B1-A is locked. Do not implement S18, inventory generators, bootstrap tools, RLS changes, or mapping inserts until Product Owner issues a separate **D-C21B-IMPL** authorization.
