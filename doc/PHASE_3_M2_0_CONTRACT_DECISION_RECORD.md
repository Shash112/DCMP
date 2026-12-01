# P3-M2.0 — Locations & Departments Contract Decision Record

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Authority | Product Owner (P3-M2.0 contract preparation + final alignment addendum) |
| Status | **LOCKED for implementation planning** (addendum D-P3-M2-08 / D-P3-M2-09 applied) |
| Nest HTTP implementation | **Not authorized** (await M2.1 / M2.2) |

---

## Locked behavior

| Topic | Decision |
| --- | --- |
| Surface | Full thin CRUD: list, create, get-by-id, patch, soft-delete |
| Locations hierarchy | **Flat** — `parent_id` column exists but APIs reject/omit it; writers leave null |
| Departments hierarchy | Optional `parentId` same-organization; no self-parent; no cycles |
| Permissions | `customer.locations.manage` / `customer.departments.manage` on **all** verbs |
| Soft-delete | `DELETE` sets `deleted_at`; list/get exclude deleted; repeat delete → **404** |
| Duplicate code | Unique `(organization_id, code)` → **409** `STATE_CONFLICT` |
| Missing / other-tenant | **404** (no disclosure) |
| Authn / authz errors | **401** / **403** |
| Invalid body / parent rules | **400** (or 422 validation envelope where Nest ValidationPipe applies) |
| Tenant authority | Verified auth only via `trustedTenantFromVerifiedAuth` |
| Frontend | None |
| Live postgres A/B isolation | Mandatory for M2.1 / M2.2 acceptance |

## Addendum decisions (PO-approved)

### D-P3-M2-08 — Department soft-delete dependencies

| Rule | Decision |
| --- | --- |
| Active child departments | Soft-delete **rejected** → HTTP **400** |
| Teams referencing department | Soft-delete **rejected** → HTTP **400** |
| Error code | Stable **`RESOURCE_HAS_DEPENDENCIES`** with a clear dependency message |
| Cascade | **Never** cascade-delete children or teams |
| Teams APIs | **Not implemented** in M2 (dependency check only) |

### D-P3-M2-09 — Pagination (locations and departments)

| Rule | Decision |
| --- | --- |
| Defaults | `page = 1`, `pageSize = 50` |
| Maximum `pageSize` | **100** |
| List response envelope | `{ items, page, pageSize, total }` (identical for both resources) |
| Sort allowlist | Existing `sortBy` ∈ {`code`,`name`,`createdAt`}, `sortOrder` ∈ {`asc`,`desc`} |
| Determinism | Primary allowlisted sort, then **`id ASC`** as final tie-breaker |
| Out of scope | Filtering, search, cursor pagination, other list abstractions |

## Schema alignment (authoritative columns)

`public.locations` / `public.departments`: `id`, `organization_id`, `code`, `name`, `parent_id`, `deleted_at`, `created_at`.

**Removed from prior OpenAPI invents:** location `address`, `timeZone`; department `locationId`.

## Audit categories (in-process)

`LOCATION_CREATE` | `LOCATION_UPDATE` | `LOCATION_DELETE` | `DEPARTMENT_CREATE` | `DEPARTMENT_UPDATE` | `DEPARTMENT_DELETE`
