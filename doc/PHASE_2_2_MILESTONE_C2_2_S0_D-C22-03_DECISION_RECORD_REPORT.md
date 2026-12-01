# Phase 2.2 Milestone C2.2-S0 — D-C22-03 Decision Record Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Decision ID | **D-C22-03** |
| Status | **APPROVED / LOCKED** |
| Mode | Documentation only |

---

## 1. Decision ID and approval status

| Item | Value |
| --- | --- |
| **ID** | D-C22-03 |
| **Topic** | Permission caching policy for C2.2 |
| **Status** | **APPROVED / LOCKED** |
| **Locked date** | 2026-11-24 |
| **Authority** | Explicit Product Owner message to record D-C22-03 |
| **Approved outcome** | **No cross-request permission caching in C2.2** |
| **Implementation authorized** | **No** |

---

## 2. Exact approved rules

1. **No cross-request permission caching:** Effective permissions must not be cached across separate HTTP requests in C2.2.
2. **Database-backed authorization:** Resolve effective permissions from PostgreSQL for every guarded sensitive request.
3. **Tenant transaction context:** Use the existing `TenantTransactionService` and its tenant-scoped transaction for customer permission resolution.
4. **No JWT permission snapshots:** Do not authorize requests using permission snapshots stored in access tokens or other potentially stale authentication claims.
5. **Request-local reuse:** Reusing a permission-resolution result within the same HTTP request is acceptable, provided it cannot survive into another request.
6. **Future caching:** Distributed or cross-request caching may be considered later only through a separate Product Owner decision that explicitly defines cache invalidation, permission revocation, and consistency guarantees.

---

## 3. Documentation files created or modified

| File | Action |
| --- | --- |
| `doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md` | **Updated** — D-C22-03 locked; status summary 2→3 of 7 locked; D-C22-04…07 remain OPEN; D-C22-01 and D-C22-02 approved content preserved |
| `doc/PHASE_2_2_MILESTONE_C2_2_RBAC_RUNTIME_PREFLIGHT_REPORT.md` | **Updated** §11 only — D-C22-03 status → LOCKED with approved outcome; historical open framing noted as superseded; D-C22-01/D-C22-02 unchanged; D-C22-04…07 remain OPEN |
| `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-03_DECISION_RECORD_REPORT.md` | **Created** (this report) |

---

## 4. Register status before and after

| Item | Before | After |
| --- | --- | --- |
| Locked count | **2 of 7** (D-C22-01, D-C22-02) | **3 of 7** (D-C22-01, D-C22-02, D-C22-03) |
| D-C22-03 | **OPEN** | **LOCKED — APPROVED** |
| Open decisions | D-C22-03…07 | D-C22-04…07 |

---

## 5. Confirmation — D-C22-01 and D-C22-02 unchanged

| Decision | Status | Content |
| --- | --- | --- |
| D-C22-01 | Remains **LOCKED — APPROVED** | Unchanged: `allOf` = AND; `anyOf` = OR; evaluation mode must be explicit |
| D-C22-02 | Remains **LOCKED — APPROVED** | Unchanged: YES — strict default-deny; rules 1–7 preserved |

Only open-decision pointers and preservation notes were refreshed so the register accurately reflects subsequent locks; approved semantics/rules were not altered.

---

## 6. Confirmation — remaining open decisions

| Decision | Status after this recording |
| --- | --- |
| D-C22-04 | **OPEN** |
| D-C22-05 | **OPEN** |
| D-C22-06 | **OPEN** |
| D-C22-07 | **OPEN** |
| D1–D8 / D-C21B-01…17 / D-C21B-B1-A / D-C21B-IMPL | **Unchanged** |

No additional Product Owner decisions or assumptions were introduced. C2.2-S1 and later stages remain **not authorized**.

---

## 7. Confirmation — no implementation, database, AWS, or Git operations

| Activity | Result |
| --- | --- |
| Application / guard / decorator / resolver implementation | **None** |
| Prisma / SQL / migrations / API / config / test changes | **None** |
| Database connections, commands, or writes | **None** |
| Service start/stop | **None** |
| AWS/KMS | **None** |
| Git staging / commit / push / reset / clean / stash / checkout / branch | **None** |
| Dirty / untracked tree (incl. `packages/database/`) | **Preserved** (untouched) |

---

## 8. Documentation consistency review

| Check | Result |
| --- | --- |
| D-C22-03 LOCKED in decision register | **Pass** |
| All six approved points present in register and this report | **Pass** |
| D-C22-01 / D-C22-02 remain LOCKED with prior approved content | **Pass** |
| D-C22-04…07 remain OPEN | **Pass** |
| Preflight §11 does not authorize C2.2 implementation | **Pass** — design-only lock note retained |
| Prior decision record reports (D-C22-01, D-C22-02) left as historical snapshots | **Pass** — not rewritten; their contemporaneous “OPEN” tables remain accurate as of those recordings |

No documentation inconsistencies requiring remediation were found beyond the intentional §11 status update for D-C22-03.

---

## Stop

D-C22-03 is recorded. Do not proceed to D-C22-04 or begin C2.2-S1 until separately authorized.
