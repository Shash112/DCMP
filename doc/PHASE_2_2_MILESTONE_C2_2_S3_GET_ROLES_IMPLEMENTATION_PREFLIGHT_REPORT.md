# Phase 2.2 Milestone C2.2-S3 — GET /roles Implementation Preflight Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Mode | **READ-ONLY** inspection and planning |
| Milestone stage | C2.2 → S3 — Customer-only `GET /roles` authorization pilot |
| S1 / S2 | Complete (S1 accepted with limitations; S2 **PASS** under D-C22-S2-IMPL) |
| Implementation | **Not performed / not authorized by this document** |
| **Executive verdict** | **READY WITH CONDITIONS** |

---

## 1. Executive verdict

### **READY WITH CONDITIONS**

S1 permission resolution, S2 decorator/guard, Org A/B fixtures, locked pilot key `customer.roles.read`, and C2.1b mappings are in place for a minimal customer-only `GET /roles` pilot.

**Conditions before / during S3 authorization:**

1. Product Owner must separately authorize **S3 implementation** (D-C22-05 does **not** authorize coding).
2. Exact **response DTO** fields for `GET /roles` remain **unresolved** — recommend a minimal shape for PO confirmation (see §7).
3. **Authorization-denial audit** is required by D-C22-05, but no authz-deny category or durable Nest audit writer exists yet — recommend smallest path: extend in-process `AuthAuditService` (no schema/SQL). Durable `audit_logs` persistence is a **gap** if PO requires DB durability.
4. Fixture set covers **ORG_ADMIN** and **EMPLOYEE** only (not ORG_OWNER / ORG_MANAGER). Mapping proves Owner/Manager receive the key; live pilot HTTP tests should use existing Admin/Employee fixtures unless PO authorizes additional fixtures.

---

## 2. Verified source files and implementation patterns

Verified against live source (not reports alone).

### 2.1 Roles / authorization stack

| Component | Path | Live state |
| --- | --- | --- |
| `RolesModule` | `apps/backend/src/modules/roles/roles.module.ts` | Controllers `[]`; providers/exports `CustomerPermissionResolutionService` only when `DCMP_PRISMA_RUNTIME=true` |
| S1 resolver | `…/customer-permission-resolution.service.ts` | `resolveEffectivePermissionKeys` via `TenantTransactionService` |
| S1 errors | `…/customer-permission-resolution.errors.ts` | Membership / DB fail-closed |
| `@RequirePermissions` | `apps/backend/src/common/decorators/require-permissions.decorator.ts` | Validates customer keys; rejects platform/empty/duplicates |
| `PermissionsGuard` | `apps/backend/src/common/guards/permissions.guard.ts` | Uses `verifiedAuth` + `trustedTenantFromVerifiedAuth` + S1; **no** deny-audit today |
| `AuthorizationModule` | `apps/backend/src/common/authorization/authorization.module.ts` | Exports `PermissionsGuard` locally; **no** `APP_GUARD` |
| App wiring | `apps/backend/src/app.module.ts` | Imports `RolesModule` + `AuthorizationModule` |

### 2.2 Authentication

| Component | Path | Pattern |
| --- | --- | --- |
| `DpopBoundAuthGuard` | `apps/backend/src/modules/auth/guards/dpop-bound-auth.guard.ts` | Sets `req.verifiedAuth`; local `@UseGuards` |
| Auth controller pattern | `apps/backend/src/modules/auth/auth.controller.ts` | `@Controller('auth')` + selective guards |
| Trusted tenant | `trustedTenantFromVerifiedAuth` | Spoofed org claim fail-closed |
| Errors | `AuthErrors`, `PermissionsGuardErrors`, global `GlobalHttpExceptionFilter` | 401 / 403 / 503 conventions established |

### 2.3 Audit architecture (gap-relevant)

| Component | Path | Live state |
| --- | --- | --- |
| `AuditModule` | `apps/backend/src/modules/audit/audit.module.ts` | **Empty placeholder** (no providers/controllers) |
| `AuthAuditService` | `apps/backend/src/modules/auth/audit/auth-audit.service.ts` | In-process array + structured logger; categories: `AUTH_SUCCESS`, `AUTH_FAILURE`, `TOKEN_REUSE`, `DPOP_FAILURE`, `SESSION_REVOCATION`, `LOGOUT` — **no authz-deny category** |
| Prisma `audit_logs` | `packages/database/prisma/models/07_notifications_support_audit.prisma` | Tenant-owned: `organization_id`, `actor_user_id?`, `action`, `resource_type?`, `resource_id?`, `details` Json, `created_at`; RLS-noted |
| Prisma `security_events` | same file | Optional org; `category`, `severity`, `details`, `correlation_id?`; used ad hoc in support-session SQL — **not** a Nest authz audit API |
| Platform audit | `platform_admin_audit_logs` | Out of customer pilot scope (D-C22-06) |

### 2.4 Data model for listing roles

| Model | Fields relevant to pilot |
| --- | --- |
| `roles` | `id`, `organization_id`, `name`, `description?`, `created_at` — **no** soft-delete / inactive flag |

Baseline: **7 roles / org** on `dcmp_c2_rbac` (C2.1b). Listing is a small, org-scoped read under GUC.

### 2.5 API contract anchor

| Item | Value |
| --- | --- |
| Canonical path constant | `API_ROUTES.USERS.ROLES` = `/api/v1/roles` in `packages/api-contracts/src/routes.ts` |
| Nest controller | **Missing** — S3 creates under `RolesModule` |

### 2.6 Fixtures (unchanged; do not modify)

| Fixture | UUID | Org | Role | `customer.roles.read` (S1/S2 verified) |
| --- | --- | --- | --- | --- |
| Org A Admin | `c22a0001-…0001` | Org A | ORG_ADMIN | Present |
| Org A Employee | `c22a0002-…0002` | Org A | EMPLOYEE | Absent |
| Org B Admin | `c22b0001-…0001` | Org B | ORG_ADMIN | Present |
| Org B Employee | `c22b0002-…0002` | Org B | EMPLOYEE | Absent |

---

## 3. Proposed minimal architecture

```
GET /api/v1/roles
  @UseGuards(DpopBoundAuthGuard, PermissionsGuard)
  @RequirePermissions({ mode: 'allOf', permissions: ['customer.roles.read'] })
        │
        ├─ Authn: DPoP + live session → verifiedAuth
        ├─ Authz: S1 resolve + allOf customer.roles.read
        │     └─ on deny: emit authz-deny audit (fail-open for audit write; still deny)
        └─ Handler: TenantTransactionService.run → tx.roles.findMany (org-scoped)
              └─ map to response DTO (read-only)
```

| Layer | Proposal |
| --- | --- |
| Controller | `RolesController` `@Controller('roles')` — single `GET /` |
| Service | `RolesService.listRolesForTenant(tenant)` — Prisma via same `TenantTransactionService` pattern as S1 |
| Module | Extend `RolesModule`: import `AuthorizationModule` + `AuthModule` (for `DpopBoundAuthGuard`), register controller/service |
| Guards | Local only — **not** global `APP_GUARD` |
| Writes | **None** |

Do **not** use `customer.roles.manage`. Do **not** query platform RBAC tables.

---

## 4. Exact GET /roles authorization design

| Item | Locked / verified |
| --- | --- |
| Method / path | `GET` `/roles` → `/api/v1/roles` |
| Module | Existing `RolesModule` |
| Principal | Customer only (DPoP customer session) |
| Permission key | **`customer.roles.read`** — APPROVED / LOCKED |
| Metadata | `@RequirePermissions({ mode: 'allOf', permissions: ['customer.roles.read'] })` |
| Guard order | `@UseGuards(DpopBoundAuthGuard, PermissionsGuard)` |
| Evaluation | `allOf` (D-C22-01 / D-C22-05) |
| Caching | No cross-request cache (D-C22-03); request-local reuse inside guard OK |

### C2.1 mapping consistency (authoritative inventory)

`c21b_mapping_inventory.json` grants `customer.roles.read` to:

| Role | Granted |
| --- | --- |
| ORG_OWNER | Y |
| ORG_ADMIN | Y |
| ORG_MANAGER | Y |
| ORG_SUPERVISOR / CHECKLIST_AUTHOR / EMPLOYEE / ORG_AUDITOR | N |

Shared-types: `PermissionKey.CUSTOMER_ROLES_READ = 'customer.roles.read'`.  
**Not** for this pilot: `customer.roles.manage`.

Live fixture proofs (S1/S2): Admin allow / Employee deny for both orgs.

---

## 5. Audit-denial design and gaps

### Requirement (locked)

D-C22-05: “Authorization-denial events must be audited.”

### What exists today

| Capability | Exists? |
| --- | --- |
| In-process auth audit sink (`AuthAuditService`) | **Yes** — no authz-deny category |
| Nest `AuditModule` writer for `audit_logs` | **No** (empty module) |
| Schema table `audit_logs` | **Yes** (Prisma + RLS) |
| Authz-deny category string | **No** |

### Recommended smallest safe implementation (for future S3 auth)

1. Extend `AuthAuditCategory` with e.g. `AUTHZ_DENIAL` (or `AUTHORIZATION_DENIED`).
2. On `PermissionsGuard` deny paths (insufficient permissions; optionally invalid metadata when under authz system), call `AuthAuditService.record` **before** throwing:
   - `organizationId`, `actorId` (userId), `sessionId` if present
   - `detail`: route + required mode/keys **without** tokens, passwords, full permission dumps, or PII beyond ids
   - `severity`: `MEDIUM` or `HIGH`
3. Wrap audit `record` in try/catch: **audit failure must never convert deny → allow** (log and rethrow original denial).
4. Prefer recording in the **guard** (denials never reach interceptors).

Correlation: use existing request id middleware (`x-request-id` / `requestId`) in `detail` or as structured field if extended — **recommend** including requestId in detail JSON string; expanding `AuthAuditEvent` shape is optional and should stay secret-free.

### Durable DB audit (`audit_logs`) — gap

If Product Owner requires **durable, queryable** denial records:

| Gap | Detail |
| --- | --- |
| No Nest service | `AuditModule` empty |
| RLS | Inserts need tenant GUC / trusted context on same transaction or approved writer role |
| Action vocabulary | `action` string not standardized for authz deny |
| Failure policy | Still must not allow on audit write failure |

**Do not invent** a new table/migration in S3 without explicit authorization. Report: **durable audit is a capability gap** relative to in-process logging.

### Platform / support

Do not use `platform_admin_audit_logs` for customer pilot denials.

---

## 6. Org A/B tenant-isolation test matrix

Use existing fixtures only. Prefer HTTP e2e where DPoP login is feasible; fixtures are **not login-ready** (`password_hash` NULL) — therefore:

- **Authz allow/deny for Admin/Employee:** can use `PermissionsGuard` + S1 harness (already proven) **plus** controller tests that mock/set `verifiedAuth` after guards, **or** authorize login-ready passwords in a separate fixture update (out of S3 unless PO expands scope).
- **Recommendation:** Nest HTTP tests inject verified auth via test module override / guard bypass only for handler isolation; keep **full guard chain** tests with harness-constructed `ExecutionContext` / lightweight request fixtures; document that end-to-end DPoP login against these four users is **blocked** until login-ready hashes are authorized.

| # | Case | Expected |
| --- | --- | --- |
| T1 | Org A Admin + `allOf [customer.roles.read]` | **200** + Org A roles only |
| T2 | Org A Employee | **403** `PERMISSION_DENIED` + authz-deny audit |
| T3 | Org B Admin | **200** + Org B roles only |
| T4 | Org B Employee | **403** + audit |
| T5 | Org A context must not return Org B role ids/names | Isolation pass |
| T6 | Org B context must not return Org A role ids/names | Isolation pass |
| T7 | Missing authentication | **401** `UNAUTHENTICATED` |
| T8 | Spoofed `X-Organization-Id` ≠ verified org | **403** (tenant mismatch) |
| T9 | Resolver / DB failure under guard | Fail closed (**503** / controlled error) — **not** 200 |
| T10 | Authorization denial produces audit event | `AUTHZ_DENIAL` (or chosen category) recorded |
| T11 | Audit sink throws | Response still **403**; request not allowed |
| T12 | No `customer.roles.manage` required | Employee with other customer keys still denied for pilot key |

Mapping note: Owner/Manager would also be authorized by catalogue; **not covered by current fixtures**.

---

## 7. DTO and API contract questions

### Existing decisions

- Route/method/key/mode/guards: **locked** (D-C22-05 + key acknowledgement + S2).
- Read-only; no assignment APIs (D-C22-07).

### Unresolved Product Owner / design choices

| Topic | Status | Recommendation (not invented as locked) |
| --- | --- | --- |
| Response body shape | **Unresolved** | Array of `{ id, name, description }` sorted by `name`; omit internal-only fields unless PO requires `created_at` |
| Expose “system/baseline” flag | **Unresolved** | Schema has **no** such column — do **not** invent; omit |
| Pagination | **Unresolved** | Not required for 7 baseline roles; recommend **no pagination** for pilot |
| Sorting | **Unresolved** | Recommend `name` ascending |
| Include permission keys per role | **Unresolved** | Prefer **no** for minimal pilot (roles list only); permissions already via future `/auth/me` (D-C22-04) |
| Error bodies | Largely established | Keep filter `{ success:false, error:{ code, message, requestId } }` |
| OpenAPI / DTO class | Not present | Add Nest DTO + Swagger on controller when implementing |
| HTTP e2e vs harness | Fixture login gap | See §6 — flag as condition |

---

## 8. Risks, dependencies, and rollback

### Dependencies

| Dependency | State |
| --- | --- |
| S1 resolver | Done |
| S2 guard/decorator | Done |
| Fixtures Org A/B Admin/Employee | Done |
| `DCMP_PRISMA_RUNTIME` + `dcmp_app` @ `dcmp_c2_rbac` | Configured for tests |
| Pilot key + mappings | Locked / verified |
| S3 PO implementation auth | **Pending** |

### Risks

| Risk | Mitigation |
| --- | --- |
| Attaching global APP_GUARD | Forbidden — local guards only |
| Audit write failure allowing access | try/catch around audit; always rethrow deny |
| Listing roles without tenant GUC | Mandatory `TenantTransactionService.run` |
| Expanding to role manage APIs | Excluded by D-C22-07 |
| Assuming Owner/Manager fixtures | Document absence; use Admin/Employee |
| Durable audit without Nest writer | Treat as gap; use AuthAudit unless PO authorizes DB writer |

### Rollback (after future S3 impl)

1. Remove `RolesController` / service wiring from `RolesModule`.
2. Leave S1/S2 intact.
3. Revert any `AuthAuditCategory` extension if desired.
4. No schema rollback expected for minimal path.

---

## 9. Explicit S3 implementation authorization boundary

This preflight **does not authorize** S3 coding.

When PO authorizes S3, recommended **in-scope**:

1. `RolesController` + `RolesService` for read-only `GET /roles`
2. Wire `@UseGuards(DpopBoundAuthGuard, PermissionsGuard)` + `@RequirePermissions({ mode: 'allOf', permissions: ['customer.roles.read'] })`
3. Org-scoped role list via `TenantTransactionService`
4. Authz-deny audit via extended `AuthAuditService` (smallest path) + guard-side emit
5. Focused unit/integration/HTTP tests per §6
6. DTO/OpenAPI for the agreed response shape

**Out of scope even after S3 approval (unless separately expanded):**

- Global `APP_GUARD` / route classification of unrelated controllers
- `/auth/me` enrichment (S4)
- Platform authz (S5)
- Role assignment/create/edit/delete
- `customer.roles.manage`
- SQL/Prisma migrations, grants, RLS, catalogue/mapping changes
- Fixture mutation / login-hash provisioning (unless separately authorized)
- AWS/KMS / Git (unless separately requested)

---

## Final verdict

### **READY WITH CONDITIONS**

Technically ready to seek Product Owner **S3 implementation authorization**, subject to confirming response DTO minimal fields, accepting in-process authz-deny audit (or separately authorizing durable `audit_logs` writing), and testing against existing Admin/Employee fixtures.

---

## Stop

Preflight complete. **Do not** implement `GET /roles` until separately and explicitly authorized.
