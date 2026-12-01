# Phase 2.2 Milestone C2.2-S0 — D-C22-01 Decision Record Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Decision ID | **D-C22-01** |
| Status | **APPROVED / LOCKED** |
| Mode | Documentation only |

---

## 1. Decision ID and approval status

| Item | Value |
| --- | --- |
| **ID** | D-C22-01 |
| **Topic** | `@RequirePermissions` evaluation semantics |
| **Status** | **APPROVED / LOCKED** |
| **Locked date** | 2026-11-24 |
| **Authority** | Explicit Product Owner message to record D-C22-01 |
| **Implementation authorized** | **No** |

---

## 2. Exact approved semantics

Support **both** permission evaluation modes explicitly:

1. **`allOf`** — AND semantics. The authenticated principal must possess every listed permission.
2. **`anyOf`** — OR semantics. The authenticated principal must possess at least one listed permission.

Additional contract rules recorded in the decision register:

- The decorator/API contract must make the selected evaluation mode **explicit**.
- Do **not** silently infer an evaluation mode when permission metadata is missing or ambiguous.
- Ambiguous or missing mode metadata must **fail closed**.

---

## 3. Documentation files created or modified

| File | Action |
| --- | --- |
| `doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md` | **Created** — C2.2-S0 decision register; D-C22-01 locked; D-C22-02…07 open |
| `doc/PHASE_2_2_MILESTONE_C2_2_RBAC_RUNTIME_PREFLIGHT_REPORT.md` | **Updated** §11 only — D-C22-01 status → LOCKED; others remain OPEN; historical questions preserved |
| `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-01_DECISION_RECORD_REPORT.md` | **Created** (this report) |

---

## 4. Confirmation — no other decisions approved

| Decision | Status after this recording |
| --- | --- |
| D-C22-01 | **LOCKED** |
| D-C22-02 | **OPEN** (not approved) |
| D-C22-03 | **OPEN** (not approved) |
| D-C22-04 | **OPEN** (not approved) |
| D-C22-05 | **OPEN** (not approved) |
| D-C22-06 | **OPEN** (not approved) |
| D-C22-07 | **OPEN** (not approved) |
| D1–D8 / D-C21B-01…17 / D-C21B-B1-A / D-C21B-IMPL | **Unchanged** |

No additional Product Owner decisions or assumptions were introduced.

---

## 5. Confirmation — no implementation or database changes

| Activity | Result |
| --- | --- |
| Application / Prisma / SQL / migrations | **None** |
| Database connections or writes | **None** |
| AWS/KMS | **None** |
| Git staging / commit / push / reset / clean / stash / checkout / branch | **None** |
| C2.2-S1 or any implementation | **Not started** |

---

## Stop

D-C22-01 is recorded. Do not begin C2.2-S1 until separately authorized.
