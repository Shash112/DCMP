# Phase 2.2 Milestone C2.2-S1 — Permission Resolution Implementation Preflight

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Mode | **READ-ONLY** inspection and planning |
| Milestone stage | C2.2 → S1 — Customer Permission Resolution Service |
| Implementation | **Not performed / not authorized by this document** |
| Source of truth | Live source under `apps/backend`, `packages/database`, `packages/shared-types`, plus locked C2.2 decisions |
| **Final verdict** | **READY FOR S1 IMPLEMENTATION AUTHORIZATION** |

---

## 1. Executive summary

S1 can be implemented against the existing Nest Prisma + tenant-transaction stack. Authentication already produces a verified org/user identity; `TenantTransactionService` already sets `app.current_organization_id` with `set_config(..., true)` on the same interactive transaction client used for subsequent queries. C2.1a/C2.1b catalogues and Org A/B baselines are present on `dcmp_c2_rbac`. Four S1 fixtures are provisioned and verified (admins resolve `customer.roles.read`; employees do not).

What is missing is only the **customer permission resolution service** and its focused tests. There is no `PermissionsGuard`, no `@RequirePermissions`, no `GET /roles`, and `/auth/me` still returns identity only. `AuthService.toAuthUser` still hardcodes `permissions: []`. Those remain **later stages** and must stay out of S1.

**Pilot key (locked):** `customer.roles.read`  
**Authoritative graph:** `user_roles → roles → role_permissions → permissions`  
**Forbidden authz source:** `users.roles` (denormalized `String[]`)

---

## 2. Actual source-code architecture and file paths

Verified against live files (not documentation alone).

### 2.1 Authentication

| Component | Path | Relevant behavior |
| --- | --- | --- |
| Auth module | `apps/backend/src/modules/auth/auth.module.ts` | Wires store, Redis, crypto, audit, `AuthService` |
| Auth service | `apps/backend/src/modules/auth/auth.service.ts` | Login, refresh, DPoP-protected resource authorization |
| `toAuthUser` | `auth.service.ts` private method (~L769) | Returns `permissions: []` always; copies denormalized `roles` for DTO only |
| Auth controller | `apps/backend/src/modules/auth/auth.controller.ts` | `/auth/me` currently `{ sub, orgId, sid }` via `DpopBoundAuthGuard` |
| DPoP guard | `apps/backend/src/modules/auth/guards/dpop-bound-auth.guard.ts` | Authn only; sets verified request context |
| `authorizeProtectedResource` | `auth.service.ts` | Enforces session active, subject/org match, DPoP jkt |
| Auth store port | `apps/backend/src/modules/auth/persistence/auth-store.port.ts` | Persistence abstraction |
| Postgres auth store | `apps/backend/src/modules/auth/persistence/postgres-auth.store.ts` | Maps `deleted_at == null` → `isActive`; reads `users.roles` for login DTO **only** |
| Auth errors | `apps/backend/src/modules/auth/errors/auth.errors.ts` | Fail-closed HTTP exceptions (`UNAUTHENTICATED`, `TENANT_MISMATCH`, etc.) |
| Auth audit | `apps/backend/src/modules/auth/audit/auth-audit.service.ts` | Categories: AUTH_SUCCESS/FAILURE, TOKEN_REUSE, DPOP_FAILURE, SESSION_REVOCATION, LOGOUT — **no authz-deny category yet** (S3/S5 concern) |

### 2.2 Verified / trusted tenant context

| Component | Path | Relevant behavior |
| --- | --- | --- |
| `VerifiedAuth` / `TrustedTenant` decorators | `apps/backend/src/common/decorators/verified-auth.decorator.ts` | Build trusted context from request verified auth only |
| Tenant middleware types | `apps/backend/src/common/middleware/tenant.middleware.ts` | `VerifiedAuthContext`, claim annotations |
| `trustedTenantFromVerifiedAuth` | `apps/backend/src/database/tenant-context/trusted-tenant-from-auth.ts` | Fail closed on missing verified auth / spoofed org |
| `trustedTenantFromTestHarness` | same | Allowed only when `NODE_ENV=test` |
| `TrustedTenantContext` | `apps/backend/src/database/tenant-context/tenant-context.types.ts` | Requires UUID `organizationId` + trusted `source`; **`userId` is optional today** |

### 2.3 Prisma / tenant transactions

| Component | Path | Relevant behavior |
| --- | --- | --- |
| `PrismaService` | `apps/backend/src/database/prisma.service.ts` | Direct `dcmp_app` via `DATABASE_URL`; identity assert on init |
| `TenantTransactionService` | `apps/backend/src/database/tenant-context/tenant-transaction.service.ts` | `run(tenant, fn)` → `$transaction` → `set_config(..., true)` → `fn(tx)` |
| `TenantPrismaClient` | `apps/backend/src/database/prisma.types.ts` | `Prisma.TransactionClient` |
| `DatabaseModule` | `apps/backend/src/database/database.module.ts` | Global; exports Prisma + TenantTransaction |
| App gate | `apps/backend/src/app.module.ts` | Loads `DatabaseModule` only when `DCMP_PRISMA_RUNTIME === 'true'` |
| Public exports | `apps/backend/src/database/index.ts` | Re-exports tenant helpers |

### 2.4 Roles / authorization (current)

| Component | Path | State |
| --- | --- | --- |
| `RolesModule` | `apps/backend/src/modules/roles/roles.module.ts` | Empty placeholder (`controllers/providers/exports: []`) |
| Permission resolver | — | **Missing** (S1 target) |
| `PermissionsGuard` / `@RequirePermissions` | — | **Missing** (post-S1) |
| `GET /roles` | — | **Missing** (post-S1) |

### 2.5 Prisma RBAC models (actual schema)

| Model | Path | Notes for S1 |
| --- | --- | --- |
| `users` | `packages/database/prisma/models/02_identity.prisma` | Soft-delete via `deleted_at`; denormalized `roles String[]`; **no** `is_active` column |
| `user_roles` | same | Org-scoped assignment; unique `(organization_id, user_id, role_id)`; **no** soft-delete / inactive flag |
| `roles` | same | Org-scoped; unique `(organization_id, name)`; **no** soft-delete / inactive flag |
| `role_permissions` | same | Composite PK `(role_id, permission_id)`; org column present; **no** inactive flag |
| `permissions` | `packages/database/prisma/models/01_platform.prisma` | Global **customer** catalogue (`key` unique); **no** inactive flag |
| Platform RBAC | `platform_permissions`, `platform_role_permissions`, `platform_roles`, … | Separate tables — **must not** be queried by S1 |

### 2.6 Shared types

| Item | Path |
| --- | --- |
| `AuthUser` | `packages/shared-types/src/auth.ts` — includes `permissions: string[]` |
| `PermissionKey.CUSTOMER_ROLES_READ` | `packages/shared-types/src/permissions.ts` = `'customer.roles.read'` |
| D3 authority comment | same file — authoritative graph documented |

### 2.7 Locked governance / ADRs consulted

- `doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md` (D-C22-01…07)
- `doc/PHASE_2_2_MILESTONE_C2_2_IMPLEMENTATION_READINESS_REVIEW.md`
- `doc/PHASE_2_2_MILESTONE_C2_2_S1_*` preflight / env / fixture execution reports
- `doc/adr/ADR-031-TENANT-ISOLATION-RLS-AND-APPLICATION-AUTHORIZATION.md`
- `doc/adr/ADR-033-DATABASE-ACCESS-PRISMA-AND-RAW-SQL.md`

---

## 3. Existing reusable services and methods

| Reuse | How S1 should use it |
| --- | --- |
| `TenantTransactionService.run` | **Mandatory** outer boundary for all permission DB reads |
| `TrustedTenantContext` + `assertTrustedTenantContext` | Input tenant identity; reject untrusted sources |
| `trustedTenantFromVerifiedAuth` | Production callers (later stages); S1 service accepts already-built context |
| `trustedTenantFromTestHarness` | Integration tests under `NODE_ENV=test` with fixture UUIDs |
| `PrismaService` / `TenantPrismaClient` | Execute org-scoped Prisma queries on the **same** `tx` |
| `PermissionKey` / customer catalogue constants | Assertions and key filtering helpers (do not invent keys) |
| Fixture users on `dcmp_c2_rbac` | Integration positive/negative matrix (Org A/B Admin/Employee) |
| B5 isolation test pattern | `apps/backend/src/database/__tests__/b5-two-tenant.isolation.spec.ts` |

**Do not reuse for authorization:**

- `users.roles` / JWT `roles` claim
- `AuthUser.permissions` as currently returned from login (`[]` placeholder)
- Client headers / body organization overrides
- Platform RBAC tables

---

## 4. Proposed permission resolution flow

```
Caller supplies TrustedTenantContext { organizationId, userId, source }
        │
        ├─ Fail closed if organizationId invalid / source untrusted
        ├─ Fail closed if userId missing or not a UUID
        │
        ▼
TenantTransactionService.run(tenant, async (tx) => {
        │
        ├─ GUC already set on tx: app.current_organization_id = organizationId
        │
        ├─ Optional membership gate:
        │     tx.users.findFirst({ where: { id: userId, organization_id: orgId, deleted_at: null } })
        │     → missing/deleted user ⇒ throw controlled failure (not empty list)
        │
        ├─ Query authoritative graph on same tx:
        │     user_roles → roles → role_permissions → permissions
        │     filtered to organizationId + userId
        │     permissions.key only from customer catalogue table
        │
        ├─ Collect keys → Set → filter customer.* → sort localeCompare
        │
        └─ return string[]   // may be empty if no assignments/mappings
})
```

Rules enforced by design:

1. Resolve for authenticated user only (`userId` required).
2. Restrict to authenticated active organization (`organizationId` + GUC + query filters).
3. Use `TenantTransactionService`.
4. Lookup inside tenant-scoped transaction.
5. Same Prisma transaction client for GUC + queries.
6. Never read `users.roles` for authz.
7. Never trust client-supplied permission claims.
8. Never authorize from JWT permission snapshots (none exist today; keep it that way).
9. No cross-request permission cache / module singleton cache.
10. Request-local reuse of the returned array is acceptable **outside** this service (future guard), not inside a global cache.
11. Return only effective customer permission keys.
12. Fail closed when tenant/user context cannot be established or infrastructure fails.

---

## 5. Proposed service contract

**Illustrative only — do not create these files until S1 implementation is authorized.**

```ts
// ILLUSTRATIVE — report only
export class CustomerPermissionResolutionError extends Error {
  constructor(
    message: string,
    readonly code:
      | 'MISSING_TENANT'
      | 'MISSING_USER'
      | 'USER_NOT_IN_TENANT'
      | 'DATABASE_FAILURE',
  ) {
    super(message);
    this.name = 'CustomerPermissionResolutionError';
  }
}

export interface ResolveCustomerPermissionsInput {
  /** Must be TrustedTenantContext with source verified_auth | test_harness */
  tenant: TrustedTenantContext;
  /**
   * Authenticated user id. Required for S1 even though TrustedTenantContext.userId
   * is currently optional in types — prefer tenant.userId when present and equal.
   */
  userId: string;
}

export interface CustomerPermissionResolutionService {
  /**
   * Resolve effective customer permission keys for (organizationId, userId).
   * Empty array = legitimate “no grants”.
   * Throws CustomerPermissionResolutionError / Nest HttpException on security/infra failure.
   */
  resolveEffectivePermissionKeys(
    input: ResolveCustomerPermissionsInput,
  ): Promise<string[]>;
}
```

### Contract rules

| Concern | Behavior |
| --- | --- |
| Method name | `resolveEffectivePermissionKeys` (preferred; single responsibility) |
| Input | `TrustedTenantContext` + explicit `userId` (UUID) |
| Return | `Promise<string[]>` — sorted, unique, customer keys only |
| Tenant requirements | `assertTrustedTenantContext`; `organizationId` UUID; trusted source only |
| User requirements | Non-empty UUID; must match `tenant.userId` when `tenant.userId` is set |
| Empty permissions | **Valid result** `[]` when user exists in org but has no `user_roles` / no mappings |
| Missing user | **Fail closed** (`USER_NOT_IN_TENANT`) — not `[]` |
| Missing tenant / user id | **Fail closed** before opening DB work where possible |
| Database failure | Propagate as controlled failure (`DATABASE_FAILURE` / 503-class) — **never** coerce to `[]` |
| Logging | Log orgId, userId, error code, duration; **never** log passwords, hashes, connection strings, tokens, or full permission dumps at info in production if noisy — keys count OK; avoid PII beyond ids already in auth audit |

Optional companion (still S1-scoped if needed for tests; not `/auth/me`):

```ts
// ILLUSTRATIVE
hasPermission(input: ResolveCustomerPermissionsInput & { key: string }): Promise<boolean>
```

Implement as thin wrapper over `resolveEffectivePermissionKeys` **or** a dedicated key existence query — either is fine if it reuses the same transaction rules. Prefer resolving once per request when a future guard needs many keys (request-local), but S1 itself must not introduce a cross-request cache.

---

## 6. Proposed Prisma query strategy

### 6.1 Preferred approach (typed Prisma on `tx`)

Inside `TenantTransactionService.run`:

1. Membership check:

```ts
// ILLUSTRATIVE
const user = await tx.users.findFirst({
  where: {
    id: userId,
    organization_id: tenant.organizationId,
    deleted_at: null,
  },
  select: { id: true },
});
if (!user) throw new CustomerPermissionResolutionError('…', 'USER_NOT_IN_TENANT');
```

2. Graph load:

```ts
// ILLUSTRATIVE
const rows = await tx.user_roles.findMany({
  where: {
    organization_id: tenant.organizationId,
    user_id: userId,
  },
  select: {
    roles: {
      select: {
        role_permissions: {
          select: {
            permissions: { select: { key: true } },
          },
        },
      },
    },
  },
});
```

3. Post-process:

```ts
// ILLUSTRATIVE
const keys = new Set<string>();
for (const ur of rows) {
  for (const rp of ur.roles.role_permissions) {
    const key = rp.permissions.key;
    if (key.startsWith('customer.')) keys.add(key);
  }
}
return [...keys].sort((a, b) => a.localeCompare(b));
```

### 6.2 Alternative (single SQL via `$queryRaw` on same `tx`)

Acceptable if joins prove clearer; must still run on the GUC-bearing transaction client and parameterize UUIDs. Do not query `platform_*` tables.

### 6.3 Verification checklist

| Requirement | Strategy |
| --- | --- |
| Org-scoped relationships | Filter `user_roles.organization_id`; roles relation already composite-FK’d to same org |
| Authenticated user ID | `user_roles.user_id = userId` |
| Active organization ID | Filter + GUC |
| Disabled / inactive records | See §6.4 gap analysis |
| Duplicate keys eliminated | `Set` |
| Deterministic sorted keys | `localeCompare` ascending |
| No platform catalogue | Query only `permissions` (customer table); never `platform_permissions`; defense filter `customer.` |
| No cross-tenant data | GUC + explicit org filters + composite FKs + FORCE RLS |

### 6.4 Active / inactive semantics — schema facts (do not invent)

| Entity | Soft-delete / active column? | S1 policy grounded in schema |
| --- | --- | --- |
| `users` | `deleted_at` only | Treat `deleted_at IS NULL` as membership-eligible; deleted → fail closed |
| `user_roles` | **None** | Presence of row = assignment |
| `roles` | **None** | Presence of row = role exists |
| `role_permissions` | **None** | Presence of row = grant |
| `permissions` | **None** | Presence of row = catalogue entry |
| `organizations` | `status`, `deleted_at` | **Gap:** S1 resolver is not required to re-validate org status if authn already bound the session to the org; if a deleted/suspended org can still hold live sessions, that is an **authn/session policy concern**, not to be silently invented here. Report: **unresolved for S1** whether resolver should additionally assert org `status='ACTIVE' AND deleted_at IS NULL`. Recommend defer unless PO requires it in S1 auth — default S1: rely on authn + RLS + user membership. |

**Explicit gap:** There is no role “disabled” flag. Orphaned assignments cannot exist under current FKs without DB corruption; if a role row is missing, the join yields no keys for that assignment (legitimate empty contribution), not a crash.

---

## 7. Tenant-isolation analysis

| Layer | Mechanism |
| --- | --- |
| Application | Require trusted org + user; query filters on both |
| Transaction GUC | `set_config('app.current_organization_id', org, true)` before queries |
| RLS | FORCE RLS on tenant tables for `dcmp_app` (validated in prior C2.2 / B5 / fixture work) |
| Catalogue split | Customer `permissions` vs `platform_permissions` |
| Cross-org fixture proof | Org A Admin cannot resolve via Org B GUC context; already proven at SQL fixture verification; S1 integration tests must repeat via service |

`TrustedTenantContext.userId` is optional in types today. **S1 must treat missing userId as fail-closed** even if organizationId is present — otherwise the service could not bind assignments.

---

## 8. Failure behavior

| Condition | Classification | Behavior |
| --- | --- | --- |
| Tenant context missing / untrusted source | Security | Fail closed before/at `assertTrustedTenantContext` — no DB permission list |
| User identity missing / invalid UUID | Security | Fail closed |
| `tenant.userId` present but ≠ input `userId` | Security | Fail closed (spoof / mismatch) |
| User does not exist in active organization / soft-deleted | Security | Fail closed (`USER_NOT_IN_TENANT`) — **not** `[]` |
| User exists, zero `user_roles` | Legitimate empty | Return `[]` |
| Assigned role missing (join miss) | Legitimate empty contribution | No keys from that assignment |
| Role has no `role_permissions` | Legitimate empty contribution | Return `[]` if none elsewhere |
| Permission catalogue row missing | Legitimate empty contribution | Join yields no key |
| PostgreSQL unavailable / Prisma throws | Infrastructure | Propagate controlled failure — **never** map to `[]` |
| Prisma query fails mid-transaction | Infrastructure | Abort transaction; propagate failure |

**Distinction rule:**  
`[]` means “authenticated tenant user with no customer grants.”  
Thrown errors mean “cannot safely establish authorization state.”

S1 does **not** emit authorization-denial audit events (that belongs with guard/pilot route stages). Optional debug logging of failure codes is allowed without new audit categories.

---

## 9. Unit and integration test matrix

### 9.1 Positive

| # | Case | Fixture / mock | Expected |
| --- | --- | --- | --- |
| P1 | Org A Admin resolves `customer.roles.read` | Fixture `c22a0001-…0001` | Key present |
| P2 | Org B Admin resolves `customer.roles.read` | Fixture `c22b0001-…0001` | Key present |
| P3 | Keys are sorted unique | Unit mock multi-role overlap | Deterministic array |

### 9.2 Negative

| # | Case | Fixture / mock | Expected |
| --- | --- | --- | --- |
| N1 | Org A Employee lacks `customer.roles.read` | Fixture `c22a0002-…0002` | Key absent (other customer keys may still exist for EMPLOYEE — assert specifically on pilot key / or full set snapshot) |
| N2 | Org B Employee lacks `customer.roles.read` | Fixture `c22b0002-…0002` | Key absent |
| N3 | User without `user_roles` | Unit mock or disposable harness user | `[]` |
| N4 | User from other org under active tenant | Call with Org A tenant + Org B userId | Fail closed **or** empty under RLS+filter — **prefer fail closed via membership check** |
| N5 | `users.roles` placeholder cannot grant | Mock user with `roles=['ORG_ADMIN']` but no `user_roles` | `[]` |

### 9.3 Security / reliability

| # | Case | Approach | Expected |
| --- | --- | --- | --- |
| S1 | Missing tenant context | Unit | Throws |
| S2 | Missing user context | Unit | Throws |
| S3 | GUC + query same transaction | Unit mock of `TenantTransactionService` / spy on `tx` | `$executeRaw` set_config then query on same client |
| S4 | No cross-request cache | Unit / code review | No module-level Map of permissions |
| S5 | Database failure propagates | Unit mock rejection | Not coerced to `[]` |
| S6 | No platform permissions returned | Unit mock / assert `!key.startsWith('platform.')` | Pass |
| S7 | Duplicate mappings → one key | Unit mock | Single entry |

### 9.4 Fixture vs mock split

| Uses existing four fixtures (integration, `dcmp_c2_rbac`, `dcmp_app`, `NODE_ENV=test`) | Uses mocks only |
| --- | --- |
| P1, P2, N1, N2 | P3, N3, N5, S1–S7 |
| Optional N4 isolation with fixtures + wrong userId | |

**Do not** modify or clean up fixtures. Integration tests must set `DCMP_PRISMA_RUNTIME=true` and approved `DATABASE_URL` for `dcmp_app@dcmp_c2_rbac` in the test process (pattern: existing `set-*-env.ts` helpers).

---

## 10. Required source files to create or modify (future authorized implementation)

| File | Action |
| --- | --- |
| `apps/backend/src/modules/roles/customer-permission-resolution.service.ts` | **Create** — service implementation |
| `apps/backend/src/modules/roles/customer-permission-resolution.errors.ts` | **Create** (optional split) |
| `apps/backend/src/modules/roles/roles.module.ts` | **Modify** — register/export service; depends on `DatabaseModule` when Prisma runtime enabled |
| `apps/backend/src/modules/roles/__tests__/customer-permission-resolution.unit.spec.ts` | **Create** |
| `apps/backend/src/modules/roles/__tests__/customer-permission-resolution.postgres.integration.spec.ts` | **Create** (fixture-backed) |
| `apps/backend/src/modules/roles/__tests__/set-c22-rbac-env.ts` | **Create** (optional env helper for integration) |

**Explicitly not in S1:**

- Guards, decorators, controllers, `/auth/me`, audit category additions
- Prisma schema / SQL / migrations / catalogue / mappings
- `packages/database/` changes
- `apps/backend/.env` changes
- Fixture provisioner / cleanup

---

## 11. Risks, blockers, and unresolved decisions

| Item | Severity | Notes |
| --- | --- | --- |
| `TrustedTenantContext.userId` optional in types | Low | S1 service must require userId in its own contract |
| `DCMP_PRISMA_RUNTIME` gate | Medium | Service unusable unless DatabaseModule loaded; integration/runtime must enable flag (already local `.env` for Nest) |
| Ambient `DATABASE_URL` override risk | Medium | Nest env report limitation — tests must set approved URL explicitly |
| Org `status` / `deleted_at` not checked by resolver | Low / unresolved | Defer unless PO requires; document gap (§6.4) |
| EMPLOYEE baseline may include other `customer.*` keys | Info | Negative tests should assert absence of `customer.roles.read`, not “zero permissions,” unless snapshotting full EMPLOYEE set |
| Auth audit has no authz-deny category | Info | Out of S1 scope |
| First fixture provision run had isolation probe tooling glitch | Info | Fixtures verified afterward — not a blocker |
| No login-ready passwords on fixtures | Info | Use `trustedTenantFromTestHarness`, not HTTP login, for S1 integration |

**Blockers to implementation authorization:** **None** identified for starting S1 service + tests, given fixtures and Prisma runtime path exist.

---

## 12. Estimated implementation scope

| Work item | Estimate |
| --- | --- |
| Service + error types + RolesModule wiring | Small (≈1 focused service file + module edit) |
| Unit tests (fail-closed, dedupe, no platform, no cache, tx ordering) | Small–medium |
| Postgres integration tests against four fixtures | Small–medium |
| Catalogue/mapping/schema work | **None** |
| Guard / route / `/auth/me` | **Excluded** |

Overall: **one thin vertical slice** — resolution service only.

---

## 13. Explicit implementation authorization boundary

This preflight **does not authorize** S1 coding.

When Product Owner authorizes S1 implementation, authorization should cover **only**:

1. Creating the customer permission resolution service and its unit/integration tests.
2. Wiring it into `RolesModule` exports for later stages to consume.
3. Running those tests against `dcmp_c2_rbac` as `dcmp_app` (read-only from the service’s perspective).

Authorization must **exclude**:

- `PermissionsGuard`, `@RequirePermissions`
- `GET /roles`
- `/auth/me` enrichment
- Authorization-denial audit
- Platform authz
- Global APP_GUARD
- Role assignment / management APIs
- Resource-scope authorization
- Schema, migrations, grants, RLS, catalogue, mapping changes
- Fixture cleanup / re-provision
- AWS/KMS
- Git staging, commits, pushes
- Modification of unrelated dirty/untracked files (especially `packages/database/`)

---

## Final verdict

### **READY FOR S1 IMPLEMENTATION AUTHORIZATION**

Prerequisites are in place: locked decisions, Prisma + `TenantTransactionService`, approved key `customer.roles.read`, Org A/B baselines, and verified fixtures. Remaining work is a bounded service + tests with clear fail-closed semantics and no schema changes.

---

## Stop

Preflight complete. **Do not** begin S1 implementation until separately authorized.
