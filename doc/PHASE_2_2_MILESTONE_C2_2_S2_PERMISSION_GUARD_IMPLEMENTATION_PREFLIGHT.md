# Phase 2.2 Milestone C2.2-S2 — Permission Guard Implementation Preflight

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Mode | **READ-ONLY** inspection and planning |
| Milestone stage | C2.2 → S2 — Permission Decorator and Guard |
| S1 status | Complete — `PASS WITH LIMITATIONS` (accepted) |
| Implementation | **Not performed / not authorized by this document** |
| **Final verdict** | **READY WITH CONDITIONS** |

---

## 1. Executive summary

S1 delivers `CustomerPermissionResolutionService.resolveEffectivePermissionKeys()` on `RolesModule` (class injection token), resolving customer keys via `user_roles → roles → role_permissions → permissions` inside `TenantTransactionService`. S2 can add `@RequirePermissions` + `PermissionsGuard` that consume that service without changing S1 behavior.

Current Nest surface has **no** `common/guards/` folder, **no** `@Public` / permission metadata, **no** `Reflector`-based authz, and **no** global `APP_GUARD`. Authentication uses **local** `@UseGuards(DpopBoundAuthGuard)` on selected routes. That architecture supports a **local-only** S2 delivery: implement decorator + guard + tests, keep them off production routes until S3 mounts `GET /roles`.

**Conditions for authorization:** (1) no global `APP_GUARD` in S2; (2) do not modify live controllers/routes in S2; (3) guard DI requires `DCMP_PRISMA_RUNTIME=true` so S1 provider is registered; (4) support-route / `/auth/me` classification remains unresolved for any *future* global enablement and must not be silently decided in S2.

---

## 2. Existing authentication and guard architecture

Verified against live source under `apps/backend/src`.

### 2.1 Authentication guard

| Item | Path / detail |
| --- | --- |
| Guard | `apps/backend/src/modules/auth/guards/dpop-bound-auth.guard.ts` — `DpopBoundAuthGuard` |
| Registration | Local `@UseGuards(DpopBoundAuthGuard)` only; also provided/exported by `AuthModule` |
| Flow | Require `Authorization: DPoP <AT>` + DPoP header → `AuthService.authorizeProtectedResource` (AT verify + live PG session + jkt binding) → attach `req.verifiedAuth` |
| `VerifiedAuthContext` | `{ organizationId, userId, sessionId?, source: 'access_token' \| … }` on `TenantRequest` |

### 2.2 Tenant context construction

| Item | Path |
| --- | --- |
| Untrusted claims middleware | `apps/backend/src/common/middleware/tenant.middleware.ts` — `TenantMiddleware` sets `req.tenantClaim` only; **never** authorizes |
| Param decorators | `apps/backend/src/common/decorators/verified-auth.decorator.ts` — `VerifiedAuth`, `TrustedTenant` |
| Mapper | `trustedTenantFromVerifiedAuth(verified, { tenantClaim })` — spoofed org claims **fail closed** |
| Types | `TrustedTenantContext` in `database/tenant-context/tenant-context.types.ts` |

**Deprecated / unsafe for authz:** `CurrentTenant` / `req.tenant` (`common/decorators/tenant.decorator.ts`) — transitional; must not be used by `PermissionsGuard`.

### 2.3 S1 injection surface

| Item | Detail |
| --- | --- |
| Class | `CustomerPermissionResolutionService` |
| Method | `resolveEffectivePermissionKeys({ tenant, userId }): Promise<string[]>` |
| Module | `apps/backend/src/modules/roles/roles.module.ts` — **providers/exports only when `DCMP_PRISMA_RUNTIME === 'true'`** |
| Errors | `CustomerPermissionResolutionException` + `resolutionCode` (`USER_NOT_IN_TENANT`, `DATABASE_FAILURE`, …) |
| Injection token | Nest **class token** `CustomerPermissionResolutionService` (no custom string token) |

S2 guard must `import { RolesModule }` (or be registered in a module that imports it) and inject the class. Do **not** re-query Prisma in the guard.

### 2.4 Nest metadata / global registration today

| Concern | Current state |
| --- | --- |
| `Reflector` usage for authz | **None** |
| `@Public` / IS_PUBLIC metadata | **Absent** |
| Permission metadata | **Absent** on all routes |
| `APP_GUARD` | **Not registered** (`app.module.ts`, `main.ts`) |
| Global pipes/filters | `ValidationPipe`, `ResponseTransformInterceptor`, `GlobalHttpExceptionFilter` in `main.ts` |
| `common/guards/` | **Directory does not exist** |

### 2.5 Exception conventions

| Source | Behavior |
| --- | --- |
| `AuthErrors` | `AuthHttpException` with `{ code, message }` — typically **401** `UNAUTHENTICATED`, **403** `TENANT_MISMATCH` / `FORBIDDEN` |
| S1 resolution | **403** for security/membership; **503** + `INTERNAL_SERVER_ERROR` code for `DATABASE_FAILURE` |
| Filter | `GlobalHttpExceptionFilter` preserves `body.code` when present; maps 401→`UNAUTHENTICATED`, 403→`FORBIDDEN` |
| Contract | `ERROR_CODES.PERMISSION_DENIED` exists in `@dcmp/api-contracts` but is **unused** by auth today |

**Recommended S2 mapping (do not invent new HTTP statuses):**

| Case | Status | `code` |
| --- | --- | --- |
| Unauthenticated / missing DPoP auth | **401** | `UNAUTHENTICATED` (reuse `AuthErrors.unauthenticated`) |
| Missing/invalid tenant after authn | **403** | `FORBIDDEN` (or propagate S1 codes) |
| Missing/invalid permission metadata (under authz system) | **403** | `FORBIDDEN` or `PERMISSION_DENIED` |
| Insufficient permissions | **403** | **`PERMISSION_DENIED`** (preferred semantic fit) |
| Resolver infra failure | **503** | Propagate S1 `DATABASE_FAILURE` / do **not** allow |

---

## 3. Existing route inventory

API prefix: `/api/v1` (`main.ts`). Controllers found: Auth, Health, Support Session. Placeholder domain modules have **no** controllers.

| Controller | Method | Route | Auth guard | Public meta | Permission meta | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `AuthController` | GET | `/auth/.well-known/jwks.json` | None | None | None | JWKS |
| `AuthController` | POST | `/auth/login` | None | None | None | Authn entry |
| `AuthController` | POST | `/auth/refresh` | None | None | None | Token-based; uses DPoP in service |
| `AuthController` | POST | `/auth/logout` | None | None | None | Refresh-token revoke |
| `AuthController` | GET | `/auth/me` | `DpopBoundAuthGuard` | None | None | Authn-only today |
| `AuthController` | POST | `/auth/sessions/revoke` | `DpopBoundAuthGuard` | None | None | Authn-only session self-service |
| `AuthController` | POST | `/auth/sessions/status` | None | None | None | Refresh-token status |
| `AuthController` | POST | `/auth/forgot-password` | None | None | None | Recovery |
| `AuthController` | POST | `/auth/reset-password` | None | None | None | Recovery |
| `HealthController` | GET | `/health` | None | None | None | Liveness-compatible |
| `HealthController` | GET | `/health/live` | None | None | None | Liveness |
| `HealthController` | GET | `/health/ready` | None | None | None | Readiness |
| `SupportSessionController` | POST | `/auth/support/requests` | None | None | None | Platform/SSA path; service-level controls |
| `SupportSessionController` | POST | `/auth/support/approve` | None | None | None | Same |
| `SupportSessionController` | POST | `/auth/support/challenges` | None | None | None | Same |
| `SupportSessionController` | POST | `/auth/support/assertions` | None | None | None | TEST-ONLY signing keys noted in source |
| `SupportSessionController` | POST | `/auth/support/sessions/open` | None | None | None | Same |
| `SupportSessionController` | POST | `/auth/support/grants/revoke` | None | None | None | Same |
| — | GET | `/roles` | — | — | — | **Does not exist** (S3) |

Paths:  
`apps/backend/src/modules/auth/auth.controller.ts`  
`apps/backend/src/modules/health/health.controller.ts`  
`apps/backend/src/modules/auth/support/support-session.controller.ts`

---

## 4. Public / authentication-only / protected classification analysis

**Rule (D-C22-02):** Do not auto-classify. The table below is **proposed** for future global enablement planning; S2 must **not** apply classifications by editing these controllers.

| Route | Proposed class | Reason | PO review needed? |
| --- | --- | --- | --- |
| JWKS, login, refresh, logout, sessions/status, forgot/reset password | **Public** (auth bootstrap / token exchange) | Must work without customer permission metadata; still have their own crypto/session rules | Low — align with readiness review |
| `/health`, `/live`, `/ready` | **Public** (ops) | Probes must not depend on RBAC | Low |
| `/auth/me` | **Authentication-only** (S4 enriches) | DPoP + session; whether a permission key is required later is **unresolved** — do not invent | **Yes** before requiring a permission |
| `/auth/sessions/revoke` | **Authentication-only** | Self-service session revoke under DPoP; not part of roles pilot | **Yes** before global APP_GUARD |
| `/auth/support/*` | **Outside customer authz** (platform/SSA boundary) | Must **not** be marked customer-public; must not get customer `PermissionsGuard` as “enough”; D-C22-06 | **Yes** — separate platform authz track |
| Future `GET /roles` | **Customer protected** | D-C22-05; `allOf: ['customer.roles.read']` | Locked key; S3 implements |

**S2 implication:** Because S2 will **not** register a global guard, unclassified existing routes remain unchanged and safe. Classification becomes blocking only before any future global default-deny enablement (post-S3+).

---

## 5. Proposed decorator contract

**Illustrative only — do not implement in this task.**

```ts
// ILLUSTRATIVE
export const REQUIRE_PERMISSIONS_KEY = 'dcmp:require_permissions';

export type PermissionEvaluationMode = 'allOf' | 'anyOf';

export interface RequirePermissionsMetadata {
  mode: PermissionEvaluationMode; // REQUIRED — explicit
  permissions: readonly string[];  // customer keys only
}

export function RequirePermissions(meta: RequirePermissionsMetadata): MethodDecorator & ClassDecorator;
```

### Usage (illustrative)

```ts
@RequirePermissions({
  mode: 'allOf',
  permissions: ['customer.roles.read'],
})
```

```ts
@RequirePermissions({
  mode: 'anyOf',
  permissions: ['customer.roles.read', 'customer.audit.read'],
})
```

### Rules

| Topic | Spec |
| --- | --- |
| Metadata key | Stable string e.g. `dcmp:require_permissions` via `SetMetadata` |
| Mode | Exactly `'allOf'` \| `'anyOf'`; missing/unknown → fail closed |
| Empty `permissions` | Fail closed (never “allow all”) |
| Duplicates | Reject at decorator validation **or** normalize+fail closed at guard — prefer **reject** invalid metadata |
| Key validation | Each key must be in `CUSTOMER_PERMISSION_KEYS` from `@dcmp/shared-types`; reject `platform.*` and unknown strings |
| Controller vs handler | Use `Reflector.getAllAndOverride(KEY, [handler, class])` — **handler overrides controller**; do **not** merge conflicting objects |
| Both levels present with different modes/lists | Handler wins (override); document that merge is forbidden |
| Missing metadata when guard runs | Fail closed (see §8) |
| `@Public` | Separate metadata key e.g. `dcmp:is_public`; only relevant if a future global guard exists — **define optionally in S2, do not apply to live routes in S2** |

---

## 6. Proposed guard execution flow

**Illustrative `PermissionsGuard.canActivate`:**

1. Resolve HTTP `TenantRequest`.
2. **Authn prerequisite:** `req.verifiedAuth` must exist (assume `DpopBoundAuthGuard` already ran via `@UseGuards(DpopBoundAuthGuard, PermissionsGuard)` order). If missing → **401** `AuthErrors.unauthenticated` (do not attempt resolution).
3. Build `TrustedTenantContext` via `trustedTenantFromVerifiedAuth(req.verifiedAuth, { tenantClaim: req.tenantClaim })`. Spoof → fail closed (**403**).
4. Require `verifiedAuth.userId` UUID.
5. Read metadata with Reflector (`handler` then `class`). If undefined → **403** fail closed (route is under authz system because this guard is attached).
6. Validate metadata structure (`mode`, non-empty customer keys, no platform keys). Invalid → **403** fail closed.
7. Call S1:  
   `await this.resolver.resolveEffectivePermissionKeys({ tenant, userId })`  
   Optional **request-local** reuse: store resolved `string[]` on `req` (e.g. `req.effectiveCustomerPermissions`) for the same request only — **no** module/global cache.
8. Evaluate:
   - `allOf`: every required key ∈ effective set
   - `anyOf`: at least one required key ∈ effective set
9. Deny → **403** `PERMISSION_DENIED`; Allow → `true`.
10. On S1 `DATABASE_FAILURE` / unexpected errors → **deny/propagate** (503); **never** treat as allow.

### Guard must not

- Trust org from headers/body
- Trust JWT `roles` / permission snapshots
- Read `users.roles`
- Query platform tables
- Cross-request cache
- Bypass `TenantTransactionService` (S1 owns it)
- Convert DB failure into success

### Guard ordering

Recommended on protected handlers:

```ts
@UseGuards(DpopBoundAuthGuard, PermissionsGuard)
@RequirePermissions({ mode: 'allOf', permissions: ['customer.roles.read'] })
```

Nest runs guards left-to-right; authn must precede authz.

---

## 7. `allOf` and `anyOf` evaluation semantics (D-C22-01)

| Mode | Semantics | Pass when | Fail when |
| --- | --- | --- | --- |
| `allOf` | AND | ∀ p ∈ required, p ∈ effective | Any required key missing |
| `anyOf` | OR | ∃ p ∈ required, p ∈ effective | No required key present |

- Mode must be **explicit** in metadata.
- Ambiguous/missing mode → deny.
- Evaluation uses **effective keys from S1**, not JWT.

---

## 8. Strict default-deny implementation strategy (D-C22-02)

### For S2 (safe)

1. Implement `PermissionsGuard` as **opt-in**: only routes that `@UseGuards(..., PermissionsGuard)` enter the authz system.
2. For those routes: missing/ambiguous metadata → **deny**.
3. Do **not** register `APP_GUARD`.
4. Do **not** modify existing controllers to attach the guard in S2.
5. S3 attaches guard + metadata to `GET /roles` only.

### For future global enablement (not S2)

1. Introduce `@Public()` and explicitly mark bootstrap/health routes.
2. Classify `/auth/me`, session revoke, support routes with PO approval.
3. Only then consider global `PermissionsGuard` with public skip — **separate authorization**.

This preserves “guards never silently skip” **for routes under the authz system**, without forcing premature classification of the entire surface.

---

## 9. Metadata validation strategy

| Invalid case | Behavior |
| --- | --- |
| Missing metadata (guard attached) | Runtime deny |
| Unknown mode | Runtime deny (+ decorator throw if validated eagerly) |
| Empty permissions array | Deny / decorator reject |
| Invalid / unknown key | Deny / decorator reject |
| Duplicate keys | Decorator reject **or** deny; prefer reject |
| Conflicting controller+method | Handler override via `getAllAndOverride` — no silent merge of modes |
| Malformed metadata object | Deny |
| `platform.*` key | Deny (customer guard only) |
| Resolver exception | Propagate / deny; never allow |

**Startup vs runtime:** Prefer **both**:

- Decorator factory validates shape when applied (early DX).
- Guard re-validates at runtime (fail closed if metadata corrupted / Reflector miss).
- Optional later: `DiscoveryService` boot scan — **not required for S2**.

---

## 10. S1 service integration

| Check | Result |
| --- | --- |
| Consume `resolveEffectivePermissionKeys` | **Required** |
| Duplicate Prisma graph in guard | **Forbidden** |
| Change S1 error contract | **Not required** — propagate `CustomerPermissionResolutionException` |
| Compatibility blocker | **None** found |
| DI prerequisite | `DCMP_PRISMA_RUNTIME=true` so `RolesModule` exports the service; `DatabaseModule` loaded |
| Request-local reuse | Allowed on `req`; one S1 call per guarded request is the baseline |

S1 limitation (org `status`/`deleted_at` not re-checked) is inherited; S2 must not invent org-suspension policy.

---

## 11. Error and failure behavior

| Condition | Recommended behavior |
| --- | --- |
| Unauthenticated | **401** `UNAUTHENTICATED` |
| Missing verified auth on guarded route | **401** |
| Missing/invalid tenant / spoofed claim | **403** (S1 / trustedTenant errors) |
| Missing permission metadata | **403** fail closed |
| Invalid mode / keys | **403** fail closed |
| Insufficient permissions | **403** `PERMISSION_DENIED` |
| User not in tenant (S1) | **403** `USER_NOT_IN_TENANT` |
| Resolver DB failure | **503** — deny access |
| Empty effective permissions with `allOf` requiring keys | **403** |

Preserve existing authn conventions; do not replace `DpopBoundAuthGuard` errors with generic messages that hide DPoP/nonce semantics.

**Authz-deny audit:** Out of S2 (belongs with S3 pilot per readiness). Guard may log structured deny without secrets; no new `AuthAuditService` category in S2.

---

## 12. Global versus local guard registration recommendation

| Option | Recommendation for S2 |
| --- | --- |
| Global `APP_GUARD` | **Reject for S2** — would force immediate public/authn-only classification of all routes including support |
| Local `@UseGuards` on pilot only | **Accept for S3** |
| S2 ships guard unused by live routes | **Recommended** — unit/integration tests with mocked `ExecutionContext` + optional ephemeral test controller if needed |
| Module wiring | Export `PermissionsGuard` from a small `AuthorizationModule` or `RolesModule`; import `RolesModule` for S1 |

**Safest S2→S3 sequence:**  
S2 = decorator + guard + tests (no live route changes) → S3 = `GET /roles` with `@UseGuards(DpopBoundAuthGuard, PermissionsGuard)` + `@RequirePermissions({ mode: 'allOf', permissions: ['customer.roles.read'] })`.

---

## 13. Unit and integration test matrix

### Decorator tests (unit)

| Case | Expected |
| --- | --- |
| Valid `allOf` metadata | Stored correctly |
| Valid `anyOf` metadata | Stored correctly |
| Missing mode | Throw / fail closed |
| Empty permission array | Throw / fail closed |
| Invalid key | Throw / fail closed |
| Duplicate key | Throw / fail closed |
| Platform key | Throw / fail closed |
| Handler overrides controller | Reflector override semantics |

### Guard authentication tests (unit)

| Case | Expected |
| --- | --- |
| Unauthenticated | 401 |
| Missing `verifiedAuth` | 401 |
| Missing tenant / failed trusted mapping | 403 |
| Invalid user identity | 403 |
| Spoofed org claim vs verified | 403 |

### Authorization tests (unit)

| Case | Expected |
| --- | --- |
| `allOf` all present | Allow |
| `allOf` one missing | Deny |
| `anyOf` one present | Allow |
| `anyOf` none present | Deny |
| Empty / missing metadata | Deny |
| Invalid mode | Deny |
| Platform key in metadata | Deny |
| Resolver throws `DATABASE_FAILURE` | Deny / 503 — not allow |
| JWT roles ignored | Mock AT roles ≠ grants |
| No cross-request cache | Two activations → two S1 calls (unless same `req` local reuse tested explicitly) |
| Same `tx`/S1 used | Mock verifies single service call path |

### Integration tests

| Case | Approach |
| --- | --- |
| Org A Admin would pass `allOf: [customer.roles.read]` | Call S1 via guard with harness tenant (or guard e2e against ephemeral controller) on `dcmp_c2_rbac` |
| Org A Employee would fail same | Same |
| Org B Admin / Employee | Same |
| Cross-tenant user under wrong org | Deny via S1 membership |
| Fixtures | **Do not modify** |

Do **not** create `GET /roles` in S2 tests as a product route.

---

## 14. Proposed files to create or modify (future S2 implementation)

| File | Action when authorized |
| --- | --- |
| `apps/backend/src/common/authorization/permission-metadata.types.ts` | Create |
| `apps/backend/src/common/decorators/require-permissions.decorator.ts` | Create |
| `apps/backend/src/common/decorators/public.decorator.ts` | Optional create (unused on live routes in S2) |
| `apps/backend/src/common/guards/permissions.guard.ts` | Create |
| `apps/backend/src/common/authorization/authorization.module.ts` **or** wire via `RolesModule` | Create/modify |
| `apps/backend/src/common/guards/__tests__/permissions.guard.unit.spec.ts` | Create |
| `apps/backend/src/common/decorators/__tests__/require-permissions.decorator.unit.spec.ts` | Create |
| Optional: harness-only integration spec using S1 fixtures | Create |

**Not in S2:** Auth controllers, `/auth/me`, support controller, health controller, S1 service body, Prisma/SQL, fixtures, `.env`.

---

## 15. Risks and unresolved decisions

| Item | Severity | Notes |
| --- | --- | --- |
| Premature global `APP_GUARD` | High | Would break unclassified routes; **forbidden in S2** |
| Support routes classification | Medium | Must stay outside customer guard; PO review before global mode |
| `/auth/me` permission requirement | Medium | Unresolved; S2 must not decide |
| `DCMP_PRISMA_RUNTIME` gate | Medium | Guard DI fails if S1 provider absent — document/test with runtime enabled |
| Org status not checked in S1 | Low | Inherited limitation |
| Choosing `PERMISSION_DENIED` vs `FORBIDDEN` body code | Low | Recommend `PERMISSION_DENIED` for insufficient perms; filter already supports custom `code` |
| Guard without prior `DpopBoundAuthGuard` | Medium | Mis-wiring → 401; document required pairing |
| Request-local cache key pollution | Low | Namespace property clearly; never global |

**Blockers to S2 design:** **None** that require S1 contract changes.

---

## 16. Explicit S2 authorization boundary

This preflight **does not authorize** implementation.

When PO authorizes S2, scope should include **only**:

1. `@RequirePermissions` decorator + metadata types/validation  
2. `PermissionsGuard` consuming S1 without modifying S1  
3. Module export/wiring for the guard  
4. Focused unit tests (+ optional fixture-backed guard integration without product routes)  
5. Optional unused `@Public` decorator definition  

S2 authorization must **exclude**:

- Global `APP_GUARD`  
- Live controller/route modifications  
- `GET /roles` (S3)  
- `/auth/me` changes (S4)  
- Authz-deny audit category (S3)  
- Platform authorization (S5)  
- Role assignment/management APIs  
- Schema/migrations/grants/RLS/catalogue/mapping/fixture/`.env`/AWS/KMS/Git  

---

## Final verdict

### **READY WITH CONDITIONS**

S2 is design-ready on top of completed S1, existing DPoP authn, and trusted tenant mapping. Conditions: local-only guard registration; no live route edits; Prisma runtime required for DI; defer public/support/`/auth/me` classification until a later authorized global-enablement decision.

---

## Stop

Preflight complete. **Do not** begin S2 implementation until separately authorized.
