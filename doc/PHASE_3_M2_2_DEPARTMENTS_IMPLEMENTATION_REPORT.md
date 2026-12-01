# P3-M2.2 — Departments HTTP API Implementation Report

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Authority | Product Owner — P3-M2.2 Departments implementation only |
| Contracts | P3-M2.0 finalized (D-P3-M2-08 / D-P3-M2-09) |
| Locations (M2.1) | Unchanged (no shared defect found) |
| Combined M2.3 / later Phase 3 | **Not started** |
| Conclusion | **P3-M2.2 DEPARTMENTS COMPLETE — AWAITING PO REVIEW** |

---

## 1. Endpoint implementation summary

| Method | Path | Permission | Behavior |
| --- | --- | --- | --- |
| GET | `/api/v1/departments` | `customer.departments.manage` | Paginated `{ items, page, pageSize, total }`; soft-deleted excluded |
| POST | `/api/v1/departments` | same | Create with optional `parentId`; HTTP **200**; duplicate code → **409** |
| GET | `/api/v1/departments/:departmentId` | same | Active same-tenant department or **404** |
| PATCH | `/api/v1/departments/:departmentId` | same | Allowlisted fields; parent/self/cycle validation; **404** / **409** as contracted |
| DELETE | `/api/v1/departments/:departmentId` | same | Soft-delete; **400** `RESOURCE_HAS_DEPENDENCIES` if active children or team refs; repeat → **404** |

Security stack (every verb): `DpopBoundAuthGuard` → `PermissionsGuard` → `trustedTenantFromVerifiedAuth` → `TenantTransactionService` (RLS as `dcmp_app`).

Audit (after successful mutate): `DEPARTMENT_CREATE` | `DEPARTMENT_UPDATE` | `DEPARTMENT_DELETE` via existing `AuthAuditService` (severity LOW, fail-open).

---

## 2. Parent validation and cycle prevention

| Rule | Implementation |
| --- | --- |
| Parent must be active + same org | `findFirst` with `organization_id`, `deleted_at: null` |
| Missing / soft-deleted / cross-tenant parent | HTTP **400** `VALIDATION_ERROR` (no cross-tenant oracle) |
| Self-parent | Reject when `parentId === departmentId` → **400** |
| Cycle on reparent | Walk ancestor chain of proposed parent; if current department appears → **400** |
| Clear parent | `parentId: null` on PATCH allowed |

Create validates parent before insert. Patch validates parent only when `parentId` is present in the body.

---

## 3. Soft-delete dependency checks (D-P3-M2-08)

Before setting `deleted_at`:

1. Count active child departments (`parent_id = id`, `deleted_at IS NULL`, same org).  
2. Count teams referencing the department (`department_id = id`, same org — any team row, including soft-deleted teams that still hold the FK).

If either count &gt; 0 → HTTP **400** / `RESOURCE_HAS_DEPENDENCIES` with a clear message.  
**Never** cascade-deletes children or teams. Teams APIs are not implemented (test seeds teams via `TenantTransactionService` only).

---

## 4. Tenant isolation and security

- Tenant authority exclusively from verified auth via `trustedTenantFromVerifiedAuth`.
- Client organization identifiers never establish scope.
- All DB work inside `TenantTransactionService.run`.
- Cross-tenant get/patch/delete → **404**.
- Spoofed `tenantClaim` → **403**.
- No new permissions; no guard/RLS weakening.
- Locations module not modified.

---

## 5. Contract compliance

| Requirement | Status |
| --- | --- |
| Pagination defaults page=1 / pageSize=50 / max 100 | **Yes** (`ListOrgStructureQuerySchema`) |
| List envelope `{ items, page, pageSize, total }` | **Yes** |
| sortBy/sortOrder allowlist + `id ASC` tie-breaker | **Yes** |
| Soft-deleted excluded from list/get | **Yes** |
| Unique `(organization_id, code)` → 409 `STATE_CONFLICT` | **Yes** (Prisma P2002) |
| Parent / self / cycle → 400 | **Yes** |
| Delete deps → 400 `RESOURCE_HAS_DEPENDENCIES` | **Yes** |
| No filtering / search / cursor pagination | **Yes** |

---

## 6. Exact files created and modified

### Created

| Path |
| --- |
| `apps/backend/src/modules/departments/departments.module.ts` |
| `apps/backend/src/modules/departments/departments.controller.ts` |
| `apps/backend/src/modules/departments/departments.service.ts` |
| `apps/backend/src/modules/departments/departments.errors.ts` |
| `apps/backend/src/modules/departments/dto/department.dto.ts` |
| `apps/backend/src/modules/departments/__tests__/departments.service.unit.spec.ts` |
| `apps/backend/src/modules/departments/__tests__/departments.controller.http.unit.spec.ts` |
| `apps/backend/src/modules/departments/__tests__/departments.controller.postgres.integration.spec.ts` |
| `doc/PHASE_3_M2_2_DEPARTMENTS_IMPLEMENTATION_REPORT.md` |

### Modified

| Path | Change |
| --- | --- |
| `apps/backend/src/app.module.ts` | Registered `DepartmentsModule` |
| `apps/backend/package.json` | Added `test:p3:m22:unit` and `test:p3:m22:postgres` |

### Not modified

Locations Nest module, `packages/database/**`, Prisma/SQL/grants/RLS/fixtures, Teams APIs, frontend, AWS/KMS/services, `.env` / secrets, Git.

---

## 7. Tests run and exact results

### 7.1 Unit tests (no PostgreSQL)

```text
pnpm --filter @dcmp/backend run test:p3:m22:unit
```

| Suite | Result |
| --- | --- |
| `departments.service.unit.spec.ts` | **13/13 PASS** |
| `departments.controller.http.unit.spec.ts` (mocked Nest HTTP) | **7/7 PASS** |
| **Total** | **20/20 PASS** |

Covers: Zod/pagination/sort, parent validation, unique→409, self-parent, cycle, children/teams dependency rejects, successful soft-delete + repeat 404, audit categories, 401/403/spoof wiring.

### 7.2 Live PostgreSQL HTTP (`dcmp_c2_rbac` as `dcmp_app`)

```text
pnpm --filter @dcmp/backend run test:p3:m22:postgres
```

| Suite | Result |
| --- | --- |
| `departments.controller.postgres.integration.spec.ts` | **7/7 PASS** |

Live evidence (not mocked DB):

1. Create + list pagination defaults + `DEPARTMENT_CREATE`  
2. Duplicate 409; same-org parent OK; **cross-tenant parent → 400**  
3. Get/patch; self-parent and **cycle → 400**; `DEPARTMENT_UPDATE`  
4. Active children block delete; **no cascade**; success when clear; list/get exclude deleted; repeat → 404  
5. Team reference blocks delete; **team row not cascade-deleted**  
6. 401 / 403; **Org A ↛ Org B** and reverse; spoof → 403  
7. `pageSize=101` → 400; identical-name sort ordered by `id ASC`

Cleanup removes suite-prefixed departments/teams and asserts Org A/B active department code baselines unchanged.

**Distinction:** Unit/mocked suites prove wiring and Zod. Only the postgres suite proves RLS + live PermissionsGuard + tenant isolation + dependency guards over HTTP.

---

## 8. Limitations / deferred

1. Soft-deleted department codes remain unique under `(organization_id, code)` — reuse after soft-delete not supported by schema.  
2. Live suite overrides `DpopBoundAuthGuard` (M1/M2.1 pattern) — not full production DPoP login proof.  
3. Team-reference check counts any team FK row (including soft-deleted teams); Teams APIs remain out of scope.  
4. Expected Prisma unique-violation log appears once during duplicate-code test (mapped to 409).  
5. Combined M2.3 acceptance / later Phase 3 milestones not started.

---

## 9. Exclusion confirmation

| Exclusion | Honored? |
| --- | --- |
| No Teams APIs / team management product surface | **Yes** |
| No org creation / invitations / domain verification | **Yes** |
| No platform / licensing / device / BFF / frontend | **Yes** |
| No Prisma schema / SQL migrations / grants / RLS / fixtures | **Yes** |
| No `packages/database/` modifications | **Yes** |
| No AWS / KMS / infrastructure / `.env` / secrets | **Yes** |
| No Git add/commit/push/reset/clean/stash | **Yes** |
| No `docker compose down -v` / volume deletes | **Yes** |
| Locations implementation unchanged | **Yes** |
| Dirty/untracked files preserved | **Yes** |
| M2.3 / later Phase 3 not started | **Yes** |

---

## 10. Stop point

### P3-M2.2 DEPARTMENTS COMPLETE

Departments HTTP API is implemented against finalized M2.0 contracts (including D-P3-M2-08 dependency rejects and D-P3-M2-09 pagination), secured with the M1/M2.1 pattern, and validated with **20** unit/mocked HTTP tests plus **7** live PostgreSQL HTTP tests.

**Stopped for Product Owner review.** Do not begin combined M2.3 acceptance or later Phase 3 work until PO authorization.
