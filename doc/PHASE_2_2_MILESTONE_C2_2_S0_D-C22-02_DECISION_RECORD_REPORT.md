# Phase 2.2 Milestone C2.2-S0 — D-C22-02 Decision Record Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Decision ID | **D-C22-02** |
| Status | **APPROVED / LOCKED** |
| Mode | Documentation only |

---

## 1. Decision ID and approval status

| Item | Value |
| --- | --- |
| **ID** | D-C22-02 |
| **Topic** | Strict authorization metadata / default-deny mode |
| **Status** | **APPROVED / LOCKED** |
| **Locked date** | 2026-11-24 |
| **Authority** | Explicit Product Owner message to record D-C22-02 |
| **Approved outcome** | **YES — strict default-deny** |
| **Implementation authorized** | **No** |

---

## 2. Exact approved rules

1. Every protected route registered under the authorization system must explicitly declare permission metadata.
2. A protected route with missing or ambiguous permission metadata must fail closed and deny access.
3. Public routes must be explicitly marked public.
4. Authentication and authorization guards must never silently skip required authorization checks.
5. Existing authentication-only routes must be reviewed and classified before strict enforcement is enabled.
6. Do not automatically classify existing routes as public or protected without examining their intended access requirements.
7. Preserve D-C22-01:
   - `allOf` = AND.
   - `anyOf` = OR.
   - Evaluation mode must be explicit.

---

## 3. Documentation files created or modified

| File | Action |
| --- | --- |
| `doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md` | **Updated** — D-C22-02 locked; status summary → 2 of 7 locked; D-C22-03…07 remain OPEN; D-C22-01 unchanged |
| `doc/PHASE_2_2_MILESTONE_C2_2_RBAC_RUNTIME_PREFLIGHT_REPORT.md` | **Updated** §11 only — D-C22-02 status → LOCKED with approved outcome; historical open framing noted as superseded; D-C22-01 unchanged; D-C22-03…07 remain OPEN |
| `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-02_DECISION_RECORD_REPORT.md` | **Created** (this report) |

---

## 4. Confirmation — D-C22-01 unchanged

| Item | Result |
| --- | --- |
| D-C22-01 status | Remains **LOCKED — APPROVED** |
| D-C22-01 semantics | Unchanged: `allOf` = AND; `anyOf` = OR; evaluation mode must be explicit |
| D-C22-01 register section | Preserved; D-C22-02 explicitly records preservation of D-C22-01 |

---

## 5. Confirmation — other decision statuses

| Decision | Status after this recording |
| --- | --- |
| D-C22-01 | **LOCKED** (unchanged) |
| D-C22-02 | **LOCKED** |
| D-C22-03 | **OPEN** |
| D-C22-04 | **OPEN** |
| D-C22-05 | **OPEN** |
| D-C22-06 | **OPEN** |
| D-C22-07 | **OPEN** |
| D1–D8 / D-C21B-01…17 / D-C21B-B1-A / D-C21B-IMPL | **Unchanged** |

No additional Product Owner decisions or assumptions were introduced.

---

## 6. Confirmation — no implementation, database, AWS, or Git operations

| Activity | Result |
| --- | --- |
| Application / guard / decorator implementation | **None** |
| Prisma / SQL / migrations / API changes | **None** |
| Database connections or writes | **None** |
| AWS/KMS | **None** |
| Git staging / commit / push / reset / clean / stash / checkout / branch | **None** |
| C2.2-S1 or subsequent implementation | **Not started** |
| Dirty / untracked tree (incl. `packages/database/`) | **Preserved** (untouched) |

---

## Stop

D-C22-02 is recorded. Do not begin C2.2-S1 until separately authorized.
