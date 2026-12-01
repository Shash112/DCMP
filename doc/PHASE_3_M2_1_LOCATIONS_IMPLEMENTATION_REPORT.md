# P3-M2.1 — Locations HTTP API Implementation Report

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Authority | Product Owner — P3-M2.1 Locations implementation only |
| Contracts | P3-M2.0 finalized (+ D-P3-M2-09 pagination) |
| Nest Departments (M2.2) | **Not started** |
| Conclusion | **P3-M2.1 LOCATIONS COMPLETE — AWAITING PO REVIEW** |

---

## 1. Endpoint implementation summary

| Method | Path | Permission | Behavior |
| --- | --- | --- | --- |
| GET | `/api/v1/locations` | `customer.locations.manage` | Paginated list `{ items, page, pageSize, total }`; soft-deleted excluded |
| POST | `/api/v1/locations` | same | Create flat location (`code`, `name`); `parent_id` forced null; HTTP **200** |
| GET | `/api/v1/locations/:locationId` | same | Active same-tenant location or **404** |
| PATCH | `/api/v1/locations/:locationId` | same | Allowlisted `code`/`name`; **404** if missing/deleted/cross-tenant; **409** on duplicate code |
| DELETE | `/api/v1/locations/:locationId` | same | Soft-delete (`deleted_at`); repeat → **404**; no cascade |

Security stack (every verb): `DpopBoundAuthGuard` → `PermissionsGuard` → `trustedTenantFromVerifiedAuth` → `TenantTransactionService` (RLS as `dcmp_app`).

Audit (after successful mutate): `LOCATION_CREATE` | `LOCATION_UPDATE` | `LOCATION_DELETE` via existing `AuthAuditService` (severity LOW, fail-open sink).

---

## 2. Exact files created and modified

### Created

| Path |
| --- |
| `apps/backend/src/modules/locations/locations.module.ts` |
| `apps/backend/src/modules/locations/locations.controller.ts` |
| `apps/backend/src/modules/locations/locations.service.ts` |
| `apps/backend/src/modules/locations/locations.errors.ts` |
| `apps/backend/src/modules/locations/dto/location.dto.ts` |
| `apps/backend/src/modules/locations/__tests__/locations.service.unit.spec.ts` |
| `apps/backend/src/modules/locations/__tests__/locations.controller.http.unit.spec.ts` |
| `apps/backend/src/modules/locations/__tests__/locations.controller.postgres.integration.spec.ts` |
| `doc/PHASE_3_M2_1_LOCATIONS_IMPLEMENTATION_REPORT.md` |

### Modified

| Path | Change |
| --- | --- |
| `apps/backend/src/app.module.ts` | Registered `LocationsModule` |
| `apps/backend/package.json` | Added `test:p3:m21:unit` and `test:p3:m21:postgres` |

### Build artifacts refreshed (M2.0 sources → dist; no contract source edits in M2.1)

| Package | Action |
| --- | --- |
| `@dcmp/validation-schemas` | `pnpm build` (location schemas already authored in M2.0) |
| `@dcmp/shared-types` | `pnpm build` |
| `@dcmp/api-contracts` | `pnpm build` |

### Not modified

`packages/database/**`, Prisma/SQL/grants/RLS/fixtures, departments Nest code, frontend, AWS/KMS/services, `.env` / secrets, Git.

---

## 3. Security and tenant-isolation approach

- Tenant authority exclusively from `trustedTenantFromVerifiedAuth(req.verifiedAuth, { tenantClaim })`.
- Client `organizationId` in body/query/headers never establishes tenant scope.
- All DB access inside `TenantTransactionService.run` (sets `app.current_organization_id`).
- Reads/writes filter `organization_id = tenant.organizationId` and `deleted_at: null` (defense in depth with RLS).
- Cross-tenant get/patch/delete → **404** `RESOURCE_NOT_FOUND` (no disclosure).
- Spoofed `tenantClaim` → **403** (same as M1).
- Locations remain **flat**: create always sets `parent_id: null`; Zod rejects `parentId`.

---

## 4. Contract compliance (D-P3-M2-09 and M2.0)

| Requirement | Evidence |
| --- | --- |
| List defaults page=1, pageSize=50, max 100 | Zod `ListOrgStructureQuerySchema` + unit/live tests |
| Response `{ items, page, pageSize, total }` | Service return + HTTP suites |
| sortBy/sortOrder allowlist + `id ASC` tie-breaker | Prisma `orderBy: [sortField, { id: 'asc' }]` + live test 8 |
| Soft-deleted excluded | List/get `deleted_at: null`; live test 4 |
| Duplicate code → 409 `STATE_CONFLICT` | Prisma P2002 mapping + live test 2 |
| Soft-delete only; repeat → 404 | Live test 4 |
| No filtering/search/cursor | Strict Zod query; unknown keys → 400 |

---

## 5. Tests run and exact results

### 5.1 Unit tests (no PostgreSQL)

```text
pnpm --filter @dcmp/backend run test:p3:m21:unit
```

| Suite | Result |
| --- | --- |
| `locations.service.unit.spec.ts` | **9/9 PASS** |
| `locations.controller.http.unit.spec.ts` (mocked Nest HTTP) | **7/7 PASS** |
| **Total** | **16/16 PASS** |

Covers: Zod validation, pageSize max, sort order args, parentId rejection, unique→409, soft-delete repeat 404, audit categories, 401/403/spoof wiring.

### 5.2 Live PostgreSQL HTTP (isolated `dcmp_c2_rbac` as `dcmp_app`)

```text
pnpm --filter @dcmp/backend run test:p3:m21:postgres
```

| Suite | Result |
| --- | --- |
| `locations.controller.postgres.integration.spec.ts` | **8/8 PASS** |

Live evidence (not mocked DB):

1. Create + list pagination defaults + `LOCATION_CREATE` audit  
2. Duplicate code → 409 `STATE_CONFLICT`  
3. Get/patch + `LOCATION_UPDATE`  
4. Soft-delete excluded from list/get; repeat delete → 404; `LOCATION_DELETE`  
5. Missing auth → 401; employee without manage → 403  
6. **Org A ↛ Org B** and **Org B ↛ Org A** for get/patch/delete/list  
7. Spoofed client org claim → 403; resource remains Org A  
8. `pageSize=101` → 400; identical-name sort ordered by `id ASC`

Cleanup restores location baselines for Org A and Org B (suite-prefixed rows hard-deleted after soft-delete tests; active baseline codes asserted unchanged). Role baselines were not mutated by this suite.

**Distinction:** Unit/mocked suites prove wiring and Zod. Only the postgres suite proves RLS + live PermissionsGuard + tenant isolation over HTTP.

---

## 6. Limitations / notes

1. Soft-deleted location codes remain unique under `(organization_id, code)` (no partial unique index) — reuse after soft-delete is not supported by schema; out of M2.1 scope.  
2. Live suite overrides `DpopBoundAuthGuard` with a verified-auth test guard (same M1 pattern) — not a full production DPoP login proof.  
3. Expected Prisma unique-violation log appears once during duplicate-code test (mapped to 409).  
4. Departments API intentionally not implemented.

---

## 7. Exclusion confirmation

| Exclusion | Honored? |
| --- | --- |
| No Departments / Teams APIs | **Yes** |
| No org creation / invitations / domain verification | **Yes** |
| No platform / licensing / device / BFF / frontend | **Yes** |
| No Prisma schema / SQL migrations / grants / RLS / fixtures | **Yes** |
| No `packages/database/` modifications | **Yes** |
| No AWS / KMS / infrastructure / `.env` / secrets | **Yes** |
| No Git add/commit/push/reset/clean/stash | **Yes** |
| Dirty/untracked files preserved | **Yes** |
| M2.2 not started | **Yes** |

---

## 8. Stop point

### P3-M2.1 LOCATIONS COMPLETE

Locations HTTP API is implemented against finalized M2.0 contracts, secured with the M1 pattern, and validated with **16** unit/mocked HTTP tests plus **8** live PostgreSQL HTTP isolation tests.

**Stopped for Product Owner review.** Do not begin P3-M2.2 (Departments) until PO authorization.
