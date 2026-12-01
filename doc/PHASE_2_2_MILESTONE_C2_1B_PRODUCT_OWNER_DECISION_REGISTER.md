# Phase 2.2 Milestone C2.1b — Product-Owner Decision Register

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Purpose | Explicit approvals required before role→permission mapping implementation |
| Companion | `doc/PHASE_2_2_MILESTONE_C2_1B_ROLE_PERMISSION_MAPPING_PROPOSAL.md` |
| Status | **Mapping: 17/17 LOCKED. Security model D-C21B-B1-A: LOCKED. Implementation D-C21B-IMPL: AUTHORIZED (isolated `dcmp_c2_rbac` only, 2026-11-24).** |

---

## How to use

Mapping decision IDs **D-C21B-01…17** are **LOCKED**. Security-model decision **D-C21B-B1-A** is **LOCKED**. Historical recommended/alternative text is retained for audit trail.

Final baseline: `doc/PHASE_2_2_MILESTONE_C2_1B_FINAL_MAPPING_LOCK.md`

**D-C21B-IMPL** was separately authorized on 2026-11-24 for isolated `dcmp_c2_rbac` only (see § Implementation authorization). B1-A alone does not grant IMPL.

---

## Locked decisions

| Decision ID | Locked outcome | Locked at |
| --- | --- | --- |
| **D-C21B-B1-A** | **Approve Option A** for isolated C2.1b validation only (`dcmp_val_super` on `dcmp_c2_rbac`; no production/Nest/RLS/BYPASSRLS/privilege expansion). **Does not grant D-C21B-IMPL.** | 2026-11-24 |
| **D-C21B-01** | **Deny** `platform.organizations.create`, `platform.organizations.update`, `platform.organizations.suspend` for `PLATFORM_OPS_ADMIN` | 2026-11-24 |
| **D-C21B-04** | **Grant** `platform.organizations.read` for `PLATFORM_OPS_ADMIN` — **resolved by the same approval as D-C21B-01** | 2026-11-24 |
| **D-C21B-09** | **Accept alternative (SoD):** reserve Owner-only governance keys; `ORG_ADMIN` gets operational `customer.*` excluding that reserve | 2026-11-24 |
| **D-C21B-16** | **LOCKED / RESOLVED BY D-C21B-09:** `customer.inspections.reopen` = Owner **Y** only; all other customer baseline roles **N** (no Supervisor alternative) | 2026-11-24 |
| **D-C21B-02** | **Deny** `platform.plans.manage` and `platform.licenses.manage` for `PLATFORM_OPS_ADMIN`; retain `platform.licenses.read` + approved operational logs; plan/license manage exclusive to `PLATFORM_SUPER_ADMIN` | 2026-11-24 |
| **D-C21B-03** | **Deny** `platform.audit.export` and `platform.security.manage` for `PLATFORM_OPS_ADMIN`; retain `platform.audit.read`; security manage exclusive to `PLATFORM_SUPER_ADMIN` | 2026-11-24 |
| **D-C21B-05** | **Deny** `platform.devices.manage` and `platform.logs.infrastructure.read` for `PLATFORM_SUPPORT`; retain `devices.read`, app error logs, license/device logs, and approved monitoring | 2026-11-24 |
| **D-C21B-06** | **Deny** `platform.support.access.approve` for `PLATFORM_SUPPORT`; retain `platform.support.access.request`; approve stays with `PLATFORM_SUPER_ADMIN` under SSA (customer approval, scope, time limit, audit) | 2026-11-24 |
| **D-C21B-07** | **Deny** `platform.audit.export` for `PLATFORM_AUDITOR`; retain read-only set; do **not** grant `plans.manage` / `releases.manage` as read substitutes; accept catalogue gap for `plans.read` / `releases.read` | 2026-11-24 |
| **D-C21B-08** | **Grant** `platform.support.access.request` and `platform.support.access.approve` to `PLATFORM_SUPER_ADMIN`; actual customer-content access remains SSA-gated (customer approval, ticket scope, time limit, audit) | 2026-11-24 |
| **D-C21B-10** | **Deny** for `ORG_MANAGER`: `roles.manage`, `checklists.create/update/publish/archive`, `inspections.review/approve/reject`, `issues.verify`; retain `roles.read` and `checklists.read` | 2026-11-24 |
| **D-C21B-11** | **Grant** `customer.settings.read` and **Deny** `customer.settings.update` for `ORG_MANAGER` (view for operational context; no profile/branding modify) | 2026-11-24 |
| **D-C21B-12** | **Grant** for `ORG_SUPERVISOR`: `assignments.create/update/cancel`, `schedules.manage`, plus `inspections.execute/submit` and `inspection.evidence.upload` for own assigned work; resource scope mandatory in C2.3+ | 2026-11-24 |
| **D-C21B-13** | **Grant** `customer.checklists.publish` and `customer.checklists.archive` to `CHECKLIST_AUTHOR` per Matrix §10; §5 Conditional overridden; separate workflow/approval controls may still apply | 2026-11-24 |
| **D-C21B-14** | **Grant** `customer.inspections.read`, `customer.issues.manage`, `customer.audit.read` to `EMPLOYEE` for own records / permitted participation; own-record scope mandatory in C2.3+ | 2026-11-24 |
| **D-C21B-15** | **Deny** `customer.reports.export` and `customer.audit.export` for `ORG_AUDITOR`; retain `reports.read` + `audit.read`; Auditor remains read-only | 2026-11-24 |
| **D-C21B-17** | **Seed** approved Manager/Supervisor/Employee/Auditor keys in C2.1b; keys authorize action types only and do not bypass resource scope; location/team/assignment/own-record scope must be implemented and validated in **C2.3+** before production reliance | 2026-11-24 |

### Locked governance reserve (D-C21B-09)

Keys granted to `ORG_OWNER` and **denied** to `ORG_ADMIN`:

| Permission key | Governance rationale |
| --- | --- |
| `customer.settings.update` | Organization profile / branding governance |
| `customer.roles.manage` | Privilege / role-assignment administration (escalation surface) |
| `customer.inspections.reopen` | High-assurance inspection reopen |

`ORG_ADMIN` therefore receives **38** customer keys (41 − 3). `ORG_OWNER` retains all **41**.

PO Ops wording (D-C21B-01 / D-C21B-04): *PLATFORM_OPS_ADMIN cannot create, update, or suspend organizations. Grant platform.organizations.read only.*

PO Admin wording (D-C21B-09): *Reserve sensitive governance permissions for ORG_OWNER. ORG_ADMIN receives operational permissions, excluding the governance permissions reserved for ORG_OWNER.*

**These are Product Owner mapping decisions only — not implementation authorization.** No mapping inserts, migrations, or C2.1b apply are authorized.

---

## Decision register

### D-C21B-01 — Platform Ops Admin: organization lifecycle manage keys

| Field | Content |
| --- | --- |
| Role | `PLATFORM_OPS_ADMIN` |
| Permission keys | `platform.organizations.create`, `.update`, `.suspend` |
| Source wording | §4 Create/edit/suspend customer tenant = **C** for Operations Admin |
| Why ambiguous | Conditional — may require separate delegation |
| Recommended | **Deny** all three in baseline; require Super Admin or explicit future delegation |
| Alternative | **Grant** all three (or only update/suspend) for day-2 ops |
| Impact | Deny keeps least privilege; Grant speeds ops but widens blast radius |
| PO decision required | **Yes** |
| **Status** | **LOCKED — Deny all three** |
| **PO decision** | Accept recommended (Deny). Ops Admin must not create, update, or suspend organizations. |
| **Locked date** | 2026-11-24 |

### D-C21B-02 — Platform Ops Admin: plans / licenses manage

| Field | Content |
| --- | --- |
| Role | `PLATFORM_OPS_ADMIN` |
| Permission keys | `platform.plans.manage`, `platform.licenses.manage` |
| Source wording | §4 Manage plans = **C**; Create/revoke licenses = **C** |
| Why ambiguous | Conditional commercial controls |
| Recommended | **Deny** both; keep `platform.licenses.read` + log reads |
| Alternative | **Grant** one or both when ops owns commercial workflow |
| Impact | Deny prevents accidental entitlement changes |
| PO decision required | **Yes** |
| **Status** | **LOCKED — Deny both** |
| **PO decision** | Deny `platform.plans.manage` and `platform.licenses.manage` for `PLATFORM_OPS_ADMIN`. Retain `platform.licenses.read` and approved operational log permissions. Plan and license management remain exclusive to `PLATFORM_SUPER_ADMIN`. |
| **Locked date** | 2026-11-24 |
| **Implementation authorized** | **No** |

### D-C21B-03 — Platform Ops Admin: audit export & security

| Field | Content |
| --- | --- |
| Role | `PLATFORM_OPS_ADMIN` |
| Permission keys | `platform.audit.export`, `platform.security.manage` |
| Source wording | Export audit = **C**; Change security = **—** |
| Why ambiguous | Export is conditional; security is Super Admin only in §4 |
| Recommended | **Deny** both |
| Alternative | Grant `audit.export` only |
| Impact | Export is sensitive; security.manage must stay Super Admin |
| PO decision required | **Yes** (export); security.manage recommended Deny without debate |
| **Status** | **LOCKED — Deny both** |
| **PO decision** | Deny `platform.audit.export` and `platform.security.manage` for `PLATFORM_OPS_ADMIN`. Retain `platform.audit.read`. Security management remains exclusive to `PLATFORM_SUPER_ADMIN`. |
| **Locked date** | 2026-11-24 |
| **Implementation authorized** | **No** |

### D-C21B-04 — Platform Ops Admin: organizations.read

| Field | Content |
| --- | --- |
| Role | `PLATFORM_OPS_ADMIN` |
| Permission key | `platform.organizations.read` |
| Source wording | No separate “view tenant” row; §10 ops focuses on monitoring/devices/releases |
| Why ambiguous | Ops likely needs tenant metadata visibility without lifecycle manage |
| Recommended | **Grant** |
| Alternative | **Deny** (Super Admin / support ticket path only) |
| Impact | Deny impairs ops diagnostics |
| PO decision required | **Yes** |
| **Status** | **LOCKED — Grant** |
| **PO decision** | Accept recommended (Grant). Same PO statement as D-C21B-01: grant `platform.organizations.read` only among organization lifecycle keys. |
| **Locked date** | 2026-11-24 |

### D-C21B-05 — Platform Support: devices.manage / logs.infrastructure

| Field | Content |
| --- | --- |
| Role | `PLATFORM_SUPPORT` |
| Permission keys | `platform.devices.manage`, `platform.logs.infrastructure.read` |
| Source wording | Deactivate device = **C**; infrastructure health = **S**; §10 “selected” logs |
| Why ambiguous | Conditional device deactivation; which log classes |
| Recommended | **Deny** `devices.manage`; **Deny** `logs.infrastructure.read` (keep app error + license/device logs) |
| Alternative | Grant either or both |
| Impact | devices.manage can disrupt customers |
| PO decision required | **Yes** |
| **Status** | **LOCKED — Deny both** |
| **PO decision** | Deny `platform.devices.manage` and `platform.logs.infrastructure.read` for `PLATFORM_SUPPORT`. Retain `platform.devices.read`, application error logs, license logs, device logs, and approved monitoring permissions. |
| **Locked date** | 2026-11-24 |
| **Implementation authorized** | **No** |

### D-C21B-06 — Platform Support: support.access.approve

| Field | Content |
| --- | --- |
| Role | `PLATFORM_SUPPORT` |
| Permission key | `platform.support.access.approve` |
| Source wording | Grant customer-content support access = Super Admin **A\***; Support = **—** |
| Why ambiguous | Agents may request but not approve |
| Recommended | **Deny** for Support; **Grant** `support.access.request` |
| Alternative | Allow Support to approve (not recommended) |
| Impact | Approve must stay tightly controlled + customer approval policy |
| PO decision required | **Yes** |
| **Status** | **LOCKED — Deny approve for Support** |
| **PO decision** | Deny `platform.support.access.approve` for `PLATFORM_SUPPORT`. Retain `platform.support.access.request`. Support access approval remains with `PLATFORM_SUPER_ADMIN` and must require customer approval, defined scope, time-limited access, and audit logging. |
| **Locked date** | 2026-11-24 |
| **Implementation authorized** | **No** |

### D-C21B-07 — Platform Auditor: audit.export and missing read-only keys

| Field | Content |
| --- | --- |
| Role | `PLATFORM_AUDITOR` |
| Permission keys | `platform.audit.export`; also no `platform.plans.read` / `platform.releases.read` keys exist |
| Source wording | Export = **C**; plans/releases rows are **R** but catalogue only has `*.manage` |
| Why ambiguous | Export conditional; read-only plans/releases cannot be granted without manage |
| Recommended | **Deny** `audit.export`; leave plans/releases unassigned to Auditor |
| Alternative | Grant `audit.export`; or add future read-only keys (out of C2.1b scope) |
| Impact | Catalogue gap for Auditor plan/release visibility |
| PO decision required | **Yes** (export); acknowledge catalogue gap |
| **Status** | **LOCKED — Deny export; accept catalogue gap** |
| **PO decision** | Deny `platform.audit.export` for `PLATFORM_AUDITOR`. Retain read-only permissions. Do not grant `platform.plans.manage` or `platform.releases.manage` as substitutes for missing read permissions. Accept the catalogue gap for `platform.plans.read` and `platform.releases.read`. |
| **Locked date** | 2026-11-24 |
| **Implementation authorized** | **No** |

### D-C21B-08 — Super Admin: support.access.approve vs content access

| Field | Content |
| --- | --- |
| Role | `PLATFORM_SUPER_ADMIN` |
| Permission keys | `platform.support.access.request`, `platform.support.access.approve` |
| Source wording | §10 all `platform.*`; §4 A\* with customer approval still mandatory |
| Why ambiguous | Granting approve ≠ silent content access (runtime policy) |
| Recommended | **Grant** both keys; enforce customer-approved scoped SSA at runtime (existing design) |
| Alternative | Grant request only; approve via break-glass process outside RBAC |
| Impact | Recommended aligns with catalogue; runtime must not treat approve as content ACL alone |
| PO decision required | **Yes** (confirm runtime SSA remains mandatory) |
| **Status** | **LOCKED — Grant both; SSA mandatory** |
| **PO decision** | Grant `platform.support.access.request` and `platform.support.access.approve` to `PLATFORM_SUPER_ADMIN`. Actual customer-content access must remain subject to SSA, customer approval, ticket-specific scope, time-limited access, and audit logging. |
| **Locked date** | 2026-11-24 |
| **Implementation authorized** | **No** |

### D-C21B-09 — ORG_ADMIN catalogue vs ORG_OWNER

| Field | Content |
| --- | --- |
| Roles | `ORG_ADMIN` vs `ORG_OWNER` |
| Permission keys | All `customer.*` |
| Source wording | §5 Owner/Admin columns identical for listed actions; §10 Admin lacks platform licensing (N/A in customer catalogue) |
| Why ambiguous | Whether Admin is a full clone of Owner |
| Recommended | **Grant Admin the same 41 keys as Owner** for Phase 2 baseline |
| Alternative | Deny Admin a subset (e.g. `customer.roles.manage`, `customer.settings.update`, reopen) |
| Impact | Clone simplifies seed; subset improves SoD |
| PO decision required | **Yes** |
| **Status** | **LOCKED — Accept alternative (SoD subset)** |
| **PO decision** | Reserve sensitive governance for `ORG_OWNER`. `ORG_ADMIN` receives operational permissions excluding: `customer.settings.update`, `customer.roles.manage`, `customer.inspections.reopen`. |
| **Effect** | Owner **41** Yes; Admin **38** Yes |
| **Locked date** | 2026-11-24 |
| **Implementation authorized** | **No** |

### D-C21B-10 — Manager: roles.manage and checklist publish/approve

| Field | Content |
| --- | --- |
| Role | `ORG_MANAGER` |
| Permission keys | `customer.roles.manage`, `customer.checklists.create/update/publish/archive`, `customer.inspections.approve/reject/review`, `customer.issues.verify` |
| Source wording | §5 Assign roles **C**; checklist create/publish **C**; approve/reject **C**; verify **C** |
| Why ambiguous | Conditional — default deny vs allow |
| Recommended | **Deny** all listed (**Grant** `roles.read`, `checklists.read` only among these families) |
| Alternative | Grant selected C keys (e.g. approve only) |
| Impact | Deny is least privilege; matches prior C2.1 preflight |
| PO decision required | **Yes** |
| **Status** | **LOCKED — Deny all listed; retain reads** |
| **PO decision** | Deny all listed conditional permissions for `ORG_MANAGER`: `customer.roles.manage`, `customer.checklists.create/update/publish/archive`, `customer.inspections.review/approve/reject`, and `customer.issues.verify`. Retain `customer.roles.read` and `customer.checklists.read`. |
| **Locked date** | 2026-11-24 |
| **Implementation authorized** | **No** |

### D-C21B-11 — Manager: settings.update / settings.read

| Field | Content |
| --- | --- |
| Role | `ORG_MANAGER` |
| Permission keys | `customer.settings.read`, `customer.settings.update` |
| Source wording | Manage organization profile/branding = **—** for Manager |
| Why ambiguous | update clearly Deny; read not explicitly listed |
| Recommended | **Deny** update; **Grant** read for operational context |
| Alternative | Deny both |
| Impact | Low |
| PO decision required | **Yes** |
| **Status** | **LOCKED — Grant read; Deny update** |
| **PO decision** | Grant `customer.settings.read` and deny `customer.settings.update` for `ORG_MANAGER`. The Manager may view organization settings for operational context but cannot modify organization profile or branding. |
| **Locked date** | 2026-11-24 |
| **Implementation authorized** | **No** |

### D-C21B-12 — Supervisor: assignment create/manage and own execute

| Field | Content |
| --- | --- |
| Role | `ORG_SUPERVISOR` |
| Permission keys | `customer.assignments.create/update/cancel`, `customer.schedules.manage`, `customer.inspections.execute/submit`, `customer.inspection.evidence.upload` |
| Source wording | Create/manage assignments **S**; schedules **S**; complete/submit **O** |
| Why ambiguous | How broad “manage” is; whether supervisors also act as inspectors |
| Recommended | **Grant** assignment create/update/cancel + schedules; **Grant** execute/submit/upload for own work |
| Alternative | Read-only assignments + review/approve only (no create; no execute) |
| Impact | Recommended matches field supervisor practice |
| PO decision required | **Yes** |
| **Status** | **LOCKED — Grant all listed; own-work + scope later** |
| **PO decision** | Grant `customer.assignments.create/update/cancel` and `customer.schedules.manage` to `ORG_SUPERVISOR`. Also grant `customer.inspections.execute/submit` and `customer.inspection.evidence.upload` for the Supervisor's own assigned work. Resource-level scope enforcement remains mandatory in C2.3+. |
| **Locked date** | 2026-11-24 |
| **Implementation authorized** | **No** |

### D-C21B-13 — Checklist Author: publish/archive (matrix C)

| Field | Content |
| --- | --- |
| Role | `CHECKLIST_AUTHOR` |
| Permission keys | `customer.checklists.publish`, `customer.checklists.archive` |
| Source wording | §5 Publish/archive **C** for Author; §10 lists publish/archive in Author bundle |
| Why ambiguous | §5 C vs §10 representative include |
| Recommended | **Grant** both (policy/workflow may still gate publish) |
| Alternative | **Deny** until separate publisher role |
| Impact | Grant enables Author workflow; Deny forces Admin publish |
| PO decision required | **Yes** |
| **Status** | **LOCKED — Grant both per §10** |
| **PO decision** | Grant `customer.checklists.publish` and `customer.checklists.archive` to `CHECKLIST_AUTHOR`, following the role bundle in Matrix §10 despite the Conditional entries in §5. Any separate workflow or approval controls remain applicable. |
| **Locked date** | 2026-11-24 |
| **Implementation authorized** | **No** |

### D-C21B-14 — Employee: inspections.read / issues.manage / audit.read

| Field | Content |
| --- | --- |
| Role | `EMPLOYEE` |
| Permission keys | `customer.inspections.read`, `customer.issues.manage`, `customer.audit.read` |
| Source wording | View inspections **S**; manage corrective **O**; audit history **O** |
| Why ambiguous | Scope is own-record — keys still needed for API allow |
| Recommended | **Grant** all three; enforce own-record scope in C2.3+ policies |
| Alternative | Deny `issues.manage` and/or `audit.read` |
| Impact | Without inspections.read, own history UX breaks |
| PO decision required | **Yes** |
| **Status** | **LOCKED — Grant all three; own-record scope C2.3+** |
| **PO decision** | Grant `customer.inspections.read`, `customer.issues.manage`, and `customer.audit.read` to `EMPLOYEE`, restricted to the employee's own records and permitted participation. Own-record scope enforcement remains mandatory in C2.3+. |
| **Locked date** | 2026-11-24 |
| **Implementation authorized** | **No** |

### D-C21B-15 — ORG_AUDITOR: export permissions

| Field | Content |
| --- | --- |
| Role | `ORG_AUDITOR` |
| Permission keys | `customer.reports.export`, `customer.audit.export` |
| Source wording | Export reports **C**; §10 export only if separately granted |
| Why ambiguous | Conditional export |
| Recommended | **Deny** both exports; **Grant** `reports.read` + `audit.read` |
| Alternative | Grant one or both exports |
| Impact | Export is sensitive / auditable separately |
| PO decision required | **Yes** |
| **Status** | **LOCKED — Deny both exports; retain reads** |
| **PO decision** | Deny `customer.reports.export` and `customer.audit.export` for `ORG_AUDITOR`. Retain `customer.reports.read` and `customer.audit.read`. `ORG_AUDITOR` remains read-only. |
| **Locked date** | 2026-11-24 |
| **Implementation authorized** | **No** |

### D-C21B-16 — inspections.reopen baseline recipients

| Field | Content |
| --- | --- |
| Roles | All seven customer baseline roles |
| Permission key | `customer.inspections.reopen` |
| Source wording | Key exists in §7; §5 has no explicit reopen row |
| Why ambiguous | Who may reopen |
| Recommended (historical) | Grant Owner (+ formerly Admin); Deny others |
| Alternative (historical) | Also Supervisor — **withdrawn; not adopted** |
| Impact | Reopen is high-assurance workflow |
| PO decision required | **Resolved** |
| **Status** | **LOCKED / RESOLVED BY D-C21B-09** |
| **PO decision** | `customer.inspections.reopen` is part of the Owner-only governance reserve. No other baseline customer role receives it. Supervisor reopening alternative removed. |
| **Matrix** | Owner **Y**; Admin, Manager, Supervisor, Checklist Author, Employee, Org Auditor all **N** |
| **Locked date** | 2026-11-24 |
| **Implementation authorized** | **No** |

### D-C21B-17 — Customer roles: resource scope vs permission keys

| Field | Content |
| --- | --- |
| Roles | Manager, Supervisor, Employee, Auditor |
| Permission keys | All **S** / **O** cells |
| Source wording | Matrix §6 scope model; A/S/O do not bypass scope |
| Why ambiguous | Mapping grants keys; scope evaluator is later stage |
| Recommended | Seed keys as proposed; document that **C2.1b grants keys only** — location/assignment/own-record scope is **C2.3+** |
| Alternative | Delay Manager/Supervisor/Employee mapping until scope engine exists |
| Impact | Without scope engine, key grant is necessary but insufficient |
| PO decision required | **Yes** |
| **Status** | **LOCKED — Seed keys in C2.1b; scope in C2.3+** |
| **PO decision** | Seed the approved Manager, Supervisor, Employee, and Auditor permission keys during C2.1b. Permission grants authorize action types only and do not bypass resource-level scope. Location, team, assignment, and own-record scope enforcement must be implemented and validated in C2.3+ before these permissions are relied upon for production authorization. |
| **Locked date** | 2026-11-24 |
| **Implementation authorized** | **No** (this locks the mapping design; C2.1b apply still needs a separate authorization) |

---

## Batch recommendation summary

| ID | Recommended default |
| --- | --- |
| D-C21B-01 | **LOCKED** Deny org lifecycle manage for Ops |
| D-C21B-02 | **LOCKED** Deny plans/licenses manage for Ops; Super Admin exclusive |
| D-C21B-03 | **LOCKED** Deny audit.export + security.manage for Ops; retain audit.read |
| D-C21B-04 | **LOCKED** Grant organizations.read for Ops (resolved with D-C21B-01) |
| D-C21B-05 | **LOCKED** Deny devices.manage + infra logs for Support; retain devices.read + diagnostic logs |
| D-C21B-06 | **LOCKED** Deny support.access.approve for Support; retain request; SSA mandatory |
| D-C21B-07 | **LOCKED** Deny Auditor audit.export; no manage substitutes; accept plans/releases.read gap |
| D-C21B-08 | **LOCKED** Grant Super Admin request+approve; SSA runtime mandatory |
| D-C21B-09 | **LOCKED** SoD: Owner governance reserve; Admin 38 operational keys |
| D-C21B-10 | **LOCKED** Deny Manager C-family admin/approve/verify; retain roles.read + checklists.read |
| D-C21B-11 | **LOCKED** Manager: settings.read Yes, settings.update No |
| D-C21B-12 | **LOCKED** Supervisor: assignment/schedule manage + own execute/submit/upload; scope C2.3+ |
| D-C21B-13 | **LOCKED** Author: publish+archive Yes per §10; workflow controls may still apply |
| D-C21B-14 | **LOCKED** Employee: inspections.read + issues.manage + audit.read; own-record scope C2.3+ |
| D-C21B-15 | **LOCKED** ORG_AUDITOR: deny reports.export + audit.export; retain reads; read-only |
| D-C21B-16 | **LOCKED / RESOLVED BY D-C21B-09** — reopen Owner Y only |
| D-C21B-17 | **LOCKED** Seed Manager/Supervisor/Employee/Auditor keys in C2.1b; scope enforcement C2.3+ |

### Decision count check

| Metric | Value |
| --- | --- |
| Mapping decision IDs | **17** — D-C21B-01…17 |
| Mapping locked | **17** |
| Security-model decisions locked | **1** — D-C21B-B1-A |
| Implementation authorization | **D-C21B-IMPL — AUTHORIZED** (isolated `dcmp_c2_rbac` only; 2026-11-24) |
| Open mapping decisions | **0** |

Final independently verified Yes mapping total: **216** (platform **55** + customer **161**). Prior “215” summaries under-counted `PLATFORM_SUPPORT` by omitting `platform.audit.read` (Matrix §4 = **R**).

---

## Security-model decision — D-C21B-B1-A

### D-C21B-B1-A — Option A for isolated C2.1b validation

| Field | Value |
| --- | --- |
| **Status** | **LOCKED — Approve Option A (isolated validation only)** |
| **Locked date** | 2026-11-24 |
| **Authority** | Explicit Product Owner approval recorded in conversation and `doc/PHASE_2_2_MILESTONE_C2_1B_B1A_DECISION_RECORD_REPORT.md` |
| **Plan reference** | `doc/PHASE_2_2_MILESTONE_C2_1B_REMEDIATION_AND_REVISED_EXECUTION_PLAN.md` §3 |
| **B1-A alone authorizes implementation?** | **No** — B1-A does not grant S18/apply/provisioning |
| **Related D-C21B-IMPL status** | **AUTHORIZED** for isolated `dcmp_c2_rbac` only (2026-11-24; separate decision) |
| **Production provisioning** | **NOT AUTHORIZED** |
| **C2.2 / C2.3** | **NOT AUTHORIZED** |

**Decision:** Approve Option A for isolated C2.1b validation only.

**Approved scope:**

1. Use `dcmp_val_super` for fixture organization creation and customer baseline provisioning.
2. Restrict all such operations to the isolated `dcmp_c2_rbac` database.
3. Keep superuser credentials exclusively within controlled local validation tooling.
4. Keep NestJS and Prisma application runtime on `dcmp_app`.
5. Do not use this approval for production provisioning.
6. Do not add RLS policies.
7. Do not modify `BYPASSRLS` or other database role attributes.
8. Do not expand application database privileges.
9. Preserve the approved 216-mapping lock and D-C21B-01 through D-C21B-17.

**Explicitly not authorized by D-C21B-B1-A:**

- S18 creation or application
- Mapping inventory file creation
- Customer provisioning script creation
- Database writes or mapping inserts
- Runner or verifier modifications
- AWS/KMS operations
- Git staging, commits, or pushes
- C2.2 or C2.3
- **D-C21B-IMPL**

---

## Implementation authorization — D-C21B-IMPL

| Field | Value |
| --- | --- |
| **Status** | **AUTHORIZED — isolated `dcmp_c2_rbac` only** |
| **Authorized date** | 2026-11-24 |
| **Depends on** | D-C21B-B1-A (**LOCKED**) + explicit PO implementation authorization (this section) |
| **Authority** | Explicit Product Owner message authorizing D-C21B-IMPL for the revised execution plan scope |
| **Grants** | Deterministic inventory generation; S18 platform 55 mappings; runner safety gates; Option A customer provisioning (7 roles / 161 mappings per org) via `dcmp_val_super` on `dcmp_c2_rbac`; exact-set / idempotency / isolation / negative-control / security regression tests; implementation and audit reports |
| **Exclusions** | Production provisioning; RLS / BYPASSRLS / role-attribute changes; application privilege expansion; protected DB modifications; AWS/KMS; Git; C2.2 / C2.3 |

---

## Stop

**All 17** Product Owner mapping decisions remain locked. **D-C21B-B1-A** remains locked (Option A isolated validation). **D-C21B-IMPL** is authorized **only** for isolated `dcmp_c2_rbac` per the exclusions above. See also `doc/PHASE_2_2_MILESTONE_C2_1B_FINAL_MAPPING_LOCK.md`.
