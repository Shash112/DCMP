# Phase 2.2 Milestone C2.2-S5-C — Execution Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Stage | C2.2 → S5-C — Formal test harness + `GET /api/v1/platform/me` |
| Authorization | **D-C22-S5-C-IMPL APPROVED** (2026-11-24) |
| Companion decision record | `doc/PHASE_2_2_MILESTONE_C2_2_S5_C_PRODUCT_OWNER_DECISION_RECORD.md` |
| Companion preflight | `doc/PHASE_2_2_MILESTONE_C2_2_S5_C_IMPLEMENTATION_PREFLIGHT_REPORT.md` |
| **Final verdict** | **PASS WITH LIMITATIONS** |

---

## 1. Implementation summary

S5-C delivered:

1. Shared `assertVerifiedPlatformAuth` + production **`VerifiedPlatformAuthGuard`** (authn-only; fail-closed when no principal).
2. **`GET /api/v1/platform/me`** returning locked `{ sub, roles, permissions }` via S5-A resolver only.
3. **Test-file-local** Nest harness (S4 pattern) for HTTP integration — not registered as production auth.
4. Mocked Nest HTTP allow-path tests + harness unit proofs.
5. Live PostgreSQL **privilege-deny** regression re-run (S5-A suite).

**Live PostgreSQL platform graph allow-path: NOT PERFORMED** (D-C22-S5-C-03 / D-C22-S5-C-04 deferred; D-C22-S5-04 unchanged).

---

## 2. Files created and modified

### Created

| File | Purpose |
| --- | --- |
| `apps/backend/src/modules/platform-admin/assert-verified-platform-auth.ts` | Shared principal validation |
| `apps/backend/src/modules/platform-admin/guards/verified-platform-auth.guard.ts` | Authn-only production guard |
| `apps/backend/src/modules/platform-admin/dto/platform-me-response.dto.ts` | Locked DTO + OpenAPI |
| `apps/backend/src/modules/platform-admin/platform-me.controller.ts` | `GET /platform/me` |
| `apps/backend/src/modules/platform-admin/__tests__/platform-me.unit.spec.ts` | Controller + guard + harness unit tests |
| `apps/backend/src/modules/platform-admin/__tests__/platform-me.nest.http.integration.spec.ts` | Nest HTTP **mocked** allow-path |
| `doc/PHASE_2_2_MILESTONE_C2_2_S5_C_EXECUTION_REPORT.md` | This report |

### Modified

| File | Change |
| --- | --- |
| `apps/backend/src/modules/platform-admin/platform-admin.module.ts` | Register controller + `VerifiedPlatformAuthGuard` |
| `apps/backend/src/modules/platform-admin/platform-permission-resolution.errors.ts` | `PRISMA_RUNTIME_UNAVAILABLE` |
| `apps/backend/src/modules/platform-admin/guards/platform-permissions.guard.ts` | Reuse shared principal assert (behavior unchanged) |

### Not modified

Customer auth/guards, SSA/support, Prisma/SQL/grants/fixtures, `.env`, Git, `packages/database/`.

---

## 3. Harness security behavior

| Rule | Evidence |
| --- | --- |
| Test-file-local only | Defined inside `*.spec.ts`; not in `PlatformAdminModule` providers as a production auth provider |
| `NODE_ENV === 'test'` required | Unit: refuses `production` |
| Static test setup only | `PlatformTestHarnessAuthGuard.next` |
| No headers/query/body identity | Unit + Nest HTTP prove spoof headers ignored |
| No customer `verifiedAuth` mapping | Missing platform principal with customer auth → 401 |
| Production login / JWT | Not implemented; production path remains fail-closed |

---

## 4. Endpoint contract and errors

| Item | Behavior |
| --- | --- |
| Route | `GET /api/v1/platform/me` |
| Guards | `VerifiedPlatformAuthGuard` only — **no** `PlatformPermissionsGuard` / `@RequirePlatformPermissions` / `DpopBoundAuthGuard` / `APP_GUARD` |
| DTO | `{ sub, roles, permissions }` only |
| Source | S5-A `resolveEffectivePlatformPermissions({ adminId })` |
| Envelope | `{ success, data, meta }` via `ResponseTransformInterceptor` |
| Missing principal | **401** |
| Malformed principal | **403** |
| Missing/inactive admin | S5-A **403** |
| Prisma unavailable | **503** `PRISMA_RUNTIME_UNAVAILABLE` |
| DB/privilege failure | S5-A **503** |
| Empty-array success on DB failure | **Never** |

---

## 5. Test results

### 5.1 Mocked allow-path (Nest HTTP)

```text
node --import tsx --test src/modules/platform-admin/__tests__/platform-me.nest.http.integration.spec.ts
```

| Result | Count |
| --- | --- |
| Pass | **12** |
| Fail | **0** |

Includes: 200 DTO + envelope; missing/customer → 401; malformed → 403; admin errors → 403; DB failure → 503; header spoof ignored; no cross-request cache; platform principal denied on `/roles`; customer denied on `/platform/me`.

**Label: MOCKED allow-path — not live PostgreSQL authorization success.**

### 5.2 S5-C unit (harness + controller + authn guard)

```text
node --import tsx --test src/modules/platform-admin/__tests__/platform-me.unit.spec.ts
```

| Result | Count |
| --- | --- |
| Pass | **14** |
| Fail | **0** |

### 5.3 S5-A/B unit regression (platform package)

Combined platform unit suites (metadata, permissions guard, resolution, me):

| Result | Count |
| --- | --- |
| Pass | **62** |
| Fail | **0** |

### 5.4 Live PostgreSQL privilege-deny

```text
node --import ./src/modules/roles/__tests__/set-c22-rbac-env.ts --import tsx --test \
  src/modules/platform-admin/__tests__/platform-permission-resolution.postgres.integration.spec.ts
```

| Result | Count |
| --- | --- |
| Pass | **6** |
| Fail | **0** |

Evidence: `dcmp_app` still lacks `SELECT` on platform RBAC tables; resolve fails closed (`42501` → `DATABASE_FAILURE` / 503 semantics).

**Label: Live PostgreSQL privilege-deny — NOT live allow-path.**

### 5.5 Live PostgreSQL allow-path

**NOT PERFORMED** (D-C22-S5-C-03; D-C22-S5-C-04 deferred; D-C22-S5-04 unchanged).

### 5.6 S1–S4 customer unit regression

Customer metadata + `PermissionsGuard` + S1/S4 resolution + `/auth/me` enrichment unit:

| Result | Count |
| --- | --- |
| Pass | **59** |
| Fail | **0** |

---

## 6. Typecheck, lint, build

| Check | Result |
| --- | --- |
| `npm run typecheck` | **Pass** |
| `npm run lint` | **Pass** |
| `npm run build` | **Pass** |

---

## 7. D-C22-S5-04 confirmation

| Item | Status |
| --- | --- |
| Schema / SQL / grants / RLS | **Unchanged** |
| Fixtures / catalogues / mappings | **Unchanged** |
| D-C22-S5-C-04 | Remains **DEFERRED / NOT APPROVED** |
| D-C22-S5-04 | Remains **APPROVED / LOCKED** |

---

## 8. Explicit limitations

1. Production platform authentication remains fail-closed (Option B).
2. Allow-path HTTP success is **mocked** only.
3. Live platform graph allow-path requires a future PO decision (grants + fixtures).
4. Harness is test-only; not a production `PlatformAuthGuard` / JWT path.
5. `/platform/me` is authn-only (no permission metadata on this route).

---

## Final verdict

### **PASS WITH LIMITATIONS**

Limitations are intentional per D-C22-S5-C-03 and deferred D-C22-S5-C-04.

---

## Stop

S5-C complete. **Do not** begin S5-D / live PostgreSQL allow-path without separate Product Owner authorization.
