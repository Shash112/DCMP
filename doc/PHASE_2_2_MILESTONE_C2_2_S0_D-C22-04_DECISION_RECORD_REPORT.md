# Phase 2.2 Milestone C2.2-S0 — D-C22-04 Decision Record Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Decision ID | **D-C22-04** |
| Status | **APPROVED / LOCKED** |
| Mode | Documentation only |

---

## 1. Decision ID and approval status

| Item | Value |
| --- | --- |
| **ID** | D-C22-04 |
| **Topic** | `/auth/me` response contract |
| **Status** | **APPROVED / LOCKED** |
| **Locked date** | 2026-11-24 |
| **Authority** | Explicit Product Owner message to record D-C22-04 |
| **Approved outcome** | Include assigned roles and the complete effective permission key list directly in `/auth/me`; no separate permissions endpoint in C2.2; no permission snapshots in access tokens |
| **Implementation authorized** | **No** |

---

## 2. Exact approved rules

1. `/auth/me` must return the authenticated user's identity and session context.
2. It must include the active organization context.
3. It must include the user's assigned customer roles, resolved from the authoritative `user_roles` graph, consistent with D3.
4. It must include the complete effective customer permission key list resolved from PostgreSQL.
5. Do not create a separate permissions endpoint in C2.2.
6. Do not include permission snapshots or full permission arrays in access tokens.
7. Permission resolution must follow D-C22-03:
   - Resolve from PostgreSQL for every `/auth/me` request.
   - Use the existing `TenantTransactionService` and tenant-scoped transaction.
   - Do not use cross-request permission caching.
   - Request-local reuse is allowed only within that request.
8. The frontend may use returned permissions to control UI visibility, but backend authorization guards remain authoritative.
9. Do not add platform-specific identity or permission fields as part of this decision. Platform principal handling remains subject to D-C22-06.

### Illustrative response shape (not a final implementation contract)

```json
{
  "sub": "user-id",
  "orgId": "organization-id",
  "sid": "session-id",
  "roles": [
    "ORG_ADMIN"
  ],
  "permissions": [
    "organization.read",
    "organization.update",
    "users.read"
  ]
}
```

Actual permission values are dynamically resolved from the database and depend on the user's current role assignments. This example does **not** settle additional DTO details, optional fields, error responses, or platform identity semantics.

---

## 3. Documentation files created or modified

| File | Action |
| --- | --- |
| `doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md` | **Updated** — D-C22-04 locked; status summary 3→4 of 7 locked; D-C22-05…07 remain OPEN; D-C22-01…03 approved content preserved |
| `doc/PHASE_2_2_MILESTONE_C2_2_RBAC_RUNTIME_PREFLIGHT_REPORT.md` | **Updated** §11 only — D-C22-04 status → LOCKED with approved outcome; historical open framing noted as superseded; D-C22-01…03 unchanged; D-C22-05…07 remain OPEN |
| `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-04_DECISION_RECORD_REPORT.md` | **Created** (this report) |

---

## 4. Register status before and after

| Item | Before | After |
| --- | --- | --- |
| Locked count | **3 of 7** (D-C22-01, D-C22-02, D-C22-03) | **4 of 7** (D-C22-01, D-C22-02, D-C22-03, D-C22-04) |
| D-C22-04 | **OPEN** | **LOCKED — APPROVED** |
| Open decisions | D-C22-04…07 | D-C22-05…07 |

---

## 5. Confirmation — previously locked decisions unchanged

| Decision | Status | Content |
| --- | --- | --- |
| D-C22-01 | Remains **LOCKED — APPROVED** | Unchanged: `allOf` / `anyOf`; explicit mode |
| D-C22-02 | Remains **LOCKED — APPROVED** | Unchanged: YES — strict default-deny; rules 1–7 |
| D-C22-03 | Remains **LOCKED — APPROVED** | Unchanged: no cross-request caching; six approved rules |

Only open-decision pointers and preservation notes were refreshed; approved semantics/rules were not altered.

---

## 6. Confirmation — remaining open decisions

| Decision | Status after this recording |
| --- | --- |
| D-C22-05 | **OPEN** |
| D-C22-06 | **OPEN** |
| D-C22-07 | **OPEN** |
| D1–D8 / D-C21B-01…17 / D-C21B-B1-A / D-C21B-IMPL | **Unchanged** |

No additional Product Owner decisions or assumptions were introduced. C2.2-S1 and later stages remain **not authorized**.

---

## 7. Confirmation — no implementation, database, AWS, or Git operations

| Activity | Result |
| --- | --- |
| Application / `/auth/me` / DTO / OpenAPI / guard / resolver changes | **None** |
| Prisma / SQL / migrations / config / test changes | **None** |
| Database connections, commands, or writes | **None** |
| Service start/stop | **None** |
| AWS/KMS | **None** |
| Git staging / commit / push / reset / clean / stash / checkout / branch | **None** |
| Dirty / untracked tree (incl. `packages/database/`) | **Preserved** (untouched) |

---

## 8. Documentation consistency review

| Check | Result |
| --- | --- |
| D-C22-04 LOCKED in decision register | **Pass** |
| All nine approved response rules recorded | **Pass** |
| Illustrative JSON clearly marked as non-final contract | **Pass** |
| D-C22-01 / D-C22-02 / D-C22-03 remain LOCKED with prior approved content | **Pass** |
| D-C22-05…07 remain OPEN | **Pass** |
| Preflight §11 does not authorize C2.2 implementation | **Pass** — design-only lock note retained |
| Prior decision record reports left as historical snapshots | **Pass** |

No documentation inconsistencies requiring remediation were found beyond the intentional §11 status update for D-C22-04.

---

## Stop

D-C22-04 is recorded. Do not proceed to D-C22-05 or begin C2.2-S1 until separately authorized.
