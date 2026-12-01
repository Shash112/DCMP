# Phase 2.2 Milestone C2.1b — Role→Permission Mapping Proposal

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Status | **Proposal — all PO decisions locked (D-C21B-01…17); not implementation authorization** |
| Catalogue lock | C2.0 / C2.1a (65 keys, 11 roles) |
| Companion decision register | `doc/PHASE_2_2_MILESTONE_C2_1B_PRODUCT_OWNER_DECISION_REGISTER.md` |
| Companion preflight | `doc/PHASE_2_2_MILESTONE_C2_1B_PREFLIGHT_REPORT.md` |
| Implementation | **Not authorized** by this document |

---

## 1. Purpose and constraints

This document proposes the complete baseline role→permission mapping for DCMP RBAC before any `platform_role_permissions` or customer `role_permissions` rows are inserted.

**Hard rules**

- Platform roles use only `platform.*` keys.
- Customer roles use only `customer.*` keys.
- No silent rename/add/remove of official keys or role codes.
- Matrix §10 bundles were representative; §4/§5 A/S/O/R/C/— ambiguities are resolved by locked D-C21B-01…17. No remaining **P** cells.
- Permission-key grant ≠ resource scope. Scope (location/team/own-record/SSA) is enforced later (C2.3+).
- No role inheritance assumed.

**Cell legend (final lock)**

| Code | Meaning |
| --- | --- |
| **Y** | Grant (locked) |
| **N** | Deny (locked) |

All prior **P** cells resolved via D-C21B-01…17. See `doc/PHASE_2_2_MILESTONE_C2_1B_FINAL_MAPPING_LOCK.md`.

---

## 2. Catalogue verification

Live read-only check on `dcmp_c2_rbac` (2026-11-24) and TypeScript `packages/shared-types/src/permissions.ts`:

| Catalogue | Expected | Live DB | TS |
| --- | --- | --- | --- |
| Customer permissions (`public.permissions`) | 41 | **41** | 41 |
| Platform permissions (`public.platform_permissions`) | 24 | **24** | 24 |
| Platform roles (`public.platform_roles`) | 4 | **4** | 4 |
| Platform role-permission rows | 0 (pre-C2.1b) | **0** | n/a |
| Customer `roles` / `role_permissions` | 0 (org bootstrap deferred) | **0** / **0** | n/a |

### 2.1 Platform roles (Appendix A)

| Code | Name | Category |
| --- | --- | --- |
| `PLATFORM_SUPER_ADMIN` | Platform Super Admin | Platform |
| `PLATFORM_OPS_ADMIN` | Platform Operations Admin | Platform |
| `PLATFORM_SUPPORT` | Platform Support Agent | Platform |
| `PLATFORM_AUDITOR` | Platform Auditor | Platform |

### 2.2 Customer roles (Appendix A)

| Code | Name | Category |
| --- | --- | --- |
| `ORG_OWNER` | Customer Owner | Customer |
| `ORG_ADMIN` | Customer Admin | Customer |
| `ORG_MANAGER` | Manager | Customer |
| `ORG_SUPERVISOR` | Supervisor / Reviewer | Customer |
| `CHECKLIST_AUTHOR` | Checklist Author | Customer |
| `EMPLOYEE` | Employee / Inspector | Customer |
| `ORG_AUDITOR` | Read-only Auditor | Customer |

### 2.3 Permission keys (Matrix §7 order)

**Platform (24):**  
`platform.dashboard.read`, `platform.organizations.read`, `platform.organizations.create`, `platform.organizations.update`, `platform.organizations.suspend`, `platform.admins.manage`, `platform.plans.manage`, `platform.licenses.read`, `platform.licenses.manage`, `platform.devices.read`, `platform.devices.manage`, `platform.releases.manage`, `platform.monitoring.read`, `platform.logs.read`, `platform.logs.error.read`, `platform.logs.infrastructure.read`, `platform.license.logs.read`, `platform.device.logs.read`, `platform.support.manage`, `platform.support.access.request`, `platform.support.access.approve`, `platform.audit.read`, `platform.audit.export`, `platform.security.manage`

**Customer (41):**  
`customer.dashboard.read`, `customer.settings.read`, `customer.settings.update`, `customer.locations.manage`, `customer.departments.manage`, `customer.assets.manage`, `customer.users.read`, `customer.users.invite`, `customer.users.update`, `customer.users.deactivate`, `customer.roles.read`, `customer.roles.manage`, `customer.checklists.read`, `customer.checklists.create`, `customer.checklists.update`, `customer.checklists.publish`, `customer.checklists.archive`, `customer.assignments.read`, `customer.assignments.create`, `customer.assignments.update`, `customer.assignments.cancel`, `customer.schedules.manage`, `customer.inspections.read`, `customer.inspections.execute`, `customer.inspections.submit`, `customer.inspections.review`, `customer.inspections.approve`, `customer.inspections.reject`, `customer.inspections.reopen`, `customer.inspection.evidence.read`, `customer.inspection.evidence.upload`, `customer.issues.read`, `customer.issues.manage`, `customer.issues.verify`, `customer.audit.read`, `customer.audit.export`, `customer.reports.read`, `customer.reports.export`, `customer.notifications.manage`, `customer.activity.read`, `customer.license.read`

---

## 3. Proposed mapping totals (recommended seed)

Assuming product-owner accepts all register **Recommended** options:

| Role | Namespace | Recommended grants | Notes |
| --- | --- | --- | --- |
| `PLATFORM_SUPER_ADMIN` | platform | **24** | All platform keys; SSA runtime still mandatory for content |
| `PLATFORM_OPS_ADMIN` | platform | **14** | Ops/monitoring; no lifecycle/plan/security manage |
| `PLATFORM_SUPPORT` | platform | **11** | Support + diagnostics + audit.read; no approve; no content |
| `PLATFORM_AUDITOR` | platform | **6** | Read-only metadata/audit; no export |
| `ORG_OWNER` | customer | **41** | Full customer catalogue in own org |
| `ORG_ADMIN` | customer | **38** | Operational keys; governance reserve Owner-only (**LOCKED D-C21B-09**) |
| `ORG_MANAGER` | customer | **29** | Ops + schedule; C-family admin/approve denied |
| `ORG_SUPERVISOR` | customer | **24** | Assign + review/approve + own execute |
| `CHECKLIST_AUTHOR` | customer | **6** | Checklist CRUD + notifications |
| `EMPLOYEE` | customer | **13** | Own assignment/execution path |
| `ORG_AUDITOR` | customer | **10** | Read-only; exports denied |
| **Total mapping rows** | | **216** | Platform **55** + Customer 161 (independently verified) |

Cross-namespace cells are all **N** (structurally 4×41 + 7×24 = 332 deny cells).

---

## 4. Role summaries

### 4.1 `PLATFORM_SUPER_ADMIN`

| Field | Content |
| --- | --- |
| Category | Platform |
| Assigned (recommended) | All **24** `platform.*` |
| Boundary | Full platform governance. Exceptional customer-content access remains **separately gated** by support-access policy (Matrix §4 footnote + §10). |
| Intentionally excluded | All `customer.*` |
| Locked | **D-C21B-08** Grant `support.access.request` + `support.access.approve`; SSA mandatory for actual content access |
| Unresolved | None for Super Admin support-access keys |

### 4.2 `PLATFORM_OPS_ADMIN`

| Field | Content |
| --- | --- |
| Category | Platform |
| Assigned (recommended) | `dashboard.read`, `organizations.read`, `licenses.read`, `devices.read`, `devices.manage`, `releases.manage`, `monitoring.read`, `logs.read`, `logs.error.read`, `logs.infrastructure.read`, `license.logs.read`, `device.logs.read`, `support.manage`, `audit.read` (**14**) |
| Boundary | Day-2 operations, devices, releases, monitoring/logs. Not commercial lifecycle or security settings by default. |
| Intentionally excluded | `organizations.create/update/suspend` (**LOCKED D-C21B-01**), `admins.manage`, `plans.manage` / `licenses.manage` (**LOCKED D-C21B-02**), `security.manage` / `audit.export` (**LOCKED D-C21B-03**), support access request/approve |
| Locked | **D-C21B-01** Deny create/update/suspend; **D-C21B-02** Deny plans/licenses manage; **D-C21B-03** Deny audit.export + security.manage (retain `audit.read`); **D-C21B-04** Grant `organizations.read` |
| Unresolved | None for Ops commercial/lifecycle/security/export set |

### 4.3 `PLATFORM_SUPPORT`

| Field | Content |
| --- | --- |
| Category | Platform |
| Assigned (locked) | `dashboard.read`, `support.manage`, `support.access.request`, `licenses.read`, `devices.read`, `license.logs.read`, `device.logs.read`, `logs.read`, `logs.error.read`, `monitoring.read`, `audit.read` (**11**) |
| Boundary | Tickets + technical diagnostics. **No** default customer inspection/business content. |
| Intentionally excluded | Org lifecycle, plans, releases, `devices.manage` / infra logs (**LOCKED D-C21B-05**), `support.access.approve` (**LOCKED D-C21B-06**), audit export, security |
| Locked | **D-C21B-05** Deny `devices.manage` + `logs.infrastructure.read`; **D-C21B-06** Deny `support.access.approve` (retain `support.access.request`); SSA for Super Admin approve confirmed via **D-C21B-08** |
| Unresolved | None for Support device/log/approve set |
| Sensitive | Support access to customer content requires customer approval, scope, time limit, audit (Matrix §8) |

### 4.4 `PLATFORM_AUDITOR`

| Field | Content |
| --- | --- |
| Category | Platform |
| Assigned (recommended) | `dashboard.read`, `organizations.read`, `licenses.read`, `devices.read`, `monitoring.read`, `audit.read` (**6**) |
| Boundary | Read-only platform control evidence. No modification. |
| Intentionally excluded | All manage/create/suspend/export/support-approve keys; **no** `plans.manage` / `releases.manage` as read substitutes |
| Locked | **D-C21B-07** Deny `audit.export`; retain read-only set; accept `plans.read` / `releases.read` catalogue gap |
| Unresolved | None for Auditor export / plans-releases gap |

### 4.5 `ORG_OWNER`

| Field | Content |
| --- | --- |
| Category | Customer |
| Assigned (recommended) | All **41** `customer.*` |
| Boundary | Full tenant administration within own organization, including governance reserve. Platform entitlements change remains platform-side (Matrix §5 last row —). |
| Intentionally excluded | All `platform.*` |
| Locked | Sole recipient of governance reserve under **D-C21B-09** / **D-C21B-16** (`settings.update`, `roles.manage`, `inspections.reopen`) |
| Unresolved | Self-approval policy is runtime SoD (not a mapping-key gap) |

### 4.6 `ORG_ADMIN`

| Field | Content |
| --- | --- |
| Category | Customer |
| Assigned (locked SoD) | **38** operational `customer.*` keys |
| Boundary | Tenant operations (users, checklists, assignments, inspections, issues, audit/reports) without Owner-reserved governance. No platform licensing administration. |
| Intentionally excluded | All `platform.*`; plus governance reserve: `customer.settings.update`, `customer.roles.manage`, `customer.inspections.reopen` |
| Locked | **D-C21B-09** Accept alternative — Admin ≠ full Owner clone |
| Unresolved | None for Admin vs Owner catalogue split |

### 4.7 `ORG_MANAGER`

| Field | Content |
| --- | --- |
| Category | Customer |
| Assigned (recommended) | See §6.2 (**29** keys) |
| Boundary | Scoped org operations: locations/users/assignments/schedules/issues/reports. Not role designer, checklist publisher, or default approver. |
| Intentionally excluded | `settings.update`, `roles.manage`, checklist mutate/publish/archive, `inspections.review/approve/reject/reopen`, `issues.verify`, `audit.export` |
| Locked | **D-C21B-10** Deny listed C-family keys; retain `roles.read` + `checklists.read`; **D-C21B-11** Grant `settings.read`, Deny `settings.update`; **D-C21B-17** seed keys now, scope in C2.3+ |
| Unresolved | None for Manager mapping decisions |
| Scope note | Many §5 cells are **S** — keys authorize capability only; location/team/assignment/own-record scope is **C2.3+** (**LOCKED D-C21B-17**) |

### 4.8 `ORG_SUPERVISOR`

| Field | Content |
| --- | --- |
| Category | Customer |
| Assigned (recommended) | See §6.2 (**24** keys) |
| Boundary | Field supervision: assignments/schedules, review/approve/reject, issue verify, own execute/submit/upload when assigned. |
| Intentionally excluded | Org settings, user/role admin, checklist authoring, reopen, audit export |
| Locked | **D-C21B-12** Grant assignment create/update/cancel, schedules.manage, execute/submit, evidence.upload (own work); scope C2.3+; **D-C21B-17** seed keys now |
| Unresolved | None for Supervisor mapping decisions |

### 4.9 `CHECKLIST_AUTHOR`

| Field | Content |
| --- | --- |
| Category | Customer |
| Assigned (recommended) | `checklists.read/create/update/publish/archive`, `notifications.manage` (**6**) |
| Boundary | Template authorship only; no automatic inspection/employee access (§10). |
| Intentionally excluded | Assignments, inspections, issues, users, audit/reports (except none), org admin |
| Locked | **D-C21B-13** Grant `checklists.publish` + `checklists.archive` per §10; workflow/approval controls may still apply |
| Unresolved | None for Author publish/archive |

### 4.10 `EMPLOYEE`

| Field | Content |
| --- | --- |
| Category | Customer |
| Assigned (recommended) | See §6.2 (**13** keys) |
| Boundary | Own assigned work: execute/submit/evidence, own history, light issue participation. |
| Intentionally excluded | Approve/reject/reopen, checklist mutate, user/role admin, exports, license read |
| Locked | **D-C21B-14** Grant `inspections.read`, `issues.manage`, `audit.read` for own records / permitted participation; own-record scope C2.3+; **D-C21B-17** seed keys now |
| Unresolved | None for Employee mapping decisions |

### 4.11 `ORG_AUDITOR`

| Field | Content |
| --- | --- |
| Category | Customer |
| Assigned (recommended) | See §6.2 (**10** keys) |
| Boundary | Read-only inspection/audit/report visibility; no mutations; exports separate. |
| Intentionally excluded | All mutate keys; `reports.export`; `audit.export` |
| Locked | **D-C21B-15** Deny `reports.export` + `audit.export`; retain `reports.read` + `audit.read`; remains read-only; **D-C21B-17** seed keys now, scope in C2.3+ |
| Unresolved | None for ORG_AUDITOR mapping decisions |

---

## 5. Complete matrix — Platform roles × platform permissions (4 × 24)

Columns: SA = Super Admin, OPS = Ops Admin, SUP = Support, AUD = Platform Auditor.

| Permission key | SA | OPS | SUP | AUD | Source justification | Security rationale | Ambiguity |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `platform.dashboard.read` | Y | Y | Y | Y | §4 View dashboard A/A/A/R | Minimal operational visibility | |
| `platform.organizations.read` | Y | **Y** | N | Y | §4 tenant R for Auditor; Ops PO-locked | Read ≠ lifecycle | **LOCKED D-C21B-04** |
| `platform.organizations.create` | Y | **N** | N | N | §4 Create tenant A/C/—/R | Lifecycle is high blast radius | **LOCKED D-C21B-01** |
| `platform.organizations.update` | Y | **N** | N | N | §4 edit tenant A/C/—/R | Same | **LOCKED D-C21B-01** |
| `platform.organizations.suspend` | Y | **N** | N | N | §4 suspend A/C/—/R | Same | **LOCKED D-C21B-01** |
| `platform.admins.manage` | Y | N | N | N | §4 Manage admins A/—/—/R | Super Admin only | |
| `platform.plans.manage` | Y | **N** | N | **N** | §4 plans A/C/—/R; Super Admin exclusive | Not a read substitute for Auditor | **LOCKED D-C21B-02**; **LOCKED D-C21B-07** (Auditor) |
| `platform.licenses.read` | Y | Y | Y | Y | §4 view license A/A/S/R | Diagnostics without revoke | Retained for Ops (D-C21B-02) |
| `platform.licenses.manage` | Y | **N** | N | N | §4 create/revoke A/C/—/R; Super Admin exclusive | Entitlement integrity | **LOCKED D-C21B-02** |
| `platform.devices.read` | Y | Y | Y | Y | §4/§10 device diagnostics | Read device metadata | |
| `platform.devices.manage` | Y | Y | **N** | N | §4 deactivate A/A/C/R | Support deactivate denied | **LOCKED D-C21B-05** |
| `platform.releases.manage` | Y | Y | N | **N** | §4 release + min version A/A/—/R; §10 if delegated | Ops owns release metadata; not Auditor read substitute | **LOCKED D-C21B-07** (Auditor) |
| `platform.monitoring.read` | Y | Y | Y | Y | §4 infra health A/A/S/R | Ops/support/audit visibility | |
| `platform.logs.read` | Y | Y | Y | N | §10 selected logs for Ops/Support | Auditor limited to metadata | |
| `platform.logs.error.read` | Y | Y | Y | N | §4 technical errors A/A/S/R | Support diagnostics | |
| `platform.logs.infrastructure.read` | Y | Y | **N** | N | §4 infra S for Support | Narrow Support log classes | **LOCKED D-C21B-05** |
| `platform.license.logs.read` | Y | Y | Y | N | §10 Ops/Support diagnostics | License troubleshooting | |
| `platform.device.logs.read` | Y | Y | Y | N | §10 Ops/Support diagnostics | Device troubleshooting | |
| `platform.support.manage` | Y | Y | Y | N | §4 tickets A/A/A/R | Ticket workflow ≠ content ACL | Auditor R without write key |
| `platform.support.access.request` | **Y** | N | Y | N | Needed to open SSA workflow | Request ≠ approve ≠ content | **LOCKED D-C21B-08** (SA) |
| `platform.support.access.approve` | **Y** | N | **N** | N | §4 Grant access A\*/—/—/— | Super Admin only; SSA mandatory | **LOCKED D-C21B-06** (Support deny); **LOCKED D-C21B-08** (SA grant + SSA) |
| `platform.audit.read` | Y | Y | Y | Y | §4 view admin audit A/R/R/R | Audit without export | |
| `platform.audit.export` | Y | **N** | N | **N** | §4 export A/C/—/C | Export is sensitive | **LOCKED D-C21B-03** (Ops); **LOCKED D-C21B-07** (Auditor) |
| `platform.security.manage` | Y | **N** | N | N | §4 Change security A/—/—/— | Super Admin exclusive | **LOCKED D-C21B-03** |

All cells are final **Y** / **N** (no remaining **P**). All platform roles × all `customer.*` keys: **N** (omitted from table; 4×41 = 164 cells).

---

## 6. Complete matrix — Customer roles × customer permissions (7 × 41)

Columns: OWN, ADM, MGR, SUPV, AUTH, EMP, CAUD.

### 6.1 Organization and access

| Permission key | OWN | ADM | MGR | SUPV | AUTH | EMP | CAUD | Source / rationale | Ambiguity |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `customer.dashboard.read` | Y | Y | Y | Y | N | Y | Y | §5 View dashboard | Auth — |
| `customer.settings.read` | Y | Y | **Y** | N | N | N | N | Manager operational context view | **LOCKED D-C21B-11** |
| `customer.settings.update` | Y | **N** | **N** | N | N | N | N | §5 Manage profile A/A/—; Owner-only governance; Manager cannot modify | **LOCKED D-C21B-09** (Admin); **LOCKED D-C21B-11** (Manager) |
| `customer.locations.manage` | Y | Y | Y | N | N | N | N | §5 locations S for Manager | Scope later |
| `customer.departments.manage` | Y | Y | Y | N | N | N | N | §5 departments S | Scope later |
| `customer.assets.manage` | Y | Y | Y | N | N | N | N | §5 assets S | Scope later |
| `customer.users.read` | Y | Y | Y | N | N | N | N | Implied by invite/update S | |
| `customer.users.invite` | Y | Y | Y | N | N | N | N | §5 create/invite S | |
| `customer.users.update` | Y | Y | Y | N | N | N | N | §5 users S | |
| `customer.users.deactivate` | Y | Y | Y | N | N | N | N | §5 deactivate S | |
| `customer.roles.read` | Y | Y | Y | N | N | N | N | Manager needs visibility; manage is C | |
| `customer.roles.manage` | Y | **N** | **N** | N | N | N | N | §5 Assign roles C; Owner-only governance | **LOCKED D-C21B-09**; **LOCKED D-C21B-10** (Manager) |

### 6.2 Checklist and assignment

| Permission key | OWN | ADM | MGR | SUPV | AUTH | EMP | CAUD | Source / rationale | Ambiguity |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `customer.checklists.read` | Y | Y | Y | Y | Y | Y | Y | §5 View templates | |
| `customer.checklists.create` | Y | Y | **N** | N | Y | N | N | §5 create A/A/C/—/A | **LOCKED D-C21B-10** (Manager) |
| `customer.checklists.update` | Y | Y | **N** | N | Y | N | N | Draft edit with create | **LOCKED D-C21B-10** (Manager) |
| `customer.checklists.publish` | Y | Y | **N** | N | **Y** | N | N | §10 Author bundle; §5 C overridden by PO | **LOCKED D-C21B-10** (Manager); **LOCKED D-C21B-13** (Author) |
| `customer.checklists.archive` | Y | Y | **N** | N | **Y** | N | N | Same | **LOCKED D-C21B-10** (Manager); **LOCKED D-C21B-13** (Author) |
| `customer.assignments.read` | Y | Y | Y | Y | N | Y | N | §10 Employee own assignment read | |
| `customer.assignments.create` | Y | Y | Y | **Y** | N | N | N | §5 Create/manage A/A/A/S | **LOCKED D-C21B-12** (Supervisor) |
| `customer.assignments.update` | Y | Y | Y | **Y** | N | N | N | Same | **LOCKED D-C21B-12** (Supervisor) |
| `customer.assignments.cancel` | Y | Y | Y | **Y** | N | N | N | Manage includes cancel | **LOCKED D-C21B-12** (Supervisor) |
| `customer.schedules.manage` | Y | Y | Y | **Y** | N | N | N | §5 schedules A/A/A/S | **LOCKED D-C21B-12** (Supervisor) |

### 6.3 Inspections, evidence, issues

| Permission key | OWN | ADM | MGR | SUPV | AUTH | EMP | CAUD | Source / rationale | Ambiguity |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `customer.inspections.read` | Y | Y | Y | Y | N | **Y** | Y | §5 View inspections; §10 Employee history | **LOCKED D-C21B-14** (Employee own-record); scope C2.3+ |
| `customer.inspections.execute` | Y | Y | Y | **Y** | N | Y | N | §5 mobile complete O; own assigned work | **LOCKED D-C21B-12** (Supervisor); scope C2.3+ |
| `customer.inspections.submit` | Y | Y | Y | **Y** | N | Y | N | §5 Submit O; own assigned work | **LOCKED D-C21B-12** (Supervisor); scope C2.3+ |
| `customer.inspections.review` | Y | Y | **N** | Y | N | N | N | §5 Review A/A/C/A; Auditor R→read only | **LOCKED D-C21B-10** (Manager) |
| `customer.inspections.approve` | Y | Y | **N** | Y | N | N | N | §5 Approve A/A/C/A | **LOCKED D-C21B-10** (Manager) |
| `customer.inspections.reject` | Y | Y | **N** | Y | N | N | N | §5 Reject A/A/C/A | **LOCKED D-C21B-10** (Manager) |
| `customer.inspections.reopen` | Y | **N** | N | N | N | N | N | Key in §7; Owner-only governance | **LOCKED D-C21B-09 / D-C21B-16** |
| `customer.inspection.evidence.read` | Y | Y | Y | Y | N | Y | Y | §5 View evidence | |
| `customer.inspection.evidence.upload` | Y | Y | Y | **Y** | N | Y | N | With execute/submit; own assigned work | **LOCKED D-C21B-12** (Supervisor); scope C2.3+ |
| `customer.issues.read` | Y | Y | Y | Y | N | Y | Y | Corrective visibility | |
| `customer.issues.manage` | Y | Y | Y | Y | N | **Y** | N | §5 Manage A/A/A/A/—/O/— | **LOCKED D-C21B-14** (Employee own/participation); scope C2.3+ |
| `customer.issues.verify` | Y | Y | **N** | Y | N | N | N | §5 Verify A/A/C/A; Auditor R | **LOCKED D-C21B-10** (Manager) |

### 6.4 Audit, reports, notifications

| Permission key | OWN | ADM | MGR | SUPV | AUTH | EMP | CAUD | Source / rationale | Ambiguity |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `customer.audit.read` | Y | Y | Y | Y | N | **Y** | Y | §5 audit A/A/S/S/—/O/R | **LOCKED D-C21B-14** (Employee own-record); scope C2.3+ |
| `customer.audit.export` | Y | Y | N | N | N | N | **N** | Owner/Admin operational; Auditor export denied | **LOCKED D-C21B-15** |
| `customer.reports.read` | Y | Y | Y | Y | N | N | Y | §10 Manager/Supervisor/Auditor | |
| `customer.reports.export` | Y | Y | Y | Y | N | N | **N** | §5 Export S for MGR/SUPV; Auditor export denied | **LOCKED D-C21B-15** |
| `customer.notifications.manage` | Y | Y | Y | Y | Y | Y | Y | §5 preferences O for non-Owner/Admin | |
| `customer.activity.read` | Y | Y | Y | Y | N | Y | Y | §10 activity / own history | |
| `customer.license.read` | Y | Y | Y | Y | N | N | Y | §5 View license A/A/R/R/—/—/R | |

All customer roles × all `platform.*` keys: **N** (omitted; 7×24 = 168 cells).

### 6.5 ORG_ADMIN note (**LOCKED D-C21B-09**)

ADM matches OWN for all customer keys **except** the Owner-only governance reserve:

| Key | OWN | ADM |
| --- | --- | --- |
| `customer.settings.update` | Y | **N** |
| `customer.roles.manage` | Y | **N** |
| `customer.inspections.reopen` | Y | **N** |

Admin Yes count = **38**.

---

## 7. Coverage analytics

### 7.1 Permissions per role (recommended)

| Role | Grants |
| --- | --- |
| PLATFORM_SUPER_ADMIN | 24 |
| PLATFORM_OPS_ADMIN | 14 |
| PLATFORM_SUPPORT | **11** (includes `audit.read` per §4 **R**) |
| PLATFORM_AUDITOR | 6 |
| ORG_OWNER | 41 |
| ORG_ADMIN | **38** (−3 vs Owner; D-C21B-09) |
| ORG_MANAGER | 29 |
| ORG_SUPERVISOR | 24 |
| CHECKLIST_AUTHOR | 6 |
| EMPLOYEE | 13 |
| ORG_AUDITOR | 10 |
| **Total mapping records** | **216** (platform 55 + customer 161; independently verified) |

### 7.2 Permissions not assigned to any baseline role

Within each namespace, Owner / Super Admin receive the full catalogue. **No official key is left without at least one baseline role**, by design of those apex roles — not by forced coverage packing.

Catalogue gaps (cannot assign read-only intent today):

- No `platform.plans.read` (**accepted gap**, D-C21B-07)
- No `platform.releases.read` (**accepted gap**, D-C21B-07)
- No dedicated customer “API/integration settings” key (Matrix §5 row exists; no §7 key)

### 7.3 Permissions assigned to multiple roles

Most keys are shared (e.g. `customer.dashboard.read`, `customer.checklists.read`, `platform.audit.read`). Multi-role grant is expected; separation relies on **different bundles + scope**, not exclusive keys.

Sensitive multi-role examples requiring care:

| Key | Roles (recommended) | Concern |
| --- | --- | --- |
| `customer.inspections.approve` | Owner, Admin, Supervisor | Manager denied (**LOCKED D-C21B-10**) |
| `customer.issues.verify` | Owner, Admin, Supervisor | Manager denied (**LOCKED D-C21B-10**) |
| `platform.support.access.approve` | Super Admin only (**LOCKED D-C21B-06**) | Never Support; SSA required |
| `customer.inspections.reopen` | Owner only | High-assurance; all other customer roles N (**D-C21B-09 / D-C21B-16**) |

### 7.4 Excessively privileged roles (assessment)

| Role | Assessment |
| --- | --- |
| `PLATFORM_SUPER_ADMIN` | Expected apex; content still SSA-gated |
| `ORG_OWNER` | Expected apex within tenant |
| `ORG_ADMIN` | SoD applied (**D-C21B-09**): 38 operational keys; governance reserve Owner-only |
| `ORG_MANAGER` | SoD applied (**LOCKED D-C21B-10**): C-family admin/approve/verify denied |
| `PLATFORM_OPS_ADMIN` | Acceptable if lifecycle/plan/security remain denied |

### 7.5 Permissions with no suitable non-apex role

| Key | Note |
| --- | --- |
| `platform.admins.manage` | Super Admin only — correct |
| `platform.security.manage` | Super Admin only (**LOCKED D-C21B-03**) |
| `customer.inspections.reopen` | Owner only (**LOCKED D-C21B-09 / D-C21B-16**); Supervisor alternative withdrawn |
| `platform.plans.manage` / `licenses.manage` | Super Admin only (**LOCKED D-C21B-02**) |

---

## 8. Least-privilege assessment

| Principle | Result |
| --- | --- |
| Grant only for stated responsibilities | Applied; C/— cells default deny unless §10 requires |
| Avoid broad admin on operational roles | Manager/Supervisor/Support constrained |
| Platform vs customer admin separation | Namespaces never mixed |
| Audit ≠ modification | Auditor roles read-only; export separate |
| Inspection execute ≠ checklist admin | Author vs Employee vs Supervisor split |
| Approval ≠ corrective verify where required | Both on Supervisor; Manager denied both by default |
| No assumed inheritance | Each role listed explicitly |
| No convenience grants | Conditional cells → decision register |
| Sensitive keys flagged | Support approve, exports, reopen, org lifecycle, Owner governance reserve (D-C21B-09) |

---

## 9. Platform RBAC analysis

1. **Customer/license management** — Super Admin exclusive for plans/licenses **manage** (**LOCKED D-C21B-02**); Ops retains `licenses.read` + operational logs; org lifecycle manage denied (D-C21B-01).
2. **Operational monitoring** — Ops primary; Support subset; Auditor monitoring read.
3. **Support access** — `request` for Support; Super Admin holds `request` + `approve` (**LOCKED D-C21B-08**); Support denied approve (**LOCKED D-C21B-06**); SSA (customer approval, ticket scope, time limit, audit) mandatory — keys ≠ content ACL.
4. **Audit/reporting** — Ops/Auditor retain `audit.read`; both **denied** `audit.export` (**LOCKED D-C21B-03**, **D-C21B-07**); export Super Admin only among baseline roles.
5. **Customer business records** — §4 “View customer business audit / inspection evidence” is —/C for platform roles; **no baseline grant of customer content**. SSA policy is mandatory.
6. **Sensitive support** — Must remain: customer approval, ticket scope, short expiry, every access audited (Matrix §8/§12).

---

## 10. Customer RBAC analysis

1. **Org administration** — Owner holds governance (`settings.update`, `roles.manage`, reopen); Admin holds remaining operational org/user admin (**D-C21B-09**). Manager may `settings.read` but not `settings.update` (**LOCKED D-C21B-11**).
2. **User/team** — Owner/Admin/Manager (S); role **manage** Owner-only; not Supervisor+.
3. **Checklist authoring** — Owner/Admin + Author (Author publish/archive **LOCKED D-C21B-13** per §10); Manager denied create/update/publish/archive (**LOCKED D-C21B-10**); retains `checklists.read`.
4. **Assignment/scheduling** — Owner/Admin/Manager/Supervisor (**LOCKED D-C21B-12** for Supervisor create/update/cancel + schedules).
5. **Inspection execution** — Employee + Supervisor own-work execute/submit/upload (**LOCKED D-C21B-12**); also O for Owner/Admin/Manager when assigned; scope C2.3+.
6. **Approval** — Owner/Admin/Supervisor; Manager review/approve/reject **denied** (**LOCKED D-C21B-10**); **reopen Owner-only**.
7. **Corrective actions** — manage widely; verify Owner/Admin/Supervisor (Manager verify **denied**, D-C21B-10).
8. **Reporting/audit** — read for operational + auditor roles; ORG_AUDITOR exports **denied** (**LOCKED D-C21B-15**); remains read-only.
9. **Resource scope** — Permission keys authorize action types only and do **not** bypass resource-level scope (**LOCKED D-C21B-17**). Location, team, assignment, and own-record enforcement must be implemented and validated in **C2.3+** before production reliance.

---

## 11. Source-document conflicts / limitations

| Conflict | Detail |
| --- | --- |
| §10 vs §5 for Author publish | **Resolved D-C21B-13**: follow §10 Grant; §5 Conditional overridden; workflow controls may still apply |
| §10 vs §5 for Admin | §10 ≈ Owner domains; **PO locked SoD** (D-C21B-09) — Admin excludes governance reserve |
| §4 Ops Conditional cells | create/update/suspend, plans/licenses manage, audit.export, security.manage all **LOCKED deny** for Ops (D-C21B-01…03) |
| §5 “Complete own assigned inspections” row | Extract shows all —; mobile row has O; §10 + note clarify Employee execute — used §10/mobile/note |
| Missing read-only platform keys | **Accepted gap** (**LOCKED D-C21B-07**): no `plans.read` / `releases.read`; do not use `*.manage` substitutes |
| Matrix §5 API/integration settings | No §7 permission key — out of catalogue |

Authoritative docs inspected for this proposal are listed in the preflight report. Word matrices were text-extracted from `docs/DCMP_User_Roles_and_Permissions_Matrix_v1.0.docx` (readable). Master Plan docx was available under `docs/`.

---

## 12. Recommendations

1. All mapping decisions **D-C21B-01…17** are locked (documentation only).
2. Authorize **C2.1b implementation** separately (mapping inserts + org bootstrap helper) — not granted by this lock.
3. Do **not** treat these PO decisions as authorization for PermissionsGuard / C2.2.
4. Keep SSA and **C2.3+** scope evaluators on the critical path before production reliance on scoped Manager/Supervisor/Employee/Auditor keys (**D-C21B-17**).

---

## 13. Stop

No mappings inserted. No schema/code changes. **All 17** Product Owner mapping decisions are locked. This is **not** C2.1b implementation authorization.
