# P3-M2.3 — Combined Locations & Departments Acceptance Report

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Authority | Product Owner — P3-M2.3 combined acceptance / regression only |
| Scope | Validation only — no new product features or architecture changes |
| M2.0 / M2.1 / M2.2 | Formally closed (inputs to this acceptance) |
| Conclusion | **P3-M2.3 COMBINED ACCEPTANCE PASSED — AWAITING PO REVIEW** |
| Production readiness | **Not claimed** |

---

## 1. Preflight working-tree status

Inspected before any test runs (no clean/reset/stash/Git mutations):

| Check | Result |
| --- | --- |
| Branch status | Dirty working tree with many pre-existing modified + untracked files (~205 short-status lines) |
| `packages/database/` | Present and preserved (`?? packages/database/` untracked package — not modified by this milestone) |
| `LocationsModule` / `DepartmentsModule` in `app.module.ts` | Both imported and registered |
| Test scripts | `test:p3:m21:unit`, `test:p3:m21:postgres`, `test:p3:m22:unit`, `test:p3:m22:postgres` present |
| M2.0 contracts | Zod list defaults pageSize=50; shared `OrgStructureListResponse`; OpenAPI list envelopes; `RESOURCE_HAS_DEPENDENCIES`; D-P3-M2-08/09 in decision record |
| Suite cleanup patterns | Reviewed — locations/departments suites use suite-prefixed rows + baseline code assertions; teams cleaned before departments |

No working-tree cleanup was performed.

---

## 2. Exact commands executed

```text
pnpm --filter @dcmp/backend run test:p3:m21:unit
pnpm --filter @dcmp/backend run test:p3:m22:unit
pnpm --filter @dcmp/backend run test:p3:m21:postgres
pnpm --filter @dcmp/backend run test:p3:m22:postgres

pnpm --filter @dcmp/validation-schemas typecheck
pnpm --filter @dcmp/shared-types typecheck
pnpm --filter @dcmp/api-contracts typecheck
pnpm --filter @dcmp/backend typecheck
```

Live suites use preload `set-c22-rbac-env.ts` → isolated `dcmp_c2_rbac` as `dcmp_app` on `127.0.0.1:55432`.

---

## 3–5. Test results by kind

### Unit + mocked Nest HTTP (no PostgreSQL)

| Command | Suites | Pass | Fail |
| --- | --- | --- | --- |
| `test:p3:m21:unit` | Locations service unit (9) + Locations mocked HTTP (7) | **16** | 0 |
| `test:p3:m22:unit` | Departments service unit (13) + Departments mocked HTTP (7) | **20** | 0 |
| **Subtotal** | | **36** | **0** |

### Live PostgreSQL HTTP (`dcmp_c2_rbac`)

| Command | Suite | Pass | Fail |
| --- | --- | --- | --- |
| `test:p3:m21:postgres` | Locations controller postgres integration | **8** | 0 |
| `test:p3:m22:postgres` | Departments controller postgres integration | **7** | 0 |
| **Subtotal** | | **15** | **0** |

**Evidence class:** These are Nest HTTP + live Prisma/RLS tests (DPoP guard overridden). They are **not** mocked DB tests and **not** direct Prisma-only isolation tests.

Expected Prisma unique-constraint log lines appear once per module during intentional duplicate-code cases (mapped to HTTP 409).

---

## 6. Aggregate totals

| Category | Pass | Fail |
| --- | --- | --- |
| Locations unit + mocked HTTP | 16 | 0 |
| Departments unit + mocked HTTP | 20 | 0 |
| Locations live PostgreSQL HTTP | 8 | 0 |
| Departments live PostgreSQL HTTP | 7 | 0 |
| **Grand total** | **51** | **0** |

---

## 7. Cross-module regression results

| Check | Method | Result |
| --- | --- | --- |
| Both modules registered in same `AppModule` | Code inspection | **PASS** |
| Distinct permissions (`customer.locations.manage` vs `customer.departments.manage`) | Controller + mocked HTTP suites | **PASS** |
| Tenant from `trustedTenantFromVerifiedAuth` | Code inspection (both controllers) | **PASS** |
| Spoofed client org does not change scope | Live suites (locations §7, departments §6) | **PASS** |
| `TenantTransactionService` + RLS path | Services + live suites | **PASS** |
| Identical list envelope `{ items, page, pageSize, total }` | Shared types + Zod + both HTTP suites | **PASS** |
| page=1 / pageSize=50 / max 100 (D-P3-M2-09) | Shared `ListOrgStructureQuerySchema` + tests | **PASS** |
| Sort allowlists + `id ASC` tie-breaker | Unit + live suites both modules | **PASS** |
| Soft-deleted excluded | Live suites both modules | **PASS** |
| Location CRUD does not alter department baselines | Locations suite cleanup scoped to `locations` only; departments suite separately preserves dept baselines | **PASS** (suite isolation) |
| Department CRUD / dependency checks do not alter location data | Departments suite touches `departments` + temporary `teams` only | **PASS** (suite isolation) |
| Active children / team refs block dept delete; no cascade (D-P3-M2-08) | Live departments §4–§5 | **PASS** |
| Single combined Nest HTTP process exercising both controllers in one request sequence | Not present in existing suites without new test authoring | **UNVERIFIED** (code registration confirmed; dual-module live harness not required by prior milestones) |

No shared test-environment or cleanup interaction failures were observed when running locations then departments postgres suites sequentially.

---

## 8. Contract and typecheck/build results

### Contract consistency (review only — no edits)

| Artifact | D-P3-M2-08 / D-P3-M2-09 representation |
| --- | --- |
| `packages/validation-schemas` (`location.schema.ts`, `department.schema.ts`) | Shared list query defaults; matching list response shapes |
| `packages/shared-types` (`org-structure.ts`) | Shared `OrgStructureListResponse<T>` |
| `packages/api-contracts` (`status-codes.ts`, routes) | `RESOURCE_HAS_DEPENDENCIES`; LOCATION/DEPARTMENT routes |
| `docs/DCMP_API_OpenAPI_v1.0.yaml` | pageSize default 50; list envelopes; dept DELETE 400 + dependency text |
| `doc/PHASE_3_M2_0_CONTRACT_DECISION_RECORD.md` | D-P3-M2-08 / D-P3-M2-09 locked |
| M2.1 / M2.2 implementation reports | Align with above |

### Typechecks

| Package / command | Result |
| --- | --- |
| `@dcmp/validation-schemas` typecheck | **PASS** |
| `@dcmp/shared-types` typecheck | **PASS** |
| `@dcmp/api-contracts` typecheck | **PASS** |
| `@dcmp/backend` typecheck | **FAIL** — 2 errors in **pre-existing** `organizations.controller.postgres.integration.spec.ts` (Prisma `InputJsonValue` typing on branding settings restore). **No errors** reported in locations or departments sources/tests. |

Per P3-M2.3 authorization: reported as a **pre-existing M1 test typing issue**, not fixed in this acceptance milestone (out of scope; not a Locations/Departments runtime defect).

Backend Nest `build` was not separately required beyond established typecheck; typecheck already exercises compilation of the backend TS graph.

---

## 9. Failed, skipped, or unverified checks

| Item | Status |
| --- | --- |
| M2.1 / M2.2 unit, mocked HTTP, live PG suites | No failures |
| Combined single-process dual-controller live scenario | **Unverified** (existing harness runs modules separately) |
| Full production DPoP login proof | **Not covered** (live suites override `DpopBoundAuthGuard` — same M1/M2.1/M2.2 limitation) |
| Backend full `tsc --noEmit` clean | **Blocked** by pre-existing orgs postgres test typing errors (outside M2 modules) |
| Production readiness / deployment | **Not claimed / not in scope** |

---

## 10. Limitations

1. Live HTTP suites override `DpopBoundAuthGuard` with a verified-auth test guard; PermissionsGuard + RLS + trusted tenant are live.  
2. Soft-deleted location/department codes remain unique under `(organization_id, code)` by schema — reuse not supported.  
3. No dedicated cross-module Nest HTTP suite boots both controllers in one app instance for interleaved traffic (registration verified by code review).  
4. Backend package typecheck currently fails on legacy M1 organizations postgres test types — unrelated to M2.1/M2.2 runtime acceptance results.  
5. This report does **not** authorize production cutover.

---

## 11. Scope restrictions respected

| Restriction | Honored? |
| --- | --- |
| Acceptance / regression only — no new endpoints/features | **Yes** |
| No Locations/Departments redesign; Locations untouched in this milestone | **Yes** |
| No Teams APIs / frontend / org creation / domain / platform / licensing / BFF | **Yes** |
| No Prisma/SQL/grants/RLS/fixtures/migrations | **Yes** |
| No AWS/KMS/infra/`.env`/secrets | **Yes** |
| No Git add/commit/push/reset/clean/stash | **Yes** |
| No `docker compose down -v` / volume deletes | **Yes** |
| No service start/stop/reconfigure outside authorized test workflow | **Yes** |
| No defect fixes outside acceptance authorization | **Yes** (M1 typecheck issue reported only) |
| No later Phase 3 milestone started | **Yes** |

---

## 12. Preservation confirmation

| Item | Confirmed |
| --- | --- |
| `packages/database/` preserved | **Yes** |
| Pre-existing dirty/untracked files preserved | **Yes** |
| Only deliverable added by this milestone | `doc/PHASE_3_M2_3_COMBINED_ACCEPTANCE_REPORT.md` |

---

## Conclusion

### P3-M2.3 COMBINED ACCEPTANCE PASSED

Locations and Departments re-validated together: **51/51** existing unit, mocked HTTP, and live PostgreSQL HTTP tests passed; D-P3-M2-08/09 contract representation remains consistent; both modules remain registered under the shared Nest security pattern.

**Not production-ready by this report.** Stopped for Product Owner review. Do not begin another Phase 3 milestone or implement out-of-scope fixes without new PO authorization.
