# Phase 2.2 Milestone C2.2-S2 — Product Owner Authorization Decision Record

| Field | Value |
| --- | --- |
| Decision ID | **D-C22-S2-IMPL** |
| Milestone | Phase 2.2 → Milestone C2.2 → **S2: Permission Decorator and Guard** |
| Record date | 2026-11-24 |
| **Approved at** | **2026-11-24** |
| Companion preflight | `doc/PHASE_2_2_MILESTONE_C2_2_S2_PERMISSION_GUARD_IMPLEMENTATION_PREFLIGHT.md` |
| Companion register | `doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md` |
| Companion readiness | `doc/PHASE_2_2_MILESTONE_C2_2_IMPLEMENTATION_READINESS_REVIEW.md` |
| **Product Owner decision status** | **APPROVED** |
| Implementation authorized by this record | **Yes** — within the scope and exclusions below |

---

## 1. Decision ID and milestone

| Item | Value |
| --- | --- |
| Decision ID | **D-C22-S2-IMPL** |
| Title | C2.2-S2 Permission Decorator and Guard — Product Owner implementation authorization |
| Stage | C2.2-S2 |
| Depends on design locks | D-C22-01, D-C22-02, D-C22-03 (and related S0 locks); does not reopen them |
| Depends on prior stage | C2.2-S1 customer permission resolution service (accepted with limitations) |

---

## 2. Product Owner decision status

### **APPROVED**

The Product Owner explicitly approved **D-C22-S2-IMPL** and authorized implementation of C2.2-S2 on **2026-11-24**.

Prior status was `PENDING` (documentation-only record). Design readiness and locked S0 decisions alone did not authorize coding; this explicit approval does.

| Status meaning | |
| --- | --- |
| `PENDING` | S2 coding not authorized (historical) |
| `APPROVED` | S2 coding authorized **only** within §3 scope and §4 exclusions |

---

## 3. Exact authorization scope (APPROVED)

Authorization covers **only**:

1. Implement `@RequirePermissions` metadata decorator (explicit `mode` + `permissions`).
2. Implement `PermissionsGuard`.
3. Support explicit evaluation modes:
   - `allOf` — AND semantics
   - `anyOf` — OR semantics
4. Enforce strict default-deny behavior **within routes explicitly protected by `PermissionsGuard`**.
5. Reject missing or ambiguous permission metadata on those routes.
6. Reject empty, duplicate, unknown, and platform-namespace permission keys.
7. Resolve permissions only through existing `CustomerPermissionResolutionService.resolveEffectivePermissionKeys()`.
8. Use `trustedTenantFromVerifiedAuth` and verified authentication context (`req.verifiedAuth`).
9. Preserve existing `TenantTransactionService` and S1 tenant-scoped resolution path (do not rewrite S1).
10. Register/use the guard **locally**; do **not** enable a global `APP_GUARD`. Live route attachment of the guard is deferred to **S3** (see exclusions).
11. Add unit tests for:
    - metadata validation
    - authentication requirements
    - `allOf` / `anyOf` behavior
    - missing metadata
    - invalid permissions
    - resolver errors
    - JWT permission/role claims being ignored
12. Add appropriate integration tests using existing isolated C2.2 fixtures where practical (no fixture mutation).

Optional within this approval (per S2 preflight): define an unused `@Public` decorator for later global-enablement planning — **without** applying it to live routes in S2.

---

## 4. Explicit exclusions

S2 authorization does **not** permit:

- Modifying existing live controllers or routes
- Implementing `GET /roles` (S3)
- Adding authorization-denial audit events (S3)
- Modifying `/auth/me` (S4)
- Implementing platform authentication or authorization (S5 / D-C22-06)
- Adding role assignment or role-management APIs (D-C22-07)
- Enabling a global authorization guard (`APP_GUARD`)
- Classifying / marking existing public, authentication-only, or support routes on live controllers
- Modifying SQL, migrations, Prisma schema, grants, RLS policies, permission catalogues, or role mappings
- Modifying fixtures or database records
- Changing AWS/KMS resources or production configuration
- Staging, committing, or pushing Git changes (unless separately requested)

---

## 5. Conditions and dependencies

| Condition / dependency | Requirement |
| --- | --- |
| S1 service | Must remain the sole customer permission resolution authority |
| `DCMP_PRISMA_RUNTIME=true` | Required for S1 provider DI / guard integration tests |
| No global `APP_GUARD` | Mandatory for S2 |
| No live controller edits in S2 | Mandatory |
| Support / `/auth/me` classification | Remains unresolved for future global enablement; S2 must not silently decide |
| S1 org-status limitation | Inherited; do not invent organization suspension policy in S2 |
| D-C22-01…07 | Remain **LOCKED**; S2 implements within those design locks |

---

## 6. Rollback expectations

If S2 must be rolled back after implementation:

1. Remove or unregister `PermissionsGuard` / decorator exports from Nest modules.
2. Delete or disable S2 unit/integration tests as needed for a clean tree.
3. Leave S1 `CustomerPermissionResolutionService` intact.
4. Leave all live controllers/routes unchanged (S2 must not have modified them).
5. No database, schema, grant, RLS, catalogue, or fixture rollback should be required.

---

## 7. Relationship to S1 and planned S3

| Stage | Relationship |
| --- | --- |
| **S1** | Prerequisite complete (`PASS WITH LIMITATIONS`). S2 consumes `resolveEffectivePermissionKeys` without changing S1 contracts. |
| **S2** (this record) | Decorator + guard + tests; local registration only; **APPROVED** |
| **S3** | Planned consumer: `GET /roles` with guard + `@RequirePermissions({ mode: 'allOf', permissions: ['customer.roles.read'] })` — **requires separate PO authorization** |

---

## 8. Confirmation

| Statement | Status |
| --- | --- |
| Product Owner status is `APPROVED` | **Yes** |
| S2 implementation authorized within §3 / §4 | **Yes** |
| S3 / live route attachment authorized | **No** |
| Global `APP_GUARD` authorized | **No** |

---

## Stop (post-approval)

Implement S2 only. Do **not** begin S3 without separate Product Owner authorization.
