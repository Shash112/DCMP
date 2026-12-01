# Phase 2.2 Milestone C2.2-S0 — D-C22-07 Decision Record Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Decision ID | **D-C22-07** |
| Status | **APPROVED / LOCKED** |
| Mode | Documentation only |
| S0 status | **7 of 7 locked** — C2.2-S0 design lock complete; **implementation not authorized** |

---

## 1. Decision ID and approval status

| Item | Value |
| --- | --- |
| **ID** | D-C22-07 |
| **Topic** | Role-assignment and role-management API scope |
| **Status** | **APPROVED / LOCKED** |
| **Locked date** | 2026-11-24 |
| **Authority** | Explicit Product Owner message to record D-C22-07 |
| **Approved outcome** | Exclude role-assignment and role-management write APIs from C2.2; defer to a later milestone requiring separate PO authorization |
| **Implementation authorized** | **No** |

---

## 2. Exact approved rules

1. C2.2 will consume existing role assignments from the authoritative `user_roles` graph.
2. C2.2 will resolve effective permissions using existing role assignments.
3. C2.2 will enforce permissions through the approved authorization runtime.
4. C2.2 will not introduce role assignment or unassignment endpoints.
5. C2.2 will not introduce role creation, editing, or deletion APIs.
6. C2.2 will not modify role-to-permission mappings.
7. Existing database provisioning and isolated baseline role mappings remain unchanged.
8. Future role-management APIs require a separate Product Owner decision and separately authorized milestone.
9. Future role-management design must address:
   - Authorization and separation of duties.
   - Audit logging.
   - Input validation.
   - Tenant isolation.
   - Role-assignment and revocation behavior.

D-C22-05 remains limited to customer-only, read-only `GET /roles`. D-C22-07 does **not** authorize additional role-management endpoints.

---

## 3. Documentation files created or modified

| File | Action |
| --- | --- |
| `doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md` | **Updated** — D-C22-07 locked; status summary 6→**7 of 7** locked; open-decisions table empty; D-C22-01…06 approved content preserved; S0 stop condition updated |
| `doc/PHASE_2_2_MILESTONE_C2_2_RBAC_RUNTIME_PREFLIGHT_REPORT.md` | **Updated** §11 only — D-C22-07 status → LOCKED; historical open framing noted as superseded; all seven locks design-only; S0 complete note; no implementation authorization |
| `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-07_DECISION_RECORD_REPORT.md` | **Created** (this report) |

---

## 4. Register status before and after

| Item | Before | After |
| --- | --- | --- |
| Locked count | **6 of 7** (D-C22-01…06) | **7 of 7** (D-C22-01…07) |
| D-C22-07 | **OPEN** | **LOCKED — APPROVED** |
| Open S0 decisions | D-C22-07 | **None** |
| C2.2-S0 | Incomplete (1 open) | **Complete** (design lock only) |
| C2.2-S1 / runtime | Not authorized | **Still not authorized** |

---

## 5. Confirmation — previously locked decisions unchanged

| Decision | Status | Content |
| --- | --- | --- |
| D-C22-01 | Remains **LOCKED — APPROVED** | Unchanged: `allOf` / `anyOf`; explicit mode |
| D-C22-02 | Remains **LOCKED — APPROVED** | Unchanged: YES — strict default-deny |
| D-C22-03 | Remains **LOCKED — APPROVED** | Unchanged: no cross-request caching |
| D-C22-04 | Remains **LOCKED — APPROVED** | Unchanged: customer `/auth/me` contract |
| D-C22-05 | Remains **LOCKED — APPROVED** | Unchanged: customer-only `GET /roles` pilot; not expanded |
| D-C22-06 | Remains **LOCKED — APPROVED** | Unchanged: separate platform auth boundary |

Only open-decision pointers and preservation notes were refreshed; approved semantics/rules were not altered.

---

## 6. Confirmation — all seven S0 decisions locked

| Decision | Status after this recording |
| --- | --- |
| D-C22-01 | **LOCKED** |
| D-C22-02 | **LOCKED** |
| D-C22-03 | **LOCKED** |
| D-C22-04 | **LOCKED** |
| D-C22-05 | **LOCKED** |
| D-C22-06 | **LOCKED** |
| D-C22-07 | **LOCKED** |
| D1–D8 / D-C21B-01…17 / D-C21B-B1-A / D-C21B-IMPL | **Unchanged** |

**All seven S0 decisions being locked does not itself authorize runtime implementation.**

---

## 7. Confirmation — no implementation, database, AWS, or Git operations

| Activity | Result |
| --- | --- |
| Role assign/unassign/create/edit/delete APIs | **None** |
| Permission resolver, guards, `/auth/me` enrichment, `GET /roles` | **None** |
| Application code, tests, DTOs, API contracts | **None** |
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
| D-C22-07 LOCKED in decision register | **Pass** |
| D-C22-01 through D-C22-07 all LOCKED | **Pass** |
| Locked count **7 of 7** | **Pass** |
| `user_roles` remains authoritative assignment graph | **Pass** |
| Role-assignment and role-management write APIs explicitly excluded | **Pass** |
| D-C22-05 remains customer-only, read-only `GET /roles` | **Pass** |
| D-C22-01…06 remain LOCKED with prior approved content | **Pass** |
| Preflight §11 does not authorize C2.2 implementation | **Pass** |
| Prior decision record reports left as historical snapshots | **Pass** |

No documentation inconsistencies requiring remediation were found beyond the intentional §11 status update for D-C22-07.

---

## Stop — C2.2-S0 complete

D-C22-07 is recorded. **C2.2-S0 is complete.**

Do **not** start C2.2-S1. Do **not** implement the permission resolver, guards, `/auth/me` enrichment, or `GET /roles`. Await separate Product Owner authorization for implementation.
