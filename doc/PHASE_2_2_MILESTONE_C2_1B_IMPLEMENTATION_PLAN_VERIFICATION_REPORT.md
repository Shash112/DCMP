# Phase 2.2 Milestone C2.1b — Implementation Plan Verification Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Subject | Independent audit of `PHASE_2_2_MILESTONE_C2_1B_IMPLEMENTATION_EXECUTION_PLAN.md` |
| Mode | **READ-ONLY** verification (no implementation) |
| Final recommendation | **NOT READY** for separate Product Owner execution authorization |
| Blocking issue | Customer bootstrap design omits FORCE RLS / caller-identity interaction |

---

## 0. Confirmation of non-implementation

- No source files edited except creation of **this** verification report.
- No SQL migrations, scripts, Prisma, runner, or verifier changes.
- No mapping inserts/updates/deletes.
- No database writes; no live SQL executed during this verification (inspection used repository sources and prior C2.1a audit evidence).
- No protected-database access, AWS/KMS, or Git operations.
- Approved mapping baseline and D-C21B-01…17 were **not** reinterpreted or changed.
- C2.2 / C2.3 were not started.

---

## 1. Documents and source files inspected

### 1.1 Planning / lock / decision documents

| Document | Use |
| --- | --- |
| `doc/PHASE_2_2_MILESTONE_C2_1B_IMPLEMENTATION_EXECUTION_PLAN.md` | Subject under audit |
| `doc/PHASE_2_2_MILESTONE_C2_1B_FINAL_MAPPING_LOCK.md` | Authoritative Yes/N matrix and counts |
| `doc/PHASE_2_2_MILESTONE_C2_1B_ROLE_PERMISSION_MAPPING_PROPOSAL.md` | Companion proposal (cross-check) |
| `doc/PHASE_2_2_MILESTONE_C2_1B_PRODUCT_OWNER_DECISION_REGISTER.md` | D-C21B-01…17 lock status |
| `doc/PHASE_2_2_MILESTONE_C2_1B_PREFLIGHT_REPORT.md` | Pre-mapping baseline |
| `doc/PHASE_2_2_MILESTONE_C2_1A_EXECUTION_REPORT.md` | C2.1a apply evidence |
| `doc/PHASE_2_2_MILESTONE_C2_1A_POST_EXECUTION_AUDIT_REPORT.md` | Post-apply privilege/RLS posture |
| `doc/PHASE_2_2_MILESTONE_C2_1_PREFLIGHT_AND_MIGRATION_PROPOSAL.md` | Prior S18/bootstrap framing |

### 1.2 Implementation / schema sources

| Source | Use |
| --- | --- |
| `full-schema/migrations/S00_roles_and_schemas.sql` | Role attributes (`dcmp_migrator` **NOBYPASSRLS**) |
| `full-schema/migrations/S01_stage1_foundation.sql` | PK/FK for `platform_role_permissions`, `roles`, `role_permissions` |
| `full-schema/migrations/S08_apply_rls.sql` | FORCE RLS + tenant policies (**TO `dcmp_app` only**) |
| `full-schema/migrations/S09_grants_and_auth_helpers.sql` | `dcmp_app` tenant DML; `dcmp_platform_admin` platform DML |
| `full-schema/migrations/S17_rbac_catalogue_seed_and_permissions_select_grant.sql` | Catalogue/roles only; no mappings |
| `tools/apply-full-schema-migrations.mjs` | `EXPECTED_STAGES` S00–S17; allowlist includes `dcmp_c2_rbac`; one txn/stage |

### 1.3 Method limitation

Live PostgreSQL SELECT probes were **not** re-run in this audit (read-only verification constraint / blocked live query). Baseline counts and FORCE RLS flags are accepted from the plan’s recorded inspection and corroborated by C2.1a post-execution audit + immutable S00/S08 SQL.

---

## 2. Mapping accuracy results

### 2.1 Aggregate lock totals (independent recount of final lock §5–§6)

| Metric | Lock / plan claim | Independent result | Verdict |
| --- | --- | --- | --- |
| Baseline roles | 11 | 11 (4 platform + 7 customer) | **PASS** |
| Permission keys in matrix | 65 | 24 + 41 = **65** | **PASS** |
| Decision cells | 715 | 11 × 65 = **715** | **PASS** |
| Approved Yes grants | 216 | **216** | **PASS** |
| Platform Yes | 55 | **55** | **PASS** |
| Customer Yes | 161 | **161** | **PASS** |
| P cells | 0 | **0** | **PASS** |
| Unresolved PO decisions | 0 | Register: **17 LOCKED / 0 open** | **PASS** |

Plan §1.4 per-role counts match the lock exactly:

| Role | Yes | Plan matches |
| --- | --- | --- |
| `PLATFORM_SUPER_ADMIN` | 24 | Yes |
| `PLATFORM_OPS_ADMIN` | 14 | Yes |
| `PLATFORM_SUPPORT` | 11 | Yes |
| `PLATFORM_AUDITOR` | 6 | Yes |
| `ORG_OWNER` | 41 | Yes |
| `ORG_ADMIN` | 38 | Yes |
| `ORG_MANAGER` | 29 | Yes |
| `ORG_SUPERVISOR` | 24 | Yes |
| `CHECKLIST_AUTHOR` | 6 | Yes |
| `EMPLOYEE` | 13 | Yes |
| `ORG_AUDITOR` | 10 | Yes |

### 2.2 Individual mapping / decision spot checks

All **56** decision-sensitive cells checked against the final lock matrix (**0 failures**), including:

- D-C21B-01…04 Ops org lifecycle / plans / licenses / audit.export / security  
- D-C21B-05…06 Support devices/infra logs / approve deny + request grant + `audit.read`  
- D-C21B-07 Auditor export deny; no manage substitutes  
- D-C21B-08 Super Admin request+approve  
- D-C21B-09/16 Owner governance reserve; Admin reopen/settings/roles deny  
- D-C21B-10…15 Manager / Supervisor / Author / Employee / Auditor locked cells  

Cross-namespace: same-namespace matrices contain only `platform.*` / `customer.*` respectively; lock states **0** Yes across 332 cross-namespace cells; schema FKs (`role_permissions` → `permissions`, `platform_role_permissions` → `platform_permissions`) enforce separation. Plan correctly asserts **0** cross-namespace grants.

### 2.3 Plan fidelity to lock (content gap, not count error)

| Check | Result |
| --- | --- |
| Plan cites final lock as authoritative | **PASS** |
| Plan embeds full 216-pair inventory | **FAIL** (counts + lock reference only; no machine-readable pair appendix) |
| Plan mentions matrix cell total 715 | **Absent** (cosmetic) |

**Assessment:** Aggregate and decision-level accuracy of the plan versus the lock is correct. Implementers must extract pairs from the lock (or a generated artifact) — acceptable if verifier T11 set-diff is **mandatory**, but the plan itself is incomplete as a standalone pair source.

---

## 3. Platform seed review

| Criterion | Plan treatment | Verdict |
| --- | --- | --- |
| Approved role codes / keys | Explicit Appendix A names; pairs from lock only | **PASS** |
| Idempotency | `ON CONFLICT (role_id, permission_id) DO NOTHING` | **PASS** |
| Duplicate prevention | PK + conflict noop | **PASS** |
| No silent overwrite of unrelated rows | `DO NOTHING` (not `DO UPDATE`) | **PASS** |
| Transactional apply | Follows runner one-stage `BEGIN`…`COMMIT` | **PASS** (aligned with runner) |
| Fail if catalogue missing | Pre-insert asserts on roles/keys/counts | **PASS** |
| Rollback | Failed stage leaves S00–S17; disposable recreate; new stage for bad apply | **PASS** |
| Scope | Platform mappings only; no catalogue re-seed required | **PASS** |
| RLS impact | `platform_role_permissions` not under S08 tenant FORCE RLS | **PASS** (no extra GUC needed for platform seed) |

**Conclusion:** S18 platform mapping seed design is sound and appropriate for global, ledgered application on allowlisted `dcmp_c2_rbac`.

---

## 4. Customer bootstrap review

### 4.1 What the plan gets right

| Criterion | Verdict |
| --- | --- |
| Org-scoped role creation (`organization_id` NOT NULL) | **PASS** |
| Seven Appendix A customer role codes | **PASS** |
| Per-org mapping total **161**; multi-org **161 × N** | **PASS** (clearly documented) |
| Duplicate prevention via UNIQUE `(organization_id, name)` + RP PK | **PASS** |
| Custom role preservation (name-scoped upsert only) | **PASS** |
| Retry after partial failure (outer txn + conflict noop) | **PASS** (if caller uses single txn) |
| Cross-org leakage controls (org id on all rows / fixture isolation tests) | **PASS** as stated |
| Migrator-only EXECUTE; no `dcmp_app` yet | **PASS** vs least-privilege intent |
| `SECURITY INVOKER` preference | **PASS** vs prior C2.1 proposal |

### 4.2 BLOCKER — FORCE RLS vs stated migrator invoker

From repository SQL (authoritative for this audit):

1. `roles` and `role_permissions` have **ENABLE + FORCE** RLS (S08).  
2. Tenant policies on those tables are created **`TO dcmp_app` only** (permissive ALL + restrictive `organization_id = app.current_organization_id`).  
3. **No** policies grant `dcmp_migrator` (or `dcmp_platform_admin`) DML visibility on `roles` / `role_permissions`.  
4. `dcmp_migrator` is created **`NOBYPASSRLS`** (S00). Under FORCE RLS, table ownership does **not** bypass policies.

Therefore a literal C2.1b call path “EXECUTE bootstrap as `dcmp_migrator` / INVOKER” will **deny inserts** unless one of the following is explicitly designed (none are specified in the plan):

| Option | Notes |
| --- | --- |
| A. Invoke as a **superuser** apply identity (e.g. runner/`dcmp_val_super`) | Superuser bypasses RLS; common for fixture validation; must be stated |
| B. `SET LOCAL app.current_organization_id` and run as **`dcmp_app`** | Contradicts plan’s “do not use `dcmp_app` for baseline seed” unless PO revises |
| C. Add migrator (or platform) RLS policies | **RLS policy change** — requires explicit authorization; plan currently forbids silent RLS changes |
| D. `SECURITY DEFINER` + carefully owned bypass | Higher risk; plan prefers INVOKER |

**Impact:** Without amending the plan, implementers following §4.2 will fail at bootstrap or may invent an unauthorized privilege/RLS workaround.

### 4.3 Additional customer-bootstrap gaps

| Gap | Severity |
| --- | --- |
| Post-condition “zero keys not in lock” marked **optional** strict mode; T11 requires exact set — inconsistency | **MEDIUM** |
| Fixture org creation identity not specified (`organizations` INSERT is `dcmp_platform_admin` / superuser, not migrator) | **MEDIUM** |
| No requirement to set/clear tenant GUC around bootstrap when using policy-bound roles | Covered by BLOCKER above |

---

## 5. Database security review

| Check | Result |
| --- | --- |
| Mapping writes via migration/bootstrap privileged identity (not expanding `dcmp_app` catalogue writes) | **PASS** intent |
| `dcmp_app` remains SELECT-only on `public.permissions` | **PASS** — plan forbids expansion; matches S17 + C2.1a audit |
| No new `platform_*` grants to `dcmp_app` | **PASS** |
| Existing `dcmp_app` DML on tenant `roles`/`role_permissions` acknowledged; not expanded | **PASS** |
| Protected DBs not targeted; allowlist/`dcmp_c2_rbac` only | **PASS** |
| No proposed RLS / FORCE RLS / BYPASSRLS changes in plan body | **PASS** as non-change — but leaves bootstrap **unworkable** without a stated superuser path or authorized policy addendum |
| `dcmp_platform_admin` already has DML on `platform_role_permissions` (S09) | Noted; plan still correctly prefers migrator/runner for seed ledger control |

---

## 6. Migration and rollback review

| Topic | Assessment |
| --- | --- |
| S18 for global platform 55 mappings | **Appropriate** |
| Separate controlled bootstrap for org roles | **Appropriate** (required by NOT NULL `organization_id`) |
| Combining bootstrap **DDL** into S18 (or S18b) | Reasonable; unresolved packaging is **MEDIUM**, not mapping error |
| Runner patch → ledger 19 | Correct direction |
| Transaction boundaries | Platform: runner stage txn **PASS**; customer: depends on caller txn + RLS identity **GAP** |
| Failure / recovery | Disposable DB recreate / new stage **PASS**; protected DBs untouched **PASS** |
| Repeatability | Platform + bootstrap conflict-noop **PASS** on paper |
| Pre/post validation | Strong count + T11 set-diff intent **PASS**; pair source must be lock **PASS with MEDIUM completeness note** |

---

## 7. Acceptance criteria review

| Required measurable check | Covered in plan? |
| --- | --- |
| Exact mapping counts (55 / 161 / 216; 161×N) | **Yes** |
| Individual mapping correctness | **Partially** — T11 set-diff yes; no embedded pair list / mandatory bootstrap set-equality |
| Namespace separation | **Yes** |
| Referential integrity | **Yes** (FK + asserts) |
| Duplicate prevention | **Yes** |
| Idempotent reruns | **Yes** (T1/T2/CP6) |
| Two-organization isolation | **Yes** (T3) |
| Application privilege restrictions | **Yes** (T9 / §5.4) |
| Protected database preservation | **Yes** (T10 / CP7) |
| FORCE RLS-safe bootstrap invocation | **No** — missing PASS/FAIL criterion |

Checkpoints 1–8 are otherwise measurable and aligned with C2.1a-style evidence gates.

---

## 8. Findings by severity

### BLOCKER

| ID | Finding | Required fix before execution authorization |
| --- | --- | --- |
| **B1** | Customer bootstrap design specifies `SECURITY INVOKER` + `dcmp_migrator` EXECUTE but does not address **FORCE RLS** on `roles`/`role_permissions` with **no migrator policies** and **NOBYPASSRLS**. Literal execution path fails or invites unauthorized RLS/privilege changes. | Amend plan with an explicit, authorized call model (recommended: document **superuser/runner-only fixture invoke** for C2.1b validation **or** PO-authorized migrator policies **or** revised tenant-GUC + role path). Add acceptance tests that prove bootstrap succeeds under that model without weakening `dcmp_app` catalogue/platform posture. |

### HIGH

| ID | Finding |
| --- | --- |
| **H1** | None beyond B1 (B1 absorbs the primary correctness/security failure mode). Residual HIGH risk if implementers “fix” B1 by granting `BYPASSRLS` or DEFINER-without-review — call out as forbidden in the amended plan. |

### MEDIUM

| ID | Finding |
| --- | --- |
| **M1** | Plan does not include a machine-readable 216-pair inventory; depends entirely on lock extraction. Require generated pair artifact or lock-derived SQL reviewed before apply. |
| **M2** | Bootstrap “strict no-extra-keys” post-condition is optional while T11 requires exact set — make strict equality **mandatory**. |
| **M3** | Unresolved execute-time choices: S18 vs S18b packaging; whether `dcmp_platform_admin` gets EXECUTE; fixture cleanup policy. |
| **M4** | Fixture organization creation identity not specified (S09: org INSERT → `dcmp_platform_admin` / superuser). |

### LOW

| ID | Finding |
| --- | --- |
| **L1** | Plan omits explicit “715 cells” metric (informational only). |
| **L2** | This verification did not re-live-query `dcmp_c2_rbac`; relies on plan + C2.1a audit + SQL sources. |

### Positive observations (no finding)

- Mapping totals and all sampled PO decision cells match the final lock.  
- Platform S18 design is idempotent, non-destructive, and correctly scoped.  
- Multi-org **161 × N** counting is correctly explained.  
- Privilege non-expansion for `dcmp_app` on catalogues/platform tables is correct.  
- Scope correctly excludes C2.2/C2.3 and does not reopen D-C21B-01…17.

---

## 9. Final recommendation

**NOT READY** for separate Product Owner execution authorization.

**Reason:** Mapping accuracy and platform seed design are acceptable, but the customer bootstrap section is **incomplete relative to the live FORCE RLS architecture**. Authorizing implementation from the plan as written risks failed bootstrap or unauthorized security-boundary changes.

**Minimum remediation for READY:**

1. Resolve **B1** in an amended execution plan (explicit RLS-safe invoke model + tests).  
2. Close **M2** (mandatory exact pair set post-conditions).  
3. Prefer closing **M1**/**M3**/**M4** before coding, or bind them as mandatory pre-implementation checklist items in the same amendment.

After amendment and a short re-verification of B1/M2, the plan may be re-assessed for READY.

---

## 10. Execution summary (this verification task)

| Item | Result |
| --- | --- |
| Files created | `doc/PHASE_2_2_MILESTONE_C2_1B_IMPLEMENTATION_PLAN_VERIFICATION_REPORT.md` |
| Files modified | **None** (other than creating this report) |
| Database writes | **None** |
| Database reads this session | **None** (live queries not executed) |
| AWS/KMS | **None** |
| Git operations | **None** |
| Implementation / mapping inserts | **None** |
| Recommendation | **NOT READY** |

---

## Stop

Do not implement S18, bootstrap, runner patches, or mapping inserts until the plan is amended for B1 and separately authorized by the Product Owner.
