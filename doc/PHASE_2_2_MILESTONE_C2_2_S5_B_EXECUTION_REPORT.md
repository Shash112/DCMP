# Phase 2.2 Milestone C2.2-S5-B — Platform Permission Metadata and Guard Execution Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Stage | C2.2 → S5-B — Platform permission metadata + `PlatformPermissionsGuard` |
| Authorization | **D-C22-S5-B-IMPL APPROVED** (2026-11-24) |
| Companion preflight | `doc/PHASE_2_2_MILESTONE_C2_2_S5_B_IMPLEMENTATION_PREFLIGHT_REPORT.md` |
| Decision record | `doc/PHASE_2_2_MILESTONE_C2_2_S5_B_PRODUCT_OWNER_DECISION_RECORD.md` |
| **Final verdict** | **PASS WITH LIMITATIONS** |

---

## 1. Decision record and register updates

| Artifact | Action |
| --- | --- |
| `doc/PHASE_2_2_MILESTONE_C2_2_S5_B_PRODUCT_OWNER_DECISION_RECORD.md` | **Created** — D-C22-S5-B-IMPL + D-C22-S5-B-01…04 + error/audit locks |
| `doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md` | **Updated** — S5-B stage row, product locks, stop guidance; historical S0–S5-A preserved |

### Locked choices applied

| ID | Outcome |
| --- | --- |
| **D-C22-S5-B-01** | Test-file-only principal injection; formal harness → S5-C |
| **D-C22-S5-B-02** | `AUTHZ_DENIAL` + `principalKind: 'platform'` |
| **D-C22-S5-B-03** | Mocked allow-path acceptable; no live Postgres allow-path requirement |
| **D-C22-S5-B-04** | No customer `PermissionsGuard` code changes; reciprocity via tests |

---

## 2. Files created and modified

### Created

| File | Purpose |
| --- | --- |
| `apps/backend/src/modules/platform-admin/platform-permission-metadata.types.ts` | Metadata key, principal type, request-local cache key |
| `apps/backend/src/modules/platform-admin/platform-permission-metadata.validation.ts` | Platform catalogue validation |
| `apps/backend/src/modules/platform-admin/platform-permissions.errors.ts` | Guard HTTP exceptions |
| `apps/backend/src/modules/platform-admin/decorators/require-platform-permissions.decorator.ts` | `@RequirePlatformPermissions` |
| `apps/backend/src/modules/platform-admin/guards/platform-permissions.guard.ts` | `PlatformPermissionsGuard` |
| `apps/backend/src/modules/platform-admin/__tests__/platform-permission-metadata.validation.unit.spec.ts` | Metadata + decorator unit tests |
| `apps/backend/src/modules/platform-admin/__tests__/platform-permissions.guard.unit.spec.ts` | Guard + customer reciprocity unit tests |
| `doc/PHASE_2_2_MILESTONE_C2_2_S5_B_PRODUCT_OWNER_DECISION_RECORD.md` | PO locks |
| `doc/PHASE_2_2_MILESTONE_C2_2_S5_B_EXECUTION_REPORT.md` | This report |

### Modified

| File | Change |
| --- | --- |
| `apps/backend/src/modules/platform-admin/platform-admin.module.ts` | Register/export `PlatformPermissionsGuard`; import `AuthModule` for audit |
| `apps/backend/src/modules/platform-admin/__tests__/platform-permission-resolution.unit.spec.ts` | Typed `$transaction` callback for `tsc --noEmit` |
| `doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md` | S5-B authorization entries |

### Not modified

Customer guards/decorators, controllers, SSA/support routes, Prisma/SQL/grants/fixtures, `.env`, Git, `packages/database/`.

**Nest product HTTP integration:** Not implemented (no product/test controllers authorized in S5-B).

---

## 3. Metadata validation behavior

| Rule | Behavior |
| --- | --- |
| Metadata key | `dcmp:require_platform_permissions` (separate from customer) |
| Catalogue | `PLATFORM_PERMISSION_KEYS` only |
| Mode | Explicit `allOf` \| `anyOf` |
| Rejects | Empty list, duplicates, `customer.*`, unknown keys, missing/unknown mode |
| Decoration | Validates at apply time |
| Runtime | Guard revalidates Reflector payload |
| Precedence | `Reflector.getAllAndOverride` — handler over controller |

---

## 4. Guard principal validation and authorization flow

1. Require `req.verifiedPlatformAuth` → else **401** (customer `verifiedAuth` is not a substitute).
2. Validate `adminId` UUID + `source === 'test_harness'` → else **403** `INVALID_PRINCIPAL`.
3. Require platform permission metadata → else **403**.
4. Revalidate metadata → else **403**.
5. Call S5-A `resolveEffectivePlatformPermissions({ adminId })` (request-local reuse only).
6. Evaluate via shared `evaluatePermissionRequirement`.
7. Insufficient → **403** + `AUTHZ_DENIAL` (`principalKind: 'platform'`).
8. Propagate S5-A domain/DB failures (**403** / **503**).
9. Never uses tenant GUC, org headers, customer roles/permissions, or JWT claims.

---

## 5. S5-A resolver reuse

Guard depends on `PlatformPermissionResolutionService` only. Passes `{ adminId }`. Does not rewrite S5-A. Allow-path tests **mock** the resolver (D-C22-S5-B-03).

---

## 6. Audit behavior

| Item | Implementation |
| --- | --- |
| Category | `AUTHZ_DENIAL` |
| Detail | `principalKind: 'platform'`, reason, mode, required permissions, route, requestId, timestamp, `adminId` when validated |
| Forbidden fields | Tokens, secrets, headers, effective permission dumps |
| Sink failure | Logged warn; original denial thrown — **never allow** |

---

## 7. Unit test results

```text
node --import tsx --test \
  src/modules/platform-admin/__tests__/platform-permission-metadata.validation.unit.spec.ts \
  src/modules/platform-admin/__tests__/platform-permissions.guard.unit.spec.ts
```

| Result | Count |
| --- | --- |
| Pass | **32** |
| Fail | **0** |

Includes: metadata matrix; mocked allow/deny; allOf/anyOf; principal 401/403; resolver 403/503; audit fail-open; no cross-request cache; tenant headers ignored; customer reciprocity (platform-only principal → customer guard 401).

**Allow-path is mocked, not PostgreSQL-backed.**

---

## 8. Nest integration tests

**Not implemented** — no product or Nest test controllers in S5-B scope. Guard coverage is unit-level with request stubs / test-file principal injection.

---

## 9. PostgreSQL privilege-deny (S5-A suite re-run)

```text
node --import ./src/modules/roles/__tests__/set-c22-rbac-env.ts --import tsx --test \
  src/modules/platform-admin/__tests__/platform-permission-resolution.postgres.integration.spec.ts
```

| Result | Count |
| --- | --- |
| Pass | **6** |
| Fail | **0** |

Confirms `dcmp_app` still cannot `SELECT` platform RBAC tables; live resolve remains fail-closed **503**. **No live allow-path claim.**

---

## 10. S1–S4 regression (unit smoke)

| Suite | Result |
| --- | --- |
| Customer metadata + `PermissionsGuard` + S1/S4 resolution unit | **53/53 pass** |

Customer authorization source files were **not** modified (D-C22-S5-B-04).

---

## 11. Typecheck, lint, and build

| Check | Result |
| --- | --- |
| `npm run typecheck` | **Pass** |
| `npm run lint` | **Pass** |
| `npm run build` | **Pass** |

---

## 12. Non-change confirmation

| Category | Changed? |
| --- | --- |
| Database contents | **No** |
| Schema / SQL / migrations / grants / RLS | **No** |
| Catalogues / mappings / fixtures | **No** |
| AWS / KMS / `.env` | **No** |
| Git staging / commit / push | **No** |
| Customer `PermissionsGuard` / `@RequirePermissions` | **No** |
| SSA / support routes / product platform routes | **No** |
| S5-C harness / `GET /platform/me` | **Not implemented** |

---

## 13. Known limitations

1. Production platform authentication remains fail-closed (D-C22-S5-01 Option B).
2. Principals exist only via **test-file injection**; no Nest HTTP path establishes them.
3. Live PostgreSQL allow-path remains unavailable without a separate grant/read-path decision (D-C22-S5-04).
4. No product `GET /platform/me` (S5-C / later).
5. Formal `PlatformTestHarnessAuthGuard` deferred to **S5-C**.

---

## Final verdict

### **PASS WITH LIMITATIONS**

S5-B complete under D-C22-S5-B-IMPL. Limitations are intentional (mock allow-path; no live platform graph; no product routes).

---

## Stop

**Do not begin S5-C** without separate Product Owner authorization.
