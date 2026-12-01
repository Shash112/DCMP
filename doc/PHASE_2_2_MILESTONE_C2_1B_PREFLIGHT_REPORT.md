# Phase 2.2 Milestone C2.1b — Preflight Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Scope | Read-only role→permission mapping design |
| Isolated DB inspected | `dcmp_c2_rbac` (read-only) |
| Deliverables | Mapping proposal + decision register + this report |
| Implementation | **Not performed / not authorized** |

---

## 1. Executive recommendation

**MAPPING MATRIX LOCKED — AWAITING C2.1b IMPLEMENTATION AUTHORIZATION**

Catalogue verification passed (11 roles / 65 keys). All **17** Product Owner mapping decisions (**D-C21B-01…17**) are locked. **D-C21B-17** authorizes seeding Manager/Supervisor/Employee/Auditor keys in C2.1b as action-type grants only; location/team/assignment/own-record scope must be implemented and validated in **C2.3+** before production reliance. **Do not insert mappings** until a **separate** C2.1b implementation authorization is issued.

---

## 2. Source documents inspected

| # | Document | Status |
| --- | --- | --- |
| 1 | `docs/DCMP_User_Roles_and_Permissions_Matrix_v1.0.docx` | **Read** (text extract of §4/§5/§6/§7/§8/§10/Appendix A) |
| 2 | `docs/DCMP_AI_Implementation_Master_Plan_v1.0.docx` | **Present** (used for Phase 2 / MP-P2 RBAC stage framing from prior C2 work; no contradictory mapping table found beyond Matrix authority) |
| 3 | `doc/PHASE_2_2_MILESTONE_C2_PRODUCT_OWNER_DECISIONS.md` | **Read** — D1–D8 locked |
| 4 | `doc/PHASE_2_2_MILESTONE_C2_0_DECISIONS_AND_CATALOGUE_ALIGNMENT_REPORT.md` | **Read** |
| 5 | `doc/PHASE_2_2_MILESTONE_C2_1_PREFLIGHT_AND_MIGRATION_PROPOSAL.md` | **Read** — §6 prior proposed bundles refined herein |
| 6 | `doc/PHASE_2_2_MILESTONE_C2_1A_EXECUTION_REPORT.md` | **Read** |
| 7 | `doc/PHASE_2_2_MILESTONE_C2_1A_POST_EXECUTION_AUDIT_REPORT.md` | **Read** |
| 8 | `doc/PHASE_2_2_READINESS_AND_IMPLEMENTATION_PLAN.md` | **Read** |
| 9 | `doc/DCMP_COMPLETE_PROJECT_PROGRESS_AUDIT.md` | **Read** |

**Implementation sources**

| Source | Status |
| --- | --- |
| `packages/shared-types/src/permissions.ts` | **Read** — 24+41 keys, 4+7 roles, `ROLE_STORE_AUTHORITY` |
| Prisma identity models (`packages/database/prisma/models/02_identity.prisma`) | **Inspected** — tenant-scoped `roles` / `role_permissions` / `user_roles` |
| S17 catalogue seed + C2.1a reports | **Inspected** — no mapping inserts |
| Live `dcmp_c2_rbac` | **Read-only SQL** — counts confirmed |

**Limitation:** Matrix and Master Plan are `.docx`; content was obtained via XML text extraction / prior C2 extracts. No document was missing. No contents were invented for unread sections.

---

## 3. Catalogue verification results

### 3.1 Expected vs live (`dcmp_c2_rbac`)

| Object | Expected | Live |
| --- | --- | --- |
| `public.permissions` | 41 `customer.*` | **41** |
| `public.platform_permissions` | 24 `platform.*` | **24** |
| `public.platform_roles` | 4 Appendix A codes | **4** (`PLATFORM_AUDITOR`, `PLATFORM_OPS_ADMIN`, `PLATFORM_SUPER_ADMIN`, `PLATFORM_SUPPORT`) |
| `public.platform_role_permissions` | 0 before C2.1b | **0** |
| `public.roles` | 0 (org-scoped; bootstrap later) | **0** |
| `public.role_permissions` | 0 | **0** |
| Non-`customer.*` in `permissions` | 0 | **0** (implied by key list) |
| Non-`platform.*` in `platform_permissions` | 0 | **0** |

### 3.2 Baseline role set (11)

**Platform (4):** `PLATFORM_SUPER_ADMIN`, `PLATFORM_OPS_ADMIN`, `PLATFORM_SUPPORT`, `PLATFORM_AUDITOR`  
**Customer (7):** `ORG_OWNER`, `ORG_ADMIN`, `ORG_MANAGER`, `ORG_SUPERVISOR`, `CHECKLIST_AUTHOR`, `EMPLOYEE`, `ORG_AUDITOR`

Matches Matrix Appendix A and C2.0 / D7.

### 3.3 Permission set (65)

Exact keys match `PermissionKey` / `PLATFORM_PERMISSION_KEYS` / `CUSTOMER_PERMISSION_KEYS` in `permissions.ts` and live DB lists. No renames proposed.

---

## 4. Mapping proposal summary

Deliverable: `doc/PHASE_2_2_MILESTONE_C2_1B_ROLE_PERMISSION_MAPPING_PROPOSAL.md`

| Metric | Value (recommended defaults) |
| --- | --- |
| Roles mapped | **11** |
| Permission keys considered | **65** |
| Matrix cells accounted | **715** (11×65), including cross-namespace **N** |
| Proposed Yes mapping rows | **216** (platform **55** + customer **161**; independently verified) |
| Cross-namespace grants | **0** |
| Decision register items | **17** (**17 locked**, **0** open) |

| Role | Locked grants |
| --- | --- |
| PLATFORM_SUPER_ADMIN | 24 |
| PLATFORM_OPS_ADMIN | 14 |
| PLATFORM_SUPPORT | **11** |
| PLATFORM_AUDITOR | 6 |
| ORG_OWNER | 41 |
| ORG_ADMIN | **38** |
| ORG_MANAGER | 29 |
| ORG_SUPERVISOR | 24 |
| CHECKLIST_AUTHOR | 6 |
| EMPLOYEE | 13 |
| ORG_AUDITOR | 10 |

Refines C2.1 preflight §6 with full least-privilege analysis and explicit **P** cells for Conditional matrix symbols.

---

## 5. Ambiguities and security concerns

### 5.1 Highest-priority security decisions

1. **Support must not get customer content by default** — **LOCKED D-C21B-06** / **D-C21B-08**: Support denied approve; Super Admin has request+approve keys; SSA (customer approval, ticket scope, time limit, audit) mandatory for content.
2. **Ops must not silently receive org lifecycle / plan / license manage / security** — Conditional §4 cells default deny.
3. **ORG_ADMIN SoD** — **LOCKED D-C21B-09** (Admin 38; Owner retains governance reserve).
4. **Manager Conditional** checklist/roles/approve/verify — recommended deny.
5. **Exports** for platform/customer auditors — recommended deny until separately granted.
6. **Permission keys ≠ scope** — **LOCKED D-C21B-17**: seed keys in C2.1b; location/team/assignment/own-record scope must be implemented and validated in **C2.3+** before production reliance.

### 5.2 Source conflicts

| Item | Conflict |
| --- | --- |
| Checklist Author publish/archive | §5 **C** vs §10 includes in Author bundle |
| Platform Auditor plans/releases | §4 **R** but catalogue only has `*.manage` |
| §5 “Complete own assigned inspections” | All-dash extract vs mobile **O** + §10 Employee execute — proposal follows §10/mobile/note |

### 5.3 Sensitive permissions requiring PO confirmation

`platform.support.access.approve`, `platform.organizations.*` manage, `platform.plans.manage`, `platform.licenses.manage`, `platform.audit.export`, `customer.roles.manage`, `customer.inspections.approve/reject/reopen`, `customer.audit.export` / `customer.reports.export`.

Full register: `doc/PHASE_2_2_MILESTONE_C2_1B_PRODUCT_OWNER_DECISION_REGISTER.md`.

---

## 6. Database implementation impact (read-only assessment)

| Object | Impact for future C2.1b |
| --- | --- |
| `platform_roles` | Already seeded (4). No change needed for names. |
| `platform_role_permissions` | Insert approved platform bundles (idempotent upsert). Global scope. |
| `platform_permissions` | Read-only reference for FK targets. No catalogue edits. |
| `permissions` | Read-only customer catalogue for FK targets. |
| `roles` | **Cannot** globally seed customer baselines: `organization_id` is required. Need **per-org bootstrap** helper (migrator-only EXECUTE or Nest admin path in later stage). |
| `role_permissions` | Inserted per org role row after bootstrap. Tenant FORCE RLS applies. |
| `user_roles` | Out of C2.1b mapping seed (assignment is separate). |
| Prisma models | Already model composite tenant FKs; no schema change required for mapping rows alone. |
| Seed repeatability | Prefer idempotent `ON CONFLICT DO NOTHING` / upsert by `(role_id, permission_id)`. |
| Audit events | Matrix §12 expects role/permission change audit — wire when mutation APIs exist; migration seed should be ledgered / operator-noted. |
| Grants | C2.1a already granted `dcmp_app` **SELECT-only** on `permissions`. No `platform_*` grants. Mapping inserts should run as migrator, not `dcmp_app`. |
| Existing seed mechanisms | S17 seeded catalogues + empty platform roles only. **No** current mapping seed SQL — C2.1b would add a new stage or controlled seed script after PO approval. |

**Not done in this preflight:** migrations, grants, inserts, bootstrap functions, Nest guards.

---

## 7. Recommended implementation sequence (after PO approval)

1. Product owner completes decision register (Accept recommended / alternative / custom).
2. Freeze approved 11×65 matrix revision in a short “C2.1b mapping lock” note.
3. Separate PO **execution** authorization for C2.1b only.
4. Author reviewed SQL/seed for `platform_role_permissions` on `dcmp_c2_rbac`.
5. Author org bootstrap helper that creates 7 roles + `role_permissions` per organization.
6. Validate on `dcmp_c2_rbac` only; protect prior DBs.
7. Stop before C2.2 (resolver/PermissionsGuard) unless separately authorized.

---

## 8. Blockers and dependencies

| Blocker | Status |
| --- | --- |
| Product-owner mapping sign-off | **COMPLETE** — all D-C21B-01…17 locked |
| Decision register D-C21B-01…17 | **COMPLETE** — **17 locked** (01–17); **0 open** |
| Separate C2.1b implementation authorization | **Still required** before mapping inserts |
| Org role bootstrap design (tenant NOT NULL) | Design known; implement after mapping lock + apply auth |
| Scope evaluator / SSA runtime | Required for safe use of S/O/Support keys — **C2.3+** (**LOCKED D-C21B-17**), not C2.1b |
| C2.2 PermissionsGuard | Not a C2.1b dependency; must not start early |

**Non-blockers:** Catalogue seed (done), SELECT grant (done), role name seed for platform (done), mapping PO decisions (done).

---

## 9. Working-tree / mutation statement

| Item | Result |
| --- | --- |
| Documents created | Mapping proposal, decision register, this preflight |
| SQL / Prisma / shared-types / Nest | **Unchanged** |
| Database writes | **None** (read-only SELECT for verification) |
| Git add/commit/push/reset/clean/stash | **None** |
| AWS / KMS / SES | **None** |

---

## 10. Final recommendation

**MAPPING DECISIONS COMPLETE — NOT IMPLEMENTATION AUTHORIZATION**

All 17 PO mapping decisions are locked. Independently verified Yes mappings: **216**. Stop. Await a **separate** explicit authorization before C2.1b mapping inserts / bootstrap implementation. Final baseline: `doc/PHASE_2_2_MILESTONE_C2_1B_FINAL_MAPPING_LOCK.md`.
