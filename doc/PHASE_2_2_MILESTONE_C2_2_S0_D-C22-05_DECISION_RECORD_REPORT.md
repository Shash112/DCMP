# Phase 2.2 Milestone C2.2-S0 — D-C22-05 Decision Record Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Decision ID | **D-C22-05** |
| Status | **APPROVED / LOCKED** |
| Mode | Documentation only |

---

## 1. Decision ID and approval status

| Item | Value |
| --- | --- |
| **ID** | D-C22-05 |
| **Topic** | Pilot route set for first guard wiring |
| **Status** | **APPROVED / LOCKED** |
| **Locked date** | 2026-11-24 |
| **Authority** | Explicit Product Owner message to record D-C22-05 |
| **Approved outcome** | One customer-only, read-only `GET /roles` as the initial C2.2 authorization pilot |
| **Implementation authorized** | **No** |

---

## 2. Exact approved decision

### Pilot route

| Field | Value |
| --- | --- |
| HTTP method | `GET` |
| Route | `/roles` |
| Module | Existing `RolesModule` |
| Principal type | Customer principal only |
| Operation | Read-only |
| Scope | Minimal pilot for C2.2 authorization enforcement |

### Authorization requirements

1. The route must require explicit permission metadata.
2. The permission must belong to the approved customer permission catalogue.
3. The exact permission key and its role mapping must be verified against the authoritative C2.1 catalogue and mapping records before implementation. Do **not** invent or assume a permission key. Source-of-truth references inspected (not modified): `doc/PHASE_2_2_MILESTONE_C2_1B_FINAL_MAPPING_LOCK.md` and related C2.1 / D-C21B decision records. **No permission key was selected in this recording.**
4. Use `allOf` evaluation semantics, consistent with D-C22-01.
5. Unauthorized customer users must receive an authorization denial.
6. Authorization-denial events must be audited.
7. Tenant isolation between Organization A and Organization B must be validated.

### Explicit exclusions

- No create, update, or delete routes.
- No role-assignment or role-unassignment APIs.
- No platform routes.
- No global guard rollout across all controllers.
- No platform principal implementation.
- No resource-scope evaluators from C2.3+.
- No expansion of the pilot beyond `GET /roles` without a separate Product Owner decision.

### Existing decision constraints preserved

- D-C22-01, D-C22-02, D-C22-03, D-C22-04 remain as previously approved.
- D-C22-06 continues to govern platform principal authentication (**OPEN**).
- D-C22-07 continues to govern role-assignment API scope (**OPEN**).

---

## 3. Documentation files created or modified

| File | Action |
| --- | --- |
| `doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md` | **Updated** — D-C22-05 locked; status summary 4→5 of 7 locked; D-C22-06 and D-C22-07 remain OPEN; D-C22-01…04 approved content preserved |
| `doc/PHASE_2_2_MILESTONE_C2_2_RBAC_RUNTIME_PREFLIGHT_REPORT.md` | **Updated** §11 only — D-C22-05 status → LOCKED with approved outcome; historical open framing noted as superseded; D-C22-01…04 unchanged; D-C22-06/07 remain OPEN |
| `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-05_DECISION_RECORD_REPORT.md` | **Created** (this report) |
| C2.1 catalogue / final mapping lock documents | **Inspected only** — not modified |

---

## 4. Register status before and after

| Item | Before | After |
| --- | --- | --- |
| Locked count | **4 of 7** (D-C22-01…04) | **5 of 7** (D-C22-01…05) |
| D-C22-05 | **OPEN** | **LOCKED — APPROVED** |
| Open decisions | D-C22-05…07 | D-C22-06, D-C22-07 |

---

## 5. Confirmation — previously locked decisions unchanged

| Decision | Status | Content |
| --- | --- | --- |
| D-C22-01 | Remains **LOCKED — APPROVED** | Unchanged: `allOf` / `anyOf`; explicit mode |
| D-C22-02 | Remains **LOCKED — APPROVED** | Unchanged: YES — strict default-deny |
| D-C22-03 | Remains **LOCKED — APPROVED** | Unchanged: no cross-request caching |
| D-C22-04 | Remains **LOCKED — APPROVED** | Unchanged: `/auth/me` roles + effective permission keys |

Only open-decision pointers and preservation notes were refreshed; approved semantics/rules were not altered.

---

## 6. Confirmation — remaining open decisions

| Decision | Status after this recording |
| --- | --- |
| D-C22-06 | **OPEN** |
| D-C22-07 | **OPEN** |
| D1–D8 / D-C21B-01…17 / D-C21B-B1-A / D-C21B-IMPL | **Unchanged** |

No additional Product Owner decisions or assumptions were introduced. Exact pilot permission key was **not** selected. C2.2-S1 and `GET /roles` implementation remain **not authorized**.

---

## 7. Confirmation — no implementation, database, AWS, or Git operations

| Activity | Result |
| --- | --- |
| `GET /roles` / guard / decorator / controller / DTO / test implementation | **None** |
| Prisma / SQL / migrations / permissions / role-mapping changes | **None** |
| Database connections, commands, or writes | **None** |
| Service start/stop | **None** |
| AWS/KMS | **None** |
| Git staging / commit / push / reset / clean / stash / checkout / branch | **None** |
| Dirty / untracked tree (incl. `packages/database/`) | **Preserved** (untouched) |

---

## 8. Documentation consistency review

| Check | Result |
| --- | --- |
| D-C22-05 LOCKED in decision register | **Pass** |
| Exact `GET /roles` pilot scope recorded | **Pass** |
| Customer-only and read-only restrictions explicit | **Pass** |
| `allOf` semantics recorded | **Pass** |
| Authz-deny audit and Org A/B isolation included | **Pass** |
| Exact permission key deferred to C2.1 verification (not selected) | **Pass** |
| D-C22-01…04 remain LOCKED with prior approved content | **Pass** |
| D-C22-06 and D-C22-07 remain OPEN | **Pass** |
| Preflight §11 does not authorize C2.2 implementation | **Pass** |
| Prior decision record reports left as historical snapshots | **Pass** |

No documentation inconsistencies requiring remediation were found beyond the intentional §11 status update for D-C22-05.

---

## Stop

D-C22-05 is recorded. Do not proceed to D-C22-06 or begin C2.2-S1 / `GET /roles` implementation until separately authorized.
