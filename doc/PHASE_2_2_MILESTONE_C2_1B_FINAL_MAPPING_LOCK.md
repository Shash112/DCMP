# Phase 2.2 Milestone C2.1b — Final Role→Permission Mapping Lock

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Status | **MAPPING BASELINE LOCKED** (Product Owner decisions complete) |
| Implementation authorization | **Not granted** — await separate explicit PO authorization before inserts |
| Source decisions | D-C21B-01 through D-C21B-17 (all LOCKED) |
| Companions | `PHASE_2_2_MILESTONE_C2_1B_PRODUCT_OWNER_DECISION_REGISTER.md`, `…_ROLE_PERMISSION_MAPPING_PROPOSAL.md`, `…_PREFLIGHT_REPORT.md` |
| Catalogue authority | Matrix v1.0 §7 / Appendix A; `packages/shared-types/src/permissions.ts` |

---

## 1. Approval status

All **17** Product Owner mapping decisions are **LOCKED**. This document freezes the C2.1b role→permission baseline for subsequent implementation planning.

**This lock does not authorize:**

- Inserting `platform_role_permissions` or `role_permissions` rows
- Creating/applying migrations
- Org role bootstrap execution
- PermissionsGuard / C2.2 runtime authorization
- Any database or application code changes

---

## 2. Locked Product Owner decisions (D-C21B-01…17)

| ID | Locked outcome |
| --- | --- |
| **D-C21B-01** | `PLATFORM_OPS_ADMIN`: **Deny** `organizations.create/update/suspend` |
| **D-C21B-02** | `PLATFORM_OPS_ADMIN`: **Deny** `plans.manage`, `licenses.manage`; retain `licenses.read` + operational logs; manage exclusive to Super Admin |
| **D-C21B-03** | `PLATFORM_OPS_ADMIN`: **Deny** `audit.export`, `security.manage`; retain `audit.read`; security exclusive to Super Admin |
| **D-C21B-04** | `PLATFORM_OPS_ADMIN`: **Grant** `organizations.read` (same Ops approval as D-C21B-01) |
| **D-C21B-05** | `PLATFORM_SUPPORT`: **Deny** `devices.manage`, `logs.infrastructure.read`; retain `devices.read` + app/license/device logs + monitoring (matrix also retains `audit.read` per §4 **R**) |
| **D-C21B-06** | `PLATFORM_SUPPORT`: **Deny** `support.access.approve`; retain `support.access.request`; approve stays Super Admin under SSA |
| **D-C21B-07** | `PLATFORM_AUDITOR`: **Deny** `audit.export`; retain read-only set; do **not** grant `plans.manage`/`releases.manage` as read substitutes; accept `plans.read`/`releases.read` catalogue gap |
| **D-C21B-08** | `PLATFORM_SUPER_ADMIN`: **Grant** `support.access.request` + `support.access.approve`; content remains SSA-gated (customer approval, ticket scope, time limit, audit) |
| **D-C21B-09** | Owner-only governance reserve: `settings.update`, `roles.manage`, `inspections.reopen`; `ORG_ADMIN` gets 38 operational keys |
| **D-C21B-10** | `ORG_MANAGER`: **Deny** `roles.manage`, checklist create/update/publish/archive, inspections review/approve/reject, `issues.verify`; retain `roles.read` + `checklists.read` |
| **D-C21B-11** | `ORG_MANAGER`: **Grant** `settings.read`; **Deny** `settings.update` |
| **D-C21B-12** | `ORG_SUPERVISOR`: **Grant** assignments create/update/cancel, `schedules.manage`, execute/submit, evidence.upload (own work); scope C2.3+ |
| **D-C21B-13** | `CHECKLIST_AUTHOR`: **Grant** `checklists.publish` + `checklists.archive` per Matrix §10; workflow controls may still apply |
| **D-C21B-14** | `EMPLOYEE`: **Grant** `inspections.read`, `issues.manage`, `audit.read` (own records / permitted participation); scope C2.3+ |
| **D-C21B-15** | `ORG_AUDITOR`: **Deny** `reports.export` + `audit.export`; retain `reports.read` + `audit.read`; remains read-only |
| **D-C21B-16** | `inspections.reopen`: Owner **Y** only; all other customer baseline roles **N** (resolved by D-C21B-09) |
| **D-C21B-17** | Seed approved Manager/Supervisor/Employee/Auditor keys in C2.1b as action-type grants only; location/team/assignment/own-record scope mandatory in **C2.3+** before production reliance |

---

## 3. Catalogue verification

| Item | Count | Codes / namespaces |
| --- | --- | --- |
| Platform roles | **4** | `PLATFORM_SUPER_ADMIN`, `PLATFORM_OPS_ADMIN`, `PLATFORM_SUPPORT`, `PLATFORM_AUDITOR` |
| Customer roles | **7** | `ORG_OWNER`, `ORG_ADMIN`, `ORG_MANAGER`, `ORG_SUPERVISOR`, `CHECKLIST_AUTHOR`, `EMPLOYEE`, `ORG_AUDITOR` |
| Total roles | **11** | Appendix A |
| Platform permissions | **24** | `platform.*` |
| Customer permissions | **41** | `customer.*` |
| Total permissions | **65** | Matrix §7 / `permissions.ts` |
| Matrix cells | **715** | 11 × 65 |

No renames, additions, or removals of official role codes or permission keys.

---

## 4. Independently verified grant totals

| Role | Namespace | Yes grants |
| --- | --- | --- |
| `PLATFORM_SUPER_ADMIN` | platform | **24** |
| `PLATFORM_OPS_ADMIN` | platform | **14** |
| `PLATFORM_SUPPORT` | platform | **11** |
| `PLATFORM_AUDITOR` | platform | **6** |
| `ORG_OWNER` | customer | **41** |
| `ORG_ADMIN` | customer | **38** |
| `ORG_MANAGER` | customer | **29** |
| `ORG_SUPERVISOR` | customer | **24** |
| `CHECKLIST_AUTHOR` | customer | **6** |
| `EMPLOYEE` | customer | **13** |
| `ORG_AUDITOR` | customer | **10** |
| **Platform subtotal** | | **55** |
| **Customer subtotal** | | **161** |
| **Overall Yes mappings** | | **216** |

### Validation note (prior 215 discrepancy)

Earlier summary totals reported **215** / Support **10** / platform **54**. Independent cell count of the locked matrix found Support **Y** for `platform.audit.read` (Matrix §4 = **R** for Support). Corrected totals: Support **11**, platform **55**, overall **216**. Companion docs updated to match.

### Cross-namespace denials

| Set | Cells | Grants |
| --- | --- | --- |
| Platform roles × `customer.*` | 4 × 41 = **164** | **0** Yes (all N) |
| Customer roles × `platform.*` | 7 × 24 = **168** | **0** Yes (all N) |
| Cross-namespace total | **332** | **0** Yes |

Remaining same-namespace denials: 715 − 216 − 332 = **167** N cells within-namespace.

**Remaining P cells:** **0**

---

## 5. Final mapping matrix — Platform (4 × 24)

| Permission key | PLATFORM_SUPER_ADMIN | PLATFORM_OPS_ADMIN | PLATFORM_SUPPORT | PLATFORM_AUDITOR |
| --- | --- | --- | --- | --- |
| `platform.dashboard.read` | Y | Y | Y | Y |
| `platform.organizations.read` | Y | Y | N | Y |
| `platform.organizations.create` | Y | N | N | N |
| `platform.organizations.update` | Y | N | N | N |
| `platform.organizations.suspend` | Y | N | N | N |
| `platform.admins.manage` | Y | N | N | N |
| `platform.plans.manage` | Y | N | N | N |
| `platform.licenses.read` | Y | Y | Y | Y |
| `platform.licenses.manage` | Y | N | N | N |
| `platform.devices.read` | Y | Y | Y | Y |
| `platform.devices.manage` | Y | Y | N | N |
| `platform.releases.manage` | Y | Y | N | N |
| `platform.monitoring.read` | Y | Y | Y | Y |
| `platform.logs.read` | Y | Y | Y | N |
| `platform.logs.error.read` | Y | Y | Y | N |
| `platform.logs.infrastructure.read` | Y | Y | N | N |
| `platform.license.logs.read` | Y | Y | Y | N |
| `platform.device.logs.read` | Y | Y | Y | N |
| `platform.support.manage` | Y | Y | Y | N |
| `platform.support.access.request` | Y | N | Y | N |
| `platform.support.access.approve` | Y | N | N | N |
| `platform.audit.read` | Y | Y | Y | Y |
| `platform.audit.export` | Y | N | N | N |
| `platform.security.manage` | Y | N | N | N |

### Cross-namespace (platform roles × customer permissions)

All **164** cells = **N**.

---

## 6. Final mapping matrix — Customer (7 × 41)

| Permission key | ORG_OWNER | ORG_ADMIN | ORG_MANAGER | ORG_SUPERVISOR | CHECKLIST_AUTHOR | EMPLOYEE | ORG_AUDITOR |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `customer.dashboard.read` | Y | Y | Y | Y | N | Y | Y |
| `customer.settings.read` | Y | Y | Y | N | N | N | N |
| `customer.settings.update` | Y | N | N | N | N | N | N |
| `customer.locations.manage` | Y | Y | Y | N | N | N | N |
| `customer.departments.manage` | Y | Y | Y | N | N | N | N |
| `customer.assets.manage` | Y | Y | Y | N | N | N | N |
| `customer.users.read` | Y | Y | Y | N | N | N | N |
| `customer.users.invite` | Y | Y | Y | N | N | N | N |
| `customer.users.update` | Y | Y | Y | N | N | N | N |
| `customer.users.deactivate` | Y | Y | Y | N | N | N | N |
| `customer.roles.read` | Y | Y | Y | N | N | N | N |
| `customer.roles.manage` | Y | N | N | N | N | N | N |
| `customer.checklists.read` | Y | Y | Y | Y | Y | Y | Y |
| `customer.checklists.create` | Y | Y | N | N | Y | N | N |
| `customer.checklists.update` | Y | Y | N | N | Y | N | N |
| `customer.checklists.publish` | Y | Y | N | N | Y | N | N |
| `customer.checklists.archive` | Y | Y | N | N | Y | N | N |
| `customer.assignments.read` | Y | Y | Y | Y | N | Y | N |
| `customer.assignments.create` | Y | Y | Y | Y | N | N | N |
| `customer.assignments.update` | Y | Y | Y | Y | N | N | N |
| `customer.assignments.cancel` | Y | Y | Y | Y | N | N | N |
| `customer.schedules.manage` | Y | Y | Y | Y | N | N | N |
| `customer.inspections.read` | Y | Y | Y | Y | N | Y | Y |
| `customer.inspections.execute` | Y | Y | Y | Y | N | Y | N |
| `customer.inspections.submit` | Y | Y | Y | Y | N | Y | N |
| `customer.inspections.review` | Y | Y | N | Y | N | N | N |
| `customer.inspections.approve` | Y | Y | N | Y | N | N | N |
| `customer.inspections.reject` | Y | Y | N | Y | N | N | N |
| `customer.inspections.reopen` | Y | N | N | N | N | N | N |
| `customer.inspection.evidence.read` | Y | Y | Y | Y | N | Y | Y |
| `customer.inspection.evidence.upload` | Y | Y | Y | Y | N | Y | N |
| `customer.issues.read` | Y | Y | Y | Y | N | Y | Y |
| `customer.issues.manage` | Y | Y | Y | Y | N | Y | N |
| `customer.issues.verify` | Y | Y | N | Y | N | N | N |
| `customer.audit.read` | Y | Y | Y | Y | N | Y | Y |
| `customer.audit.export` | Y | Y | N | N | N | N | N |
| `customer.reports.read` | Y | Y | Y | Y | N | N | Y |
| `customer.reports.export` | Y | Y | Y | Y | N | N | N |
| `customer.notifications.manage` | Y | Y | Y | Y | Y | Y | Y |
| `customer.activity.read` | Y | Y | Y | Y | N | Y | Y |
| `customer.license.read` | Y | Y | Y | Y | N | N | Y |


### Cross-namespace (customer roles × platform permissions)

All **168** cells = **N**.

---

## 7. Security boundaries (locked)

| Boundary | Rule |
| --- | --- |
| Owner governance reserve | Only `ORG_OWNER`: `settings.update`, `roles.manage`, `inspections.reopen` |
| Platform vs customer | Namespaces never mixed in baseline mappings |
| Support content access | No default customer business content; `support.access.approve` Super Admin only; SSA mandatory (customer approval, ticket scope, time limit, audit) |
| Ops commercial / lifecycle / security | Denied manage keys per D-C21B-01…03; org read only |
| Platform Auditor | Read-only; no export; no plans/releases manage substitutes |
| ORG_AUDITOR | Read-only; no report/audit export |
| Manager SoD | No role manage, checklist mutate/publish, approve/reject/review, issue verify |
| Resource scope | Keys = action types only (**D-C21B-17**); location/team/assignment/own-record scope = **C2.3+** prerequisite for production |

---

## 8. C2.3+ and other dependencies

| Dependency | Required before |
| --- | --- |
| Location / team / assignment / own-record scope evaluators | Production reliance on Manager / Supervisor / Employee / Auditor scoped keys |
| SSA runtime for support content | Any use of Super Admin approve / Support content access |
| Org role bootstrap (`roles.organization_id` NOT NULL) | Customer baseline role+mapping seed per organization |
| Separate C2.1b implementation authorization | Any mapping inserts / migration / bootstrap apply |
| C2.2 PermissionsGuard / resolvers | Runtime enforcement (not part of C2.1b mapping seed) |

---

## 9. Implementation exclusions

Until separately authorized, do **not**:

1. Insert into `platform_role_permissions` or `role_permissions`
2. Create or apply migrations
3. Modify SQL, Prisma, NestJS, shared-types, or tests
4. Implement PermissionsGuard, role APIs, or `/auth/me` permission wiring
5. Touch protected databases or perform AWS/KMS/Git write operations

---

## 10. Prerequisites for C2.1b implementation (when authorized)

1. Explicit Product Owner implementation authorization prompt
2. Reviewed idempotent seed SQL for platform mappings on `dcmp_c2_rbac` only
3. Org bootstrap helper design for 7 customer roles + mappings per organization
4. Validation probes confirming 216 Yes mappings (or exact approved revision) and zero cross-namespace grants
5. Stop before C2.2 unless separately authorized

---

## 11. Stop

**MAPPING BASELINE LOCKED.** No database or runtime changes performed by this document. Await separate explicit Product Owner authorization for C2.1b implementation.
