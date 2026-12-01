# P3-M2.0 — Locations & Departments API Contract Report

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Mode | Contract / validation-schema preparation only |
| Assessment | `doc/PHASE_3_M2_READINESS_ASSESSMENT.md` |
| Decision record | `doc/PHASE_3_M2_0_CONTRACT_DECISION_RECORD.md` |
| Final alignment | `doc/PHASE_3_M2_0_FINAL_CONTRACT_ALIGNMENT_REPORT.md` |
| Nest implementation | **Not started** |
| Conclusion | **P3-M2.0 CONTRACTS COMPLETE** (addendum D-P3-M2-08 / D-P3-M2-09 aligned) |

---

## 1. Locked PO decisions (applied)

| # | Decision | Applied |
| --- | --- | --- |
| 1 | Full thin CRUD + soft-delete | OpenAPI paths + Zod create/patch/list/view |
| 2 | Locations flat | No `parentId` on location schemas; OpenAPI states flat |
| 3 | Departments optional same-org parent | `parentId` on dept create/patch; cycle/self rules documented |
| 4 | Manage permissions for all verbs | Documented; keys unchanged |
| 5 | Live postgres isolation mandatory | Test matrix §8 |
| 6 | API-only | No frontend artifacts |
| 7 | Minimal in-process audit categories | Added to `AuthAuditCategory` |
| **D-P3-M2-08** | Dept soft-delete dependency rejects | OpenAPI DELETE 400; `RESOURCE_HAS_DEPENDENCIES`; no cascade; no teams APIs |
| **D-P3-M2-09** | Matching pagination for locations & departments | Query defaults page=1 / pageSize=50 (max 100); list `{ items, page, pageSize, total }`; sort allowlist + `id` ASC tie-breaker |
---

## 2. Existing schema findings

Inspected: `S01_stage1_foundation.sql`, `packages/database/prisma/models/02_identity.prisma`, prior OpenAPI, routes, permission catalogue, M1 org schemas, B5 locations tests.

### `public.locations` / Prisma `locations`

| Column | Notes |
| --- | --- |
| `id` UUID PK | Immutable |
| `organization_id` UUID NOT NULL | Tenant ownership; FK → organizations |
| `code` TEXT NOT NULL | Unique per `(organization_id, code)` |
| `name` TEXT NOT NULL | Mutable |
| `parent_id` UUID NULL | FK `(organization_id, parent_id)` → locations; **PO: unused for M2 flat API** |
| `deleted_at` TIMESTAMPTZ NULL | Soft-delete |
| `created_at` TIMESTAMPTZ NOT NULL | Immutable; **no `updated_at` column** |

### `public.departments` / Prisma `departments`

Same shape as locations. `parent_id` **is** used for optional hierarchy. Teams table references departments — **teams APIs deferred**.

### Prior OpenAPI invents (corrected)

| Removed invent | Reason |
| --- | --- |
| Location `address`, `timeZone` | Not in SQL/Prisma |
| Department `locationId` | Not a departments column |

### Permissions (unchanged)

- `customer.locations.manage`
- `customer.departments.manage`  
  Mapped to ORG_ADMIN and ORG_OWNER in C2.1b inventory (consume-only `user_roles`).

---

## 3. Endpoint contract table

Security (all): `DpopBoundAuthGuard` + `PermissionsGuard` + `trustedTenantFromVerifiedAuth` + `TenantTransactionService` + RLS as `dcmp_app`. Client `organizationId` never establishes authority.

### Locations — permission `customer.locations.manage`

| Method | Path | Body allowlist | Success | Key errors |
| --- | --- | --- | --- | --- |
| GET | `/api/v1/locations` | Query: page (default 1), pageSize (default 50, max 100), sortBy∈{code,name,createdAt}, sortOrder | 200 `LocationListResponse` | 401, 403 |
| POST | `/api/v1/locations` | `code`, `name` (strict) | 200 `LocationView` | 400, 401, 403, **409** duplicate code |
| GET | `/api/v1/locations/{locationId}` | — | 200 `LocationView` | 401, 403, **404** missing/soft-deleted/other-tenant |
| PATCH | `/api/v1/locations/{locationId}` | `code?`, `name?` (≥1) | 200 `LocationView` | 400, 401, 403, 404, **409** |
| DELETE | `/api/v1/locations/{locationId}` | — | 200 `SoftDeleteAck` | 401, 403, **404** (incl. repeat delete) |

List excludes `deleted_at IS NOT NULL`. Writers must leave `parent_id` null. List sort uses allowlist then **`id ASC`** tie-breaker. Envelope: `{ items, page, pageSize, total }`.

### Departments — permission `customer.departments.manage`

| Method | Path | Body allowlist | Success | Key errors |
| --- | --- | --- | --- | --- |
| GET | `/api/v1/departments` | Same list query + same pagination defaults | 200 `DepartmentListResponse` | 401, 403 |
| POST | `/api/v1/departments` | `code`, `name`, `parentId?` | 200 `DepartmentView` | 400 parent/self/cycle, 401, 403, **409** |
| GET | `/api/v1/departments/{departmentId}` | — | 200 `DepartmentView` | 401, 403, **404** |
| PATCH | `/api/v1/departments/{departmentId}` | `code?`, `name?`, `parentId?` (null clears) | 200 `DepartmentView` | 400, 401, 403, 404, **409** |
| DELETE | `/api/v1/departments/{departmentId}` | — | 200 `SoftDeleteAck` | 401, 403, **404**; **400** `RESOURCE_HAS_DEPENDENCIES` if active children or referencing teams |

Parent rules: active, same org, not self, no cycle; invalid parent → **400** (not a cross-tenant oracle). Soft-delete never cascades; teams APIs not in scope.

Immutable: `id`, `organizationId`, `createdAt`. Soft-deleted resources never returned on GET/list.

---

## 4. Zod schema inventory

| Schema | File |
| --- | --- |
| `OrgStructureCodeSchema`, `OrgStructureNameSchema` | `packages/validation-schemas/src/location.schema.ts` |
| `ListOrgStructureQuerySchema` | same (page=1, pageSize=50 default, max 100) |
| `CreateLocationSchema`, `PatchLocationSchema`, `LocationViewSchema`, `LocationListResponseSchema` | same |
| `CreateDepartmentSchema`, `PatchDepartmentSchema`, `DepartmentViewSchema`, `DepartmentListResponseSchema` | `packages/validation-schemas/src/department.schema.ts` |

All create/patch schemas use `.strict()`. Empty patches rejected. List response schemas share `{ items, page, pageSize, total }`.

---

## 5. OpenAPI changes

File: `docs/DCMP_API_OpenAPI_v1.0.yaml`

- Expanded `/locations` and `/departments` with get/patch/delete by id.
- Replaced invent schemas with `LocationView`, `LocationCreateRequest`, `LocationPatchRequest`, `DepartmentView`, `DepartmentCreateRequest`, `DepartmentPatchRequest`, `SoftDeleteAck`, `LocationListResponse`, `DepartmentListResponse`.
- Documented permissions, soft-delete, 409, flat locations, department parent rules.
- Constrained list `sortBy` enum; pagination defaults page=1 / pageSize=50 (max 100); deterministic `id` tie-breaker.
- Department DELETE documents HTTP 400 / `RESOURCE_HAS_DEPENDENCIES` for active children or referencing teams (no cascade).

---

## 6. Route constant changes

`packages/api-contracts/src/routes.ts`:

- `ORGANIZATIONS.LOCATION(locationId)`
- `ORGANIZATIONS.DEPARTMENT(departmentId)`  
  (collection constants retained)

---

## 7. Audit category decisions

Extended `AuthAuditCategory` in `apps/backend/src/modules/auth/audit/auth-audit.service.ts`:

| Category | When |
| --- | --- |
| `LOCATION_CREATE` | Successful create |
| `LOCATION_UPDATE` | Successful patch |
| `LOCATION_DELETE` | Successful soft-delete |
| `DEPARTMENT_CREATE` | Successful create |
| `DEPARTMENT_UPDATE` | Successful patch |
| `DEPARTMENT_DELETE` | Successful soft-delete |

Severity default **LOW** (align with M1 org mutations). Fail-open sink behavior unchanged. Authz denials remain `AUTHZ_DENIAL`.

---

## 8. Test matrix (M2.1 locations / M2.2 departments)

| Case | Mocked unit/HTTP | Live PostgreSQL |
| --- | --- | --- |
| Zod allowlist / reject unknown fields | **Required** | Optional |
| Create/update field allowlists | **Required** | **Required** |
| Unauthenticated → 401 | **Required** | **Required** |
| Missing manage permission → 403 | **Required** | **Required** |
| Org A/B list isolation | Strongly preferred mocked | **Mandatory** |
| Cross-tenant get/patch/delete → 404/403 | Preferred | **Mandatory** |
| Spoofed org claim/header rejected | **Required** | **Mandatory** |
| Duplicate code → 409 | Preferred | **Mandatory** |
| Soft-deleted excluded; repeat delete → 404 | Preferred | **Mandatory** |
| List pagination defaults + envelope + id tie-breaker | **Required** | Preferred |
| Dept delete with active children → 400 `RESOURCE_HAS_DEPENDENCIES` | Preferred | **Mandatory** (M2.2) |
| Dept delete with referencing teams → 400 (no cascade) | Preferred | **Mandatory** (M2.2) |
| Dept parent same-tenant; self/cycle → 400 | Preferred | **Mandatory** (M2.2) |
| Location rejects parentId in body | **Required** | Preferred |
| DB/transaction failure → 503 | Unit | Optional live fault-inject |
| Audit category emitted on mutate | Unit | Preferred live assert |

**Distinction:** Mocked Nest proves wiring; live suite on `dcmp_c2_rbac` as `dcmp_app` proves RLS + PermissionsGuard. Live suite may override DPoP guard (M1 pattern) — not full production DPoP login proof.

---

## 9. Schema limitations / open questions (non-blocking)

1. **No `updated_at`** on locations/departments — PATCH does not return an updated timestamp column.  
2. **`locations.parent_id` unused** by API despite FK — M2.1 must not populate it.  
3. Soft-deleting a department with active children or referencing teams — **LOCKED** by D-P3-M2-08 → HTTP **400** / `RESOURCE_HAS_DEPENDENCIES`; never cascade; teams APIs remain out of scope.  
4. Validation **422** vs **400** depends on Nest pipe vs Zod service errors — both acceptable if stable codes used.

No unresolved question blocks contract completeness for PO review.

---

## 10. Files created or modified

| Action | Path |
| --- | --- |
| **Created** | `packages/validation-schemas/src/location.schema.ts` |
| **Created** | `packages/validation-schemas/src/department.schema.ts` |
| **Created** | `packages/shared-types/src/org-structure.ts` |
| **Created** | `doc/PHASE_3_M2_0_CONTRACT_DECISION_RECORD.md` |
| **Created** | `doc/PHASE_3_M2_0_API_CONTRACT_REPORT.md` |
| **Modified** | `packages/validation-schemas/src/index.ts` |
| **Modified** | `packages/shared-types/src/index.ts` |
| **Modified** | `packages/api-contracts/src/routes.ts` |
| **Modified** | `packages/api-contracts/src/status-codes.ts` (`RESOURCE_HAS_DEPENDENCIES`) |
| **Modified** | `docs/DCMP_API_OpenAPI_v1.0.yaml` |
| **Modified** | `apps/backend/src/modules/auth/audit/auth-audit.service.ts` (category union only) |

**Addendum also updated:** Zod list envelopes / pageSize default 50; shared `OrgStructureListResponse`; OpenAPI list schemas + dept DELETE 400; decision record D-P3-M2-08/09.

**Not modified:** Prisma models, SQL migrations, grants/RLS, Nest controllers/services/modules, frontend, `.env`, Git.

---

## 11. Confirmation — restrictions honored

| Restriction | Honored? |
| --- | --- |
| No Nest endpoint implementation | **Yes** |
| No Prisma/SQL/grants/RLS/permission mapping changes | **Yes** |
| No DB queries/mutations / live postgres suite | **Yes** |
| No service / AWS / KMS / `.env` / Git mutations | **Yes** |
| Dirty/untracked preserved | **Yes** |
| No frontend / no M2.1 or M2.2 start | **Yes** |

Source-level typechecks (no DB): `pnpm --filter @dcmp/validation-schemas|@dcmp/shared-types|@dcmp/api-contracts typecheck` → **PASS**.

---

## 12. Conclusion

### P3-M2.0 CONTRACTS COMPLETE

Contracts are aligned to the real `locations`/`departments` schema, PO locks, M1 security pattern, and a mandatory live isolation test matrix. **Await PO review before authorizing P3-M2.1 (Locations Nest implementation).**
