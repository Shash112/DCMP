# P3-M2.0 — Final Contract Alignment Report

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Authority | Product Owner — contract-only alignment addendum |
| Decisions applied | **D-P3-M2-08**, **D-P3-M2-09** |
| Mode | Contract / schema / docs only |
| Nest implementation | **Not started** (M2.1 / M2.2 not authorized) |
| Conclusion | **P3-M2.0 FINAL CONTRACT ALIGNMENT COMPLETE — AWAITING PO REVIEW** |

---

## 1. PO decisions applied

### D-P3-M2-08 — Department soft-delete dependencies

| Rule | Locked behavior |
| --- | --- |
| Active child departments | Soft-delete rejected → HTTP **400** |
| Teams referencing department | Soft-delete rejected → HTTP **400** |
| Stable error code | **`RESOURCE_HAS_DEPENDENCIES`** with a clear dependency message |
| Cascade | **Never** cascade-delete children or teams |
| Teams APIs | **Not implemented** |

### D-P3-M2-09 — Pagination (locations & departments)

| Rule | Locked behavior |
| --- | --- |
| Defaults | `page = 1`, `pageSize = 50` |
| Maximum `pageSize` | **100** |
| Response envelope | `{ items, page, pageSize, total }` (identical for both) |
| Sort allowlist | Existing `sortBy` / `sortOrder` enums retained |
| Determinism | Allowlisted sort, then **`id ASC`** final tie-breaker |
| Explicitly excluded | Filtering, search, cursor pagination, other list abstractions |

Locations and departments share the same list-query schema and pagination semantics.

---

## 2. Exact files changed (this addendum)

| Action | Path | Change summary |
| --- | --- | --- |
| Modified | `packages/validation-schemas/src/location.schema.ts` | `pageSize` default **50**; `LocationListResponseSchema` `{ items, page, pageSize, total }`; sort/`id` tie-breaker documented |
| Modified | `packages/validation-schemas/src/department.schema.ts` | `DepartmentListResponseSchema` matching location list envelope |
| Modified | `packages/shared-types/src/org-structure.ts` | `OrgStructureListResponse<T>`, `LocationListResponse`, `DepartmentListResponse` |
| Modified | `packages/api-contracts/src/status-codes.ts` | Added `ERROR_CODES.RESOURCE_HAS_DEPENDENCIES` |
| Modified | `docs/DCMP_API_OpenAPI_v1.0.yaml` | List `pageSize` default 50; list 200 → list envelopes; `LocationListResponse` / `DepartmentListResponse` schemas; department DELETE 400 + dependency description |
| Modified | `doc/PHASE_3_M2_0_CONTRACT_DECISION_RECORD.md` | Recorded D-P3-M2-08 / D-P3-M2-09 |
| Modified | `doc/PHASE_3_M2_0_API_CONTRACT_REPORT.md` | Reconciled endpoints, Zod inventory, OpenAPI notes, test matrix, open questions |
| **Created** | `doc/PHASE_3_M2_0_FINAL_CONTRACT_ALIGNMENT_REPORT.md` | This report |

**Unchanged (preserved):** `packages/database/**`, Nest controllers/services/modules, Prisma/SQL/grants/RLS, frontend, services/AWS/KMS/`.env`, all prior dirty/untracked files, Git history/state.

---

## 3. Contract surface confirmation

| Surface | Locations | Departments | Match? |
| --- | --- | --- | --- |
| List query defaults | page=1, pageSize=50, max 100 | Same (`ListOrgStructureQuerySchema` / OpenAPI shared params) | **Yes** |
| List response | `LocationListResponse` | `DepartmentListResponse` | **Yes** (same shape) |
| Sort allowlist | code / name / createdAt | Same | **Yes** |
| Sort tie-breaker | `id ASC` | `id ASC` | **Yes** |
| Soft-delete dependency reject | N/A (flat; no teams FK on locations for this decision) | 400 + `RESOURCE_HAS_DEPENDENCIES` | Per D-P3-M2-08 |

---

## 4. Typecheck results

Commands (source-level; no database):

```text
pnpm --filter @dcmp/validation-schemas typecheck
pnpm --filter @dcmp/shared-types typecheck
pnpm --filter @dcmp/api-contracts typecheck
```

| Package | Result |
| --- | --- |
| `@dcmp/validation-schemas` | **PASS** |
| `@dcmp/shared-types` | **PASS** |
| `@dcmp/api-contracts` | **PASS** |

---

## 5. Restriction confirmation

| Restriction | Honored? |
| --- | --- |
| Contract-only changes | **Yes** |
| No Nest controllers / services / modules | **Yes** |
| No Prisma or SQL changes | **Yes** |
| No database operations | **Yes** |
| No grants or RLS changes | **Yes** |
| No frontend | **Yes** |
| No services / AWS / KMS / `.env` changes | **Yes** |
| No Git mutations | **Yes** |
| Preserve `packages/database/` and dirty/untracked files | **Yes** |
| Do not start M2.1 or M2.2 | **Yes** |
| No unrelated filtering / search / cursor pagination | **Yes** |

---

## 6. Stop point

### P3-M2.0 FINAL CONTRACT ALIGNMENT COMPLETE

D-P3-M2-08 and D-P3-M2-09 are reconciled across OpenAPI, Zod, shared types, error codes, decision record, and API contract report.

**Stopped for Product Owner review.** Do not authorize Nest implementation (P3-M2.1 / P3-M2.2) until PO sign-off.
