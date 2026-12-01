# Phase 2.2 Milestone C2.2-S4 — `/auth/me` Enrichment Implementation Preflight Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Mode | **READ-ONLY** inspection and planning |
| Milestone stage | C2.2 → S4 — Authenticated User Context and Effective Permissions |
| Prior stages | S1 accepted with limitations; S2 **PASS**; S3 **PASS WITH LIMITATIONS** |
| Design locks preserved | D-C22-01…07; S1–S3 approvals; pilot key `customer.roles.read` |
| Implementation | **Not performed / not authorized by this document** |
| **Executive verdict** | **READY WITH CONDITIONS** |

---

## 1. Executive verdict

### **READY WITH CONDITIONS**

S1 permission resolution, tenant transaction patterns, and an existing authn-gated `GET /auth/me` are sufficient to enrich the endpoint per **D-C22-04** without rewriting S1/S2 or changing JWT claims.

**Conditions before / during S4 authorization:**

1. Product Owner must separately authorize **S4 implementation** (D-C22-04 is design lock only; S3 explicitly excluded `/auth/me`).
2. Confirm the **minimal DTO** field set (recommendation below extends current `{ sub, orgId, sid }` with `roles` + `permissions` string arrays). Extra identity attributes (`email`, `displayName`) remain **unresolved** — do not invent.
3. Confirm **`/auth/me` stays authn-only** (`DpopBoundAuthGuard` only) vs requiring a self-read permission — **unresolved** in readiness review; recommendation: authn-only.
4. Resolve **Prisma-runtime dependency**: enrichment requires `CustomerPermissionResolutionService` / `TenantTransactionService` (`DCMP_PRISMA_RUNTIME=true` + `dcmp_app`). Current AuthModule `/auth/me` works without full-schema Prisma. Recommend fail-closed when enrichment cannot run (not silent empty arrays).
5. Existing auth integration suites seed users **without** `user_roles` graph (memory / validation auth store). Contract tests for enrichment should use `dcmp_c2_rbac` harness patterns (or equivalent); do **not** mutate C2 fixtures. Full DPoP login E2E against C2 fixtures remains blocked (`password_hash` NULL) unless separately authorized.

---

## 2. Existing endpoint and authentication implementation

Verified against live source (2026-11-24).

### 2.1 Current `GET /auth/me`

| Item | Live state |
| --- | --- |
| Route | `GET /api/v1/auth/me` (`API_ROUTES.AUTH.ME`) |
| Controller | `apps/backend/src/modules/auth/auth.controller.ts` → `me()` |
| Guard | `@UseGuards(DpopBoundAuthGuard)` only — **no** `PermissionsGuard` |
| Body today | `{ sub, orgId, sid }` from `req.verifiedAuth` |
| OpenAPI | Operation summary only; no dedicated response DTO class |

```145:152:apps/backend/src/modules/auth/auth.controller.ts
  async me(@Req() req: TenantRequest) {
    if (!req.verifiedAuth) throw AuthErrors.unauthenticated();
    return {
      sub: req.verifiedAuth.userId,
      orgId: req.verifiedAuth.organizationId,
      sid: req.verifiedAuth.sessionId,
    };
  }
```

Envelope: global `ResponseTransformInterceptor` wraps as `{ success: true, data, meta }` — controller must **not** double-wrap.

### 2.2 Authentication path

| Component | Role |
| --- | --- |
| `DpopBoundAuthGuard` | Validates DPoP AT + proof; session live check via `AuthService.authorizeProtectedResource`; sets `req.verifiedAuth` |
| Access token claims | Includes denormalized `roles` from `users.roles` / auth-store user; **no** permission array |
| `AuthService.toAuthUser` | Still sets `permissions: []`; `isPlatformAdmin: false` |
| JWT for authorization | **Must not** be used for S4 roles/permissions (D-C22-03 / D-C22-04) |

### 2.3 S1 / tenant stack (reuse)

| Component | Path | Capability |
| --- | --- | --- |
| `CustomerPermissionResolutionService` | `…/customer-permission-resolution.service.ts` | `resolveEffectivePermissionKeys` via `user_roles` → permissions; membership fail-closed; sorted customer keys; **does not return role names today** |
| `TenantTransactionService` | database module | GUC + interactive transaction |
| `RolesModule` | exports S1 (+ S3 roles list) when `DCMP_PRISMA_RUNTIME=true` | Available to import into Auth path with care |
| C2 fixtures | Org A/B Admin/Employee on `dcmp_c2_rbac` | Graph-backed; **not login-ready** |

### 2.4 Data model (roles authority)

- Authoritative assignments: `user_roles` (unique per org+user+role) → `roles.name`.
- `users.roles` (`String[]`, default `["inspector"]`) is **legacy / JWT denormalization only** — ignore for S4.
- Multiple simultaneous role assignments are schema-supported; current C2 fixtures assign **one** role per user.

---

## 3. Proposed response DTO

### Locked product requirements (D-C22-04)

Must include: identity, session context, active organization, assigned customer roles from `user_roles`, complete effective customer permission keys from PostgreSQL.

Must not: use `users.roles` / JWT for authz source; put permission snapshots in access tokens; add a separate permissions endpoint; cross-request cache; platform identity/permissions fields.

### Recommended minimal `data` payload (not locked — for PO confirmation)

Preserve current field names for compatibility with existing auth clients/tests that read `orgId` / `sub` / `sid`:

```json
{
  "sub": "c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001",
  "orgId": "c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  "sid": "session-uuid",
  "roles": ["ORG_ADMIN"],
  "permissions": [
    "customer.roles.read",
    "customer.users.read"
  ]
}
```

| Field | Type | Source | Notes |
| --- | --- | --- | --- |
| `sub` | string (UUID) | `verifiedAuth.userId` | Existing |
| `orgId` | string (UUID) | `verifiedAuth.organizationId` | Existing; trusted org only |
| `sid` | string (UUID) \| undefined | `verifiedAuth.sessionId` | Existing; may be absent only if auth path omits it (today set by guard) |
| `roles` | `string[]` | `user_roles` → `roles.name` | Stable role **names/codes** (e.g. `ORG_ADMIN`); sorted ascending; **not** richer objects |
| `permissions` | `string[]` | S1-equivalent effective keys | Customer keys only; sorted ascending; empty **only** when membership OK and no grants |

### Envelope compatibility

Controller returns the object above; interceptor adds `{ success, data, meta }`. Same pattern as S3 `GET /roles`.

### Unresolved Product Owner / design choices

| Topic | Status | Recommendation (not invented as locked) |
| --- | --- | --- |
| Include `email` / `displayName` | **Unresolved** | Omit unless PO expands identity beyond illustrative D-C22-04 |
| `roles` as objects (`id`, `name`, …) | **Unresolved** | Prefer **string[] names** only |
| Empty `roles` with non-empty `permissions` | Should not occur if graph is consistent | Treat inconsistency as data defect; still fail closed on membership/DB errors |
| `/auth/me` requires `@RequirePermissions` | **Unresolved** | Prefer **authn-only** (self context); no locked self-read key |
| Behavior when `DCMP_PRISMA_RUNTIME` is false | **Unresolved** | Prefer **503/fail-closed** for enrichment path — never `{ roles: [], permissions: [] }` as success stand-in for “resolver unavailable” |

---

## 4. Role and permission resolution design

### Reuse S1 — do not rewrite

Keep `resolveEffectivePermissionKeys` intact for guards (S2/S3).

**Additive** option (recommended minimal scope):

Add one method on `CustomerPermissionResolutionService`, e.g. `resolveAssignedRolesAndEffectivePermissions({ tenant, userId })`, that in a **single** `TenantTransactionService.run`:

1. Membership check (same as S1 — active user in org).
2. Load `user_roles` with `roles.name` (+ role_permissions → permission keys as today).
3. Return `{ roles: string[]; permissions: string[] }` both sorted, customer-permission filter unchanged.

Alternatively: `resolveAssignedRoleNames` + existing permissions method — but that risks **two** transactions / duplicate membership checks unless carefully composed inside one `run`. Prefer the single-transaction additive method.

### Consistency rules

| Rule | Enforcement |
| --- | --- |
| Authority | `user_roles` graph only |
| Ignore | `users.roles`, JWT `roles` / any client permission claims |
| Cache | No cross-request cache; request-local reuse OK within one `/auth/me` |
| Platform keys | Never return `platform.*` |
| Empty arrays | Allowed only after successful membership + successful query with zero assignments/grants |
| Failures | Propagate S1-style exceptions (`USER_NOT_IN_TENANT` → 403; `DATABASE_FAILURE` → 503) — **not** 200 with empty lists |

### AuthModule wiring (proposed)

- Import `RolesModule` (and rely on global `DatabaseModule` when prisma runtime enabled) so `AuthController` / a thin helper can inject the resolver.
- Gate enrichment providers the same way as RolesModule (`DCMP_PRISMA_RUNTIME=true`).
- Do **not** put permission arrays into access-token minting (`AuthService` JWT builder stays without permissions).

---

## 5. Tenant isolation design

| Step | Behavior |
| --- | --- |
| Authn | `DpopBoundAuthGuard` establishes verified org/user/session |
| Trusted tenant | `trustedTenantFromVerifiedAuth(req.verifiedAuth, { tenantClaim })` — spoofed `X-Organization-Id` fails closed |
| Data access | All role/permission reads inside `TenantTransactionService.run` with GUC |
| Cross-tenant | User from Org B under Org A context → `USER_NOT_IN_TENANT` / deny — never Org B roles/permissions |
| Client org body/query | Never trusted |

Same isolation model as S1/S3; S4 is read-only enrichment of an existing authn route.

---

## 6. Error handling

Preserve existing Auth + S1 conventions (`GlobalHttpExceptionFilter` envelope).

| Case | Expected |
| --- | --- |
| Missing / invalid authentication (no DPoP, bad AT, dead session) | **401** `UNAUTHENTICATED` (existing AuthErrors) |
| Spoofed / invalid tenant claim vs verified org | **403** tenant mismatch / untrusted tenant |
| Authenticated user not active member of org | **403** `USER_NOT_IN_TENANT` (S1) — **not** 200 with empty roles/permissions |
| Database / transaction failure | **503** `DATABASE_FAILURE` (S1) — **not** empty success |
| Soft-deleted user | Treated as not in tenant (S1 `deleted_at: null` filter) |
| Resolver unavailable (no Prisma runtime) | Recommend **503/fail-closed** (PO confirm) — not silent empty arrays |
| JWT claims present | Ignored for roles/permissions fields |

Do not partially succeed (e.g. return identity with omitted permissions on DB error).

---

## 7. Test matrix

### Distinguishing test layers

| Layer | What it proves | Limitation |
| --- | --- | --- |
| Unit | Resolver additive method; DTO mapping; ignore JWT claims; sorting; empty vs fail-closed | Mocks |
| Postgres integration (`dcmp_c2_rbac`) | Real graph for Admin/Employee Org A/B; cross-tenant deny | Harness / verifiedAuth — fixtures **not** login-ready |
| Auth regression (memory / validation postgres) | DPoP `/auth/me` still 401/200 as today for authn | May **not** have `user_roles`; must not claim enrichment PASS here unless DB seeded under separate auth |
| Full DPoP login→HTTP E2E on C2 fixtures | Not available without login-ready passwords | Document as out of scope unless PO authorizes hashes |

### Required cases

| # | Case | Expected |
| --- | --- | --- |
| T1 | Org A Admin (fixture) | 200; `roles` includes `ORG_ADMIN`; `permissions` includes `customer.roles.read`; sorted |
| T2 | Org A Employee | 200; roles/permissions reflect EMPLOYEE grants; **no** `customer.roles.read` |
| T3 | Org B Admin / Employee | Same pattern; orgId = Org B; no Org A role ids/names leakage |
| T4 | Multiple assigned roles | Unit/integration with mock or authorized multi-assign data — model supports; fixtures are single-role |
| T5 | User with no `user_roles` | 200; `roles: []`; `permissions: []` (membership still valid) |
| T6 | Cross-tenant membership | 403 fail-closed |
| T7 | Missing/invalid auth | 401 |
| T8 | Spoofed tenant header | 403 |
| T9 | Database failure | 503; not empty success |
| T10 | JWT `roles` / fake permissions on request | Ignored; PG graph wins |
| T11 | No cross-request cache | Two calls → two resolutions (or prove no shared cache) |
| T12 | Stable ordering | `roles` and `permissions` lexicographically sorted |
| T13 | Access token still has **no** permission snapshot | Decode AT after login path used in auth tests |
| T14 | Existing authn regression | `/auth/me` still requires DPoP; stolen AT rejected (existing suites) |
| T15 | Response fields only approved keys | No platform fields; no permission objects; no internal DB columns |

Do **not** modify fixtures.

---

## 8. Risks and unresolved decisions

| Risk / decision | Impact | Mitigation |
| --- | --- | --- |
| Auth tests without `user_roles` | Enrichment would 403/503 or empty incorrectly | Separate C2.2 contract tests on `dcmp_c2_rbac`; keep authn regression authn-focused |
| Dual runtime (Auth without Prisma) | `/auth/me` enrichment unavailable | PO: require prisma runtime for enriched me, or fail closed |
| Expanding DTO with email/PII | Scope creep | Stick to illustrative + current identity ids unless PO expands |
| Adding `@RequirePermissions` to `/auth/me` | May lock out users with zero permissions from reading self context | Prefer authn-only |
| Calling S1 twice (roles + permissions) | Extra txs / races | Single-transaction additive API |
| Treating JWT `roles` as assigned roles | Violates D3 / D-C22-04 | Explicit ignore + tests |
| Login E2E expectation | False confidence | Same limitation as S3 |

---

## 9. Recommended minimal implementation scope

When PO authorizes S4, recommend **only**:

1. Additive resolver method returning assigned role **names** + effective permission keys in one tenant transaction (preserve existing `resolveEffectivePermissionKeys`).
2. Enrich `AuthController.me` after `DpopBoundAuthGuard`: trusted tenant → resolver → return `{ sub, orgId, sid, roles, permissions }`.
3. Wire AuthModule ↔ RolesModule / prisma gate carefully; no APP_GUARD; no JWT permission claims.
4. Typed DTO + Swagger for the confirmed shape.
5. Unit + `dcmp_c2_rbac` integration tests per §7; preserve existing authn regression suites.
6. Confirm access-token minting still omits permissions.

**Out of scope even after S4 approval (unless expanded):**

- S5 platform authz
- Separate permissions endpoint
- Role assignment APIs
- Global APP_GUARD
- Fixture password provisioning
- Schema/SQL/RLS/catalogue changes
- Durable audit changes
- Changing S3 `GET /roles` contract

---

## 10. Explicit implementation authorization boundary

This preflight **does not authorize** S4 coding.

| May proceed after separate PO S4 authorization | Must not proceed under this document |
| --- | --- |
| Enrich `/auth/me` per D-C22-04 + confirmed DTO | Any S4 code before PO auth |
| Additive S1 method for roles+permissions | Rewrite/replace S1 or S2 |
| AuthModule import of RolesModule (prisma-gated) | APP_GUARD; platform fields; AT permission arrays |
| Tests using existing fixtures/harness | Fixture mutation; login-hash provisioning; DB writes outside tests’ normal read path |
| Docs/decision updates as PO directs | Git commit/push; `.env`; AWS/KMS; SQL/migrations |

---

## Final verdict

### **READY WITH CONDITIONS**

Technically ready to seek Product Owner **S4 implementation authorization**, subject to confirming the minimal DTO (`roles`/`permissions` string arrays on existing `sub`/`orgId`/`sid`), authn-only vs permission-gated `/auth/me`, and fail-closed behavior when full-schema Prisma resolution is unavailable.

---

## Stop

Preflight complete. **Do not** implement `/auth/me` enrichment until separately and explicitly authorized.
