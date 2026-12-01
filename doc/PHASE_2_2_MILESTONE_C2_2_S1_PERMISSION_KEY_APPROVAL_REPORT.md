# Phase 2.2 Milestone C2.2 — Pilot Permission-Key Approval Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Decision reference | **D-C22-05** follow-on acknowledgement |
| Status | **APPROVED / LOCKED** |
| Mode | Documentation only |
| Implementation authorized | **No** |

---

## 1. Approved permission key and scope

| Item | Value |
| --- | --- |
| **Approved key** | **`customer.roles.read`** |
| **Status** | **APPROVED / LOCKED** |
| **Scope** | Exact permission metadata for the customer-only, read-only **`GET /roles`** C2.2 RBAC runtime authorization pilot |
| **Evaluation mode** | `allOf` (per D-C22-01 / D-C22-05) |
| **Catalogue / mappings** | Existing C2.1 key; **no** catalogue or mapping changes authorized or performed |
| **Not approved by this decision** | `customer.roles.manage`; write APIs; platform keys; alternate invented keys |

### Authorization boundary (explicit)

This approval **only** confirms the permission key. It does **not** authorize:

- C2.2-S1 or any later implementation stage
- Nest Prisma / `DATABASE_URL` / `DCMP_PRISMA_RUNTIME` configuration
- Fixture creation (users / `user_roles`)
- Migrations, grants, RLS, privilege, or catalogue/mapping changes
- Database connections or writes
- AWS/KMS or Git operations

---

## 2. Documentation files created or modified

| File | Action |
| --- | --- |
| `doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md` | **Updated** — D-C22-05 locked-summary + new **Pilot permission-key acknowledgement** subsection; original deferred-key history preserved |
| `doc/PHASE_2_2_MILESTONE_C2_2_IMPLEMENTATION_READINESS_REVIEW.md` | **Updated** — key acknowledgement marked APPROVED / LOCKED; pilot-key blocker resolved; remaining conditions kept open |
| `doc/PHASE_2_2_MILESTONE_C2_2_S1_DATABASE_READINESS_PREFLIGHT_REPORT.md` | **Updated** — checklist item 13 → PASS; §13/§15/§16 reflect resolved acknowledgement; Nest/fixture/S1 blockers remain open |
| `doc/PHASE_2_2_MILESTONE_C2_2_S1_PERMISSION_KEY_APPROVAL_REPORT.md` | **Created** (this report) |

S0 decision record reports (D-C22-01…07) left as historical snapshots.

---

## 3. Confirmation — approval recorded

| Check | Result |
| --- | --- |
| Decision register records `customer.roles.read` APPROVED / LOCKED under D-C22-05 | **Yes** |
| Original D-C22-05 pilot route/scope history preserved | **Yes** |
| Technical verification + PO acknowledgement both documented | **Yes** |
| Pilot permission-key blocker treated as resolved in readiness/preflight docs | **Yes** |
| Implementation still not authorized | **Yes** |

---

## 4. Remaining blockers (explicitly open)

1. Nest Prisma runtime must be configured to an approved isolated database as **`dcmp_app`** (recommended: `dcmp_c2_rbac`).
2. **`DCMP_PRISMA_RUNTIME=true`** must be configured for the Nest runtime.
3. Org A/B **users** and **`user_roles`** fixtures require **separate** Product Owner authorization and provisioning.
4. **C2.2-S1 implementation** requires **separate explicit** Product Owner authorization.

---

## 5. Confirmation — no implementation or database changes

| Activity | Result |
| --- | --- |
| Application / test / Prisma / SQL / migration / env file changes | **None** |
| Database connections or writes | **None** |
| Fixture creation | **None** |
| AWS/KMS | **None** |
| Git staging / commit / push / branch | **None** |
| Dirty / untracked tree preserved | **Yes** |

---

## Stop

Pilot permission key `customer.roles.read` is recorded as APPROVED / LOCKED. Do **not** begin C2.2-S1 until separately authorized.
