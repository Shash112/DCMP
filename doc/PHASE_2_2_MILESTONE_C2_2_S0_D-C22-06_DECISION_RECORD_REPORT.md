# Phase 2.2 Milestone C2.2-S0 — D-C22-06 Decision Record Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Decision ID | **D-C22-06** |
| Status | **APPROVED / LOCKED** |
| Mode | Documentation only |

---

## 1. Decision ID and approval status

| Item | Value |
| --- | --- |
| **ID** | D-C22-06 |
| **Topic** | Platform principal authentication model for C2.2 |
| **Status** | **APPROVED / LOCKED** |
| **Locked date** | 2026-11-24 |
| **Authority** | Explicit Product Owner message to record D-C22-06 |
| **Approved outcome** | Separate platform authentication path, independent of existing customer authentication |
| **Implementation authorized** | **No** |

---

## 2. Exact approved decision

### Authentication boundary

1. Platform principals must use a separate platform authentication path in C2.2.
2. Existing customer authentication remains unchanged.
3. A customer account must not automatically be treated as a platform principal.
4. Platform principals must be explicitly provisioned and authenticated through the platform identity boundary.
5. Customer authentication credentials, sessions, and principal context must not implicitly grant platform identity.

### Authorization boundary

6. Platform permissions must be resolved from the separate platform RBAC catalogue.
7. Platform authorization must never resolve permissions from the customer permission catalogue.
8. Customer principals must not receive platform permissions.
9. Platform principals must not receive customer permissions through cross-namespace evaluation.
10. Platform requests must fail closed until the platform authentication and authorization path is implemented and validated.

### Scope restrictions

11. Do not implement a complete platform administration product in C2.2.
12. Do not expand this decision into platform user-management or broad administrative functionality.
13. Preserve the existing Scoped Support Access (SSA) requirement for support-content access. Platform permissions alone must not bypass SSA.

### Explicitly not authorized

- Platform authentication implementation; platform login/user-management UI; platform guard or principal resolver; platform role-assignment APIs; platform administration product; changes to customer authentication; database schema/grants/RLS/platform permission changes; expansion of D-C22-05 pilot to platform.

---

## 3. Documentation files created or modified

| File | Action |
| --- | --- |
| `doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md` | **Updated** — D-C22-06 locked; status summary 5→6 of 7 locked; D-C22-07 remains OPEN; D-C22-01…05 approved content preserved; D-C22-05 remains customer-only |
| `doc/PHASE_2_2_MILESTONE_C2_2_RBAC_RUNTIME_PREFLIGHT_REPORT.md` | **Updated** §11 only — D-C22-06 status → LOCKED with approved outcome; historical open framing noted as superseded; D-C22-01…05 unchanged; D-C22-07 remains OPEN |
| `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-06_DECISION_RECORD_REPORT.md` | **Created** (this report) |
| C2.1 platform/customer catalogue and mapping docs | **Inspected only** — not modified |

---

## 4. Register status before and after

| Item | Before | After |
| --- | --- | --- |
| Locked count | **5 of 7** (D-C22-01…05) | **6 of 7** (D-C22-01…06) |
| D-C22-06 | **OPEN** | **LOCKED — APPROVED** |
| Open decisions | D-C22-06, D-C22-07 | D-C22-07 only |

---

## 5. Confirmation — previously locked decisions unchanged

| Decision | Status | Content |
| --- | --- | --- |
| D-C22-01 | Remains **LOCKED — APPROVED** | Unchanged: `allOf` / `anyOf`; explicit mode |
| D-C22-02 | Remains **LOCKED — APPROVED** | Unchanged: YES — strict default-deny |
| D-C22-03 | Remains **LOCKED — APPROVED** | Unchanged: no cross-request caching |
| D-C22-04 | Remains **LOCKED — APPROVED** | Unchanged: customer `/auth/me` contract |
| D-C22-05 | Remains **LOCKED — APPROVED** | Unchanged: customer-only `GET /roles` pilot; **not** expanded to platform |

Only open-decision pointers and preservation notes were refreshed; approved semantics/rules were not altered.

---

## 6. Confirmation — remaining open decision

| Decision | Status after this recording |
| --- | --- |
| D-C22-07 | **OPEN** |
| D1–D8 / D-C21B-01…17 / D-C21B-B1-A / D-C21B-IMPL | **Unchanged** |

No additional Product Owner decisions or assumptions were introduced. Platform auth/authz implementation and C2.2-S1 remain **not authorized**.

---

## 7. Confirmation — no implementation, database, AWS, or Git operations

| Activity | Result |
| --- | --- |
| Platform/customer auth, guards, resolvers, controllers, DTOs, API contracts | **None** |
| Prisma / SQL / migrations / grants / RLS / permissions / role mappings | **None** |
| Database connections, commands, or writes | **None** |
| Service start/stop | **None** |
| AWS/KMS | **None** |
| Git staging / commit / push / reset / clean / stash / checkout / branch | **None** |
| Dirty / untracked tree (incl. `packages/database/`) | **Preserved** (untouched) |

---

## 8. Documentation consistency review

| Check | Result |
| --- | --- |
| D-C22-06 LOCKED in decision register | **Pass** |
| Separate platform authentication explicitly documented | **Pass** |
| Customer authentication remains unchanged | **Pass** |
| Platform and customer catalogues remain separate; cross-namespace prohibited | **Pass** |
| Platform requests fail closed until separately implemented/validated | **Pass** |
| SSA remains mandatory for support-content access | **Pass** |
| D-C22-01…05 remain LOCKED with prior approved content | **Pass** |
| D-C22-05 customer-only `GET /roles` pilot not expanded | **Pass** |
| D-C22-07 remains OPEN | **Pass** |
| Preflight §11 does not authorize C2.2 implementation | **Pass** |
| Prior decision record reports left as historical snapshots | **Pass** |

No documentation inconsistencies requiring remediation were found beyond the intentional §11 status update for D-C22-06.

---

## Stop

D-C22-06 is recorded. Do not proceed to D-C22-07 or begin C2.2-S1 / platform authentication implementation until separately authorized.
