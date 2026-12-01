# Phase 2.2 Milestone C2.2-S2 — Permission Guard Execution Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Stage | C2.2 → S2 — Permission Decorator and Guard |
| Authorization | **D-C22-S2-IMPL APPROVED** (2026-11-24) |
| Companion preflight | `doc/PHASE_2_2_MILESTONE_C2_2_S2_PERMISSION_GUARD_IMPLEMENTATION_PREFLIGHT.md` |
| **Final verdict** | **PASS** |

---

## 1. Authorization

Product Owner explicitly approved **D-C22-S2-IMPL**. Decision record updated from `PENDING` → `APPROVED`. Central register stage table updated accordingly.

S3 / live route attachment / global `APP_GUARD` remain **not** authorized.

---

## 2. Files created and modified

### Created

| File | Purpose |
| --- | --- |
| `apps/backend/src/common/authorization/permission-metadata.types.ts` | Metadata keys + contracts |
| `apps/backend/src/common/authorization/permission-metadata.validation.ts` | Fail-closed validation + `allOf`/`anyOf` evaluate helper |
| `apps/backend/src/common/authorization/permissions.errors.ts` | Guard HTTP exceptions |
| `apps/backend/src/common/authorization/authorization.module.ts` | Local DI export of `PermissionsGuard` (no APP_GUARD) |
| `apps/backend/src/common/decorators/require-permissions.decorator.ts` | `@RequirePermissions` |
| `apps/backend/src/common/decorators/public.decorator.ts` | Unused `@Public` (future global enablement only) |
| `apps/backend/src/common/guards/permissions.guard.ts` | `PermissionsGuard` |
| `apps/backend/src/common/authorization/__tests__/permission-metadata.validation.unit.spec.ts` | Metadata/decorator unit tests |
| `apps/backend/src/common/guards/__tests__/permissions.guard.unit.spec.ts` | Guard unit tests |
| `apps/backend/src/common/guards/__tests__/permissions.guard.postgres.integration.spec.ts` | Guard + S1 fixture integration |
| `doc/PHASE_2_2_MILESTONE_C2_2_S2_PERMISSION_GUARD_EXECUTION_REPORT.md` | This report |

### Modified

| File | Change |
| --- | --- |
| `doc/PHASE_2_2_MILESTONE_C2_2_S2_PRODUCT_OWNER_AUTHORIZATION_DECISION_RECORD.md` | Status → **APPROVED** |
| `doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md` | Stage auth row → APPROVED |
| `apps/backend/src/app.module.ts` | Import `AuthorizationModule` (provider registration only; **no** APP_GUARD; **no** controller changes) |

### Not modified

Live controllers/routes (`auth`, `health`, `support`), S1 service implementation, Prisma/SQL, fixtures, `.env`, Git.

---

## 3. Decorator and guard design

### `@RequirePermissions({ mode, permissions })`

- Requires explicit `mode`: `allOf` | `anyOf`
- Validates keys against `CUSTOMER_PERMISSION_KEYS`
- Rejects empty, duplicate, unknown, and `platform.*` keys at decoration time
- Metadata key: `dcmp:require_permissions`
- Handler overrides controller via Reflector `getAllAndOverride`

### `PermissionsGuard`

1. Require `req.verifiedAuth` → else **401** `UNAUTHENTICATED`
2. `trustedTenantFromVerifiedAuth` (spoofed org → **403** `TENANT_MISMATCH`)
3. Require Reflector metadata → else **403** `MISSING_METADATA`
4. Re-validate metadata → else **403** `INVALID_METADATA`
5. Call S1 `resolveEffectivePermissionKeys` (request-local reuse on `req` only)
6. Evaluate `allOf` / `anyOf`
7. Insufficient → **403** `PERMISSION_DENIED`
8. S1 `DATABASE_FAILURE` propagated (**503**) — never treated as allow
9. Ignores JWT/`req.user` roles and permission claims

---

## 4. Test results (executed)

| Suite | Command | Result |
| --- | --- | --- |
| Metadata + decorator unit | `node --import tsx --test src/common/authorization/__tests__/permission-metadata.validation.unit.spec.ts` (+ guard unit in same run) | **25/25 PASS** (12 metadata/decorator + 13 guard unit) |
| Guard unit | included above | **13/13 PASS** |
| Guard + S1 postgres | `node --import ./src/modules/roles/__tests__/set-c22-rbac-env.ts --import tsx --test src/common/guards/__tests__/permissions.guard.postgres.integration.spec.ts` | **4/4 PASS** |
| S1 unit regression | `customer-permission-resolution.unit.spec.ts` | **21/21 PASS** |
| S1 postgres regression | `customer-permission-resolution.postgres.integration.spec.ts` | **10/10 PASS** |

**Combined S2 new tests: 29 PASS (25 unit + 4 integration).**  
**S1 compatibility regressions: 31 PASS.**

---

## 5. Validation results (executed)

| Check | Command | Result |
| --- | --- | --- |
| Typecheck | `npm run typecheck` | **PASS** |
| Lint | `npm run lint` | **PASS** (unused-arg warnings fixed before report) |
| Build | `npm run build` | **PASS** |

---

## 6. Preserved S1 behavior

- S1 service file not modified.
- Guard only calls `resolveEffectivePermissionKeys`.
- S1 unit + postgres suites re-run successfully after S2 changes.
- TenantTransactionService path unchanged.

---

## 7. Confirmations

| Confirmation | Status |
| --- | --- |
| No live controllers/routes changed | **Confirmed** |
| No `GET /roles` | **Confirmed** |
| No global `APP_GUARD` | **Confirmed** |
| No authz-deny audit / `/auth/me` / platform authz / role APIs | **Confirmed** |
| No SQL/Prisma/migrations/grants/RLS/catalogue/mapping changes | **Confirmed** |
| No fixture/DB writes | **Confirmed** |
| No `.env` / AWS/KMS / Git operations | **Confirmed** |
| S3 not started | **Confirmed** |

---

## 8. Known limitations and follow-up

1. Guard is registered for DI but **not attached** to any product route until S3.
2. `@Public` exists but is unused on live routes (by design).
3. `/auth/me` and support-route classification remain unresolved for any future global enablement.
4. S1 org-status limitation inherited.
5. Insufficient-permission responses use `ERROR_CODES.PERMISSION_DENIED` (403).

---

## Final verdict

### **PASS**

S2 decorator, guard, local module registration, and tests are complete under **D-C22-S2-IMPL**. Stop — do not begin S3 without separate Product Owner authorization.
