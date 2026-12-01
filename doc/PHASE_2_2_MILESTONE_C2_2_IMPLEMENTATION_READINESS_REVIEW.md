# Phase 2.2 Milestone C2.2 — Implementation Readiness Review

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Mode | **READ-ONLY** assessment |
| Milestone | C2.2 — RBAC Runtime Authorization |
| S0 status | **Complete** — D-C22-01…07 locked |
| Implementation | **Not performed / not authorized by this document** |
| **Readiness verdict** | **READY WITH CONDITIONS** |

---

## 1. Executive summary

C2.2-S0 is complete. All seven Product Owner decisions are locked and consistent. The NestJS customer authentication stack (DPoP-bound access tokens, live session checks, `TrustedTenant` → `TenantTransactionService` RLS GUC) is reusable. C2.1 catalogue and locked mappings provide an authoritative permission key for the approved pilot: **`customer.roles.read`**.

Runtime authorization is **not implemented**. `RolesModule` is empty; there is no `PermissionsGuard` / `@RequirePermissions`; `/auth/me` returns only `{ sub, orgId, sid }`; `AuthService.toAuthUser` hardcodes `permissions: []`; JWT access tokens still carry denormalized `users.roles` (must not be used for authorization); `AuthAuditService` has no authorization-denial category; platform principal authentication is absent (`isPlatformAdmin: false` hardcoded); support-session HTTP routes exist without Nest auth guards (service-level controls only).

**Verdict: READY WITH CONDITIONS** — design and governance are sufficient to seek Product Owner **implementation authorization** for staged S1→S6 work, subject to the conditions in §16. **This report does not authorize C2.2-S1.**

---

## 2. Governance decision verification

| Decision | Status | Constraint verified against source |
| --- | --- | --- |
| D-C22-01 | **LOCKED** | Explicit `allOf` / `anyOf`; missing mode fails closed |
| D-C22-02 | **LOCKED** | Strict default-deny; explicit public marking; no silent skip |
| D-C22-03 | **LOCKED** | No cross-request cache; PG per guarded request via `TenantTransactionService`; no JWT permission snapshots; request-local reuse OK |
| D-C22-04 | **LOCKED** | `/auth/me` = identity + org + `user_roles` + effective permission keys; no separate permissions endpoint; no AT permission arrays |
| D-C22-05 | **LOCKED** | Customer-only read-only `GET /roles`; `allOf`; denial audit; Org A/B; key must match C2.1 |
| D-C22-06 | **LOCKED** | Separate platform auth path; catalogues separate; fail closed until implemented; SSA preserved |
| D-C22-07 | **LOCKED** | No role assign/unassign/create/edit/delete; no mapping changes; consume `user_roles` |

Register status: **7 of 7 locked**; register explicitly states implementation is **not** authorized by decisions alone.

D1–D8 and D-C21B-01…17 / B1-A / IMPL remain authoritative and unchanged. C2.1b IMPL does **not** authorize C2.2.

**S0 decision records were inspected and not modified.**

---

## 3. Current source-code implementation inventory

Verified against live source under `apps/backend/src` and `packages/database` (not documentation alone).

### 3.1 Authentication module

| Item | Path | State | Reuse / gap |
| --- | --- | --- | --- |
| Module | `apps/backend/src/modules/auth/auth.module.ts` | Active | Wire resolver/guard providers; keep authn isolation |
| Service | `apps/backend/src/modules/auth/auth.service.ts` | Active | Reuse `authorizeProtectedResource`; **do not** authorize from AT `roles`; `toAuthUser.permissions: []` |
| Controller | `apps/backend/src/modules/auth/auth.controller.ts` | Active | `/auth/me` enrichment in S4 only |
| DPoP guard | `apps/backend/src/modules/auth/guards/dpop-bound-auth.guard.ts` | Authn only | Remains prerequisite before PermissionsGuard |
| Store | `persistence/postgres-auth.store.ts`, `auth-store.port.ts` | Reads `users.roles` for login DTO | **Not** authorization source (D3 / D-C22-03/04) |
| Audit | `apps/backend/src/modules/auth/audit/auth-audit.service.ts` | Categories: AUTH_SUCCESS/FAILURE, TOKEN_REUSE, DPOP_FAILURE, SESSION_REVOCATION, LOGOUT | **Missing** authz-deny category for D-C22-05 |
| Support | `support/support-session.controller.ts` (+ service) | HTTP routes under `/auth/support/*`; comment: TEST-ONLY signing keys; **no** `@UseGuards` | Classify outside customer pilot; do not weaken SSA |
| Tests | Extensive auth/DPoP/KMS/password-recovery integration suites | Strong authn regression base | Add authz suites separately |

### 3.2 Tenant / Prisma runtime

| Item | Path | State | Reuse / gap |
| --- | --- | --- | --- |
| `TenantTransactionService` | `database/tenant-context/tenant-transaction.service.ts` | Sets `app.current_organization_id` via `set_config(..., true)` in interactive tx | **Mandatory** for customer permission resolution (D-C22-03) |
| `TrustedTenant` / `VerifiedAuth` | `common/decorators/verified-auth.decorator.ts` | Builds trusted context from verified auth only | Reuse; spoof claims fail closed |
| `trustedTenantFromVerifiedAuth` | `database/tenant-context/trusted-tenant-from-auth.ts` | Header/body org cannot override | Reuse |
| `DatabaseModule` | `database/database.module.ts` | Exports Prisma + TenantTransaction | Only loaded when `DCMP_PRISMA_RUNTIME=true` (`app.module.ts`) |
| Isolation tests | `database/__tests__/b5-two-tenant.isolation.spec.ts`, `tenant-transaction.unit.spec.ts`, `prisma-runtime.integration.spec.ts` | Present | Pattern for Org A/B authz tests |

**Security note:** Permission resolution without `DCMP_PRISMA_RUNTIME=true` cannot use Prisma/RLS path. S1+ tests and runtime must enable Prisma against an allowlisted DB that contains C2.1 catalogues/mappings.

### 3.3 Roles / authorization

| Item | Path | State |
| --- | --- | --- |
| `RolesModule` | `modules/roles/roles.module.ts` | Empty placeholder (`controllers/providers/exports: []`) |
| PermissionsGuard | — | **Missing** |
| `@RequirePermissions` | — | **Missing** |
| `@Public` / route metadata | — | **Missing** (no Reflector public marker pattern in backend) |
| Permission resolver | — | **Missing** |
| Catalogue (TS) | `packages/shared-types/src/permissions.ts` | Complete; includes `CUSTOMER_ROLES_READ = 'customer.roles.read'` |

### 3.4 Prisma RBAC models (customer)

| Model | File | Notes |
| --- | --- | --- |
| `user_roles` | `packages/database/prisma/models/02_identity.prisma` | Authoritative assignment graph (D3 / D-C22-07) |
| `roles` | same | Org-scoped (`organization_id` NOT NULL) |
| `role_permissions` | same | Composite PK; RLS-noted |
| `permissions` | `01_platform.prisma` | Global customer catalogue keys |
| `users.roles` | `02_identity.prisma` | Denormalized `String[]` — **forbidden for authz** |

### 3.5 Platform RBAC models

| Model | File | Notes |
| --- | --- | --- |
| `platform_admins`, `platform_roles`, `platform_permissions`, `platform_role_permissions`, `platform_admin_role_assignments` | `01_platform.prisma` | Separate catalogue/graph |
| Nest platform auth | — | **Not implemented** |
| `PlatformAdminModule` | `modules/platform-admin/platform-admin.module.ts` | Empty placeholder |

### 3.6 Controllers present today

Only three controller files exist:

1. `AuthController` — `/auth/*`
2. `HealthController` — `/health`, `/health/live`, `/health/ready`
3. `SupportSessionController` — `/auth/support/*` (when Postgres auth path enabled)

All other domain modules are empty placeholders (organizations, users, roles, checklists, etc.).

---

## 4. Exact `GET /roles` permission-key verification

### Recommended key (verified, not invented)

| Check | Result |
| --- | --- |
| Exact key | **`customer.roles.read`** |
| TS catalogue | `Permission.CUSTOMER_ROLES_READ` in `packages/shared-types/src/permissions.ts` |
| Customer namespace | `customer.*` — correct |
| SQL catalogue seed | Present in `S17_rbac_catalogue_seed_and_permissions_select_grant.sql` (“View roles and permissions.”) |
| Final mapping lock | `doc/PHASE_2_2_MILESTONE_C2_1B_FINAL_MAPPING_LOCK.md` matrix row present |
| Deterministic inventory | `c21b_mapping_inventory.json` pairs for ORG_OWNER, ORG_ADMIN, ORG_MANAGER |
| Mapping changes required | **None** — key already locked |

### Baseline roles that receive `customer.roles.read`

| Role | Granted |
| --- | --- |
| ORG_OWNER | **Y** |
| ORG_ADMIN | **Y** |
| ORG_MANAGER | **Y** |
| ORG_SUPERVISOR | N |
| CHECKLIST_AUTHOR | N |
| EMPLOYEE | N |
| ORG_AUDITOR | N |

Companion write key `customer.roles.manage` exists but must **not** be used for the read-only pilot (D-C22-05 / D-C22-07).

### Product Owner acknowledgement (resolved)

| Aspect | Status |
| --- | --- |
| Technical verification | **Complete** (TS catalogue, S17 seed, final mapping lock, inventory; later live-verified on `dcmp_c2_rbac`) |
| Product Owner acknowledgement | **APPROVED / LOCKED** (2026-11-24) — exact pilot key **`customer.roles.read`** |
| Authority | D-C22-05 follow-on acknowledgement; `doc/PHASE_2_2_MILESTONE_C2_2_S1_PERMISSION_KEY_APPROVAL_REPORT.md` |
| Implementation authorized | **No** — key confirmation only |

Historical note: this readiness review originally recommended PO acknowledgement before S1/S3. That acknowledgement is now recorded. No catalogue or mapping change was proposed or performed.

---

## 5. Permission-resolution design (recommended; not implemented)

### Authority chain

```
TrustedTenantContext
  → TenantTransactionService.run(tenant, tx => …)
      → user_roles (org + user)
          → roles (same org)
              → role_permissions
                  → permissions.key
```

### Rules

1. Query **only** inside `TenantTransactionService` with verified tenant (D-C22-03).
2. Filter/join **customer** `permissions` only — never `platform_permissions`.
3. Do **not** read `users.roles` for authorization.
4. Empty `user_roles` → empty permission set → deny on guarded routes.
5. Union permissions across multiple assigned roles (set semantics).
6. No cross-request cache; optional request-scoped memoization only.
7. Disabled/deleted users and inactive sessions remain authn concerns (existing DPoP/session checks); assignment absence fails closed at authz.
8. Platform catalogue must not enter this resolver (D-C22-06).

### Recommended Prisma approach (illustrative)

Inside the tenant transaction, load assignments with nested includes **or** a single `$queryRaw` joining:

`user_roles → roles → role_permissions → permissions`

filtering `permissions.key` to customer keys (or relying on the customer catalogue table exclusivity of `permissions` vs `platform_permissions`). Prefer distinct keys; sort for deterministic tests.

Also expose `resolveAssignedRoleNames(...)` for D-C22-04 `/auth/me` roles from the same `user_roles` graph (role `name` values such as `ORG_ADMIN`), not from JWT/`users.roles`.

### Database impact

**No migration** if target DB already has C2.1a/C2.1b schema + seeds + org-scoped baseline mappings. Fixtures only on allowlisted validation/test DBs under separate apply authorization.

---

## 6. Strict default-deny route classification

### Inventory (current HTTP surface)

| Route | Method | Current protection | Provisional class | Notes |
| --- | --- | --- | --- | --- |
| `/auth/.well-known/jwks.json` | GET | None | **Public** (must mark `@Public`) | Token verification material |
| `/auth/login` | POST | None | **Public** | Authn entry |
| `/auth/refresh` | POST | None | **Public** (token-based) | DPoP + refresh; not permission-guarded |
| `/auth/logout` | POST | None | **Public** (token-based) | Revoke by refresh |
| `/auth/sessions/status` | POST | None | **Public** (token-based) | Status by refresh |
| `/auth/forgot-password` | POST | None | **Public** | Recovery |
| `/auth/reset-password` | POST | None | **Public** | Recovery |
| `/auth/me` | GET | `DpopBoundAuthGuard` | **Authn-only → enrich in S4** | Permissions returned; endpoint itself may remain authn-gated without `@RequirePermissions` **or** require a minimal self-read permission — **unresolved DTO/policy detail**; do not silently decide |
| `/auth/sessions/revoke` | POST | `DpopBoundAuthGuard` | **Authn-only (session self-service)** | Classify before any global APP_GUARD |
| `/health`, `/live`, `/ready` | GET | None | **Public** | Ops probes |
| `/auth/support/*` | POST | No Nest guard | **Outside customer authz; platform/SSA boundary** | Ambiguous for global default-deny; **must not** auto-classify as public customer routes; fail closed for customer DPoP misuse; separate from D-C22-05 pilot |
| `GET /roles` | — | **Does not exist** | **Customer protected (pilot)** | Create in S3 with `@RequirePermissions({ allOf: ['customer.roles.read'] })` |

Placeholder modules have **no routes** yet — reduces blast radius for early strict mode.

### Introducing strict default-deny safely

1. **Do not** register `PermissionsGuard` as global `APP_GUARD` in S2.
2. Apply guard **explicitly** on the pilot controller/route in S3.
3. Before any future global enablement: mark every public/authn bootstrap route `@Public` or equivalent; classify support routes under platform/SSA policy; classify `/auth/me` and session revoke intentionally.
4. Missing metadata on routes **under** the authorization system fails closed (D-C22-02).
5. Ambiguous routes remain unclassified — **do not** auto-mark public.

---

## 7. `/auth/me` contract assessment (D-C22-04)

| Aspect | Current | Required |
| --- | --- | --- |
| Response | `{ sub, orgId, sid }` | + `roles[]` from `user_roles`; + `permissions[]` effective keys |
| Guard | `DpopBoundAuthGuard` | Keep authn; resolve via tenant tx |
| DTO / OpenAPI | Inline return; route constant in `packages/api-contracts/src/routes.ts` (`AUTH.ME`) | Add response DTO / Swagger schema — **exact field names beyond illustrative JSON not fully locked** |
| Roles source | Not returned (JWT still has denormalized `users.roles`) | `user_roles` → `roles.name` |
| Permissions source | `permissions: []` in `toAuthUser` | PG resolution per D-C22-03 |
| AT claims | `roles` present; **no** permissions array | **Keep** no permission snapshots in AT |
| Size | Tiny | Full customer key set ≤ ~41 keys — acceptable; document sorting/determinism |
| Errors | Unauthenticated → existing AuthErrors | Keep 401 for authn failure; do not leak catalogue |
| Tests | Auth gateway covers me authn | Need contract + revocation visibility tests |
| Platform fields | `isPlatformAdmin: false` hardcoded in `toAuthUser` | Do **not** add platform fields (D-C22-04 / D-C22-06) |

### Unresolved DTO details (do not invent)

- Whether `roles` are enum names only vs richer objects.
- Stable sort order for `permissions`.
- Whether `/auth/me` itself requires a permission key vs authn-only.
- Error body shape for partial failures (prefer fail closed / 401/403 without leaking).

---

## 8. Platform authentication assessment (D-C22-06)

| Capability | State |
| --- | --- |
| Platform tables/catalogue | Present in Prisma |
| Platform Nest authentication | **Absent** |
| Platform guards / principal resolver | **Absent** |
| Cross-namespace isolation | Must be enforced in guard/resolver design |
| SSA | Support session flow exists; must remain mandatory for support-content access |
| Admin product | Explicitly out of scope |

### Can S5 follow the customer pilot?

**Yes, with fail-closed interim behavior:**

- S1–S4 implement **customer-only** resolution and the `GET /roles` pilot.
- Any request purporting to be a platform principal on the customer DPoP path must **deny**.
- Do not mount platform-permission checks on customer routes.
- Support routes remain outside the customer pilot and must not be treated as authorized platform authz completion.
- Full separate platform auth path + platform permission resolution is **S5**, still requiring stage-level PO authorization.
- C2.2 acceptance that includes platform allow/deny cases requires S5 before calling the milestone complete — S5 is not optional for full C2.2 closure, but it does **not** block starting S1 for the customer pilot.

---

## 9. Security and tenant-isolation assessment

| Risk | Mitigation | Negative tests |
| --- | --- | --- |
| Cross-tenant permission resolution | TrustedTenant + RLS GUC + org predicates | Org A token cannot read Org B roles/permissions |
| Cross-namespace evaluation | Separate resolvers/tables; guard principal-kind check | Customer never sees `platform.*`; platform never uses customer catalogue |
| GUC leak across pool | Existing `set_config(..., true)` + B4/B5 tests | GUC empty outside tx / next checkout |
| Revocation visibility | No cross-request cache (D-C22-03) | Remove `user_roles` → next guard/`me` denies/omits |
| DPoP + live session | Existing `authorizeProtectedResource` | Expired/revoked session → 401 before authz |
| Authz denial audit | Extend `AuthAuditService` | Deny emits event without secrets |
| Missing metadata / mode | Fail closed (D-C22-01/02) | Undecorated “protected” route denies; ambiguous mode denies |
| Principal confusion | Separate platform path (D-C22-06) | Customer AT cannot act as platform admin |
| SSA bypass | Platform perms alone insufficient | Content access without SSA denied |
| Log leakage | Existing redaction + audit strip | No tokens/passwords/permission dumps of secrets |
| JWT role trust | Ignore AT `roles` for authz | Tampered/stale AT roles do not grant access |

---

## 10. Recommended S1–S6 sequence

The proposed sequence matches source dependencies and is **retained**. Stage order is dependency-aware: resolver → guard → pilot → `/auth/me` → platform boundary → validation.

**Each stage requires separate Product Owner implementation authorization.** S0 completion does not authorize any stage.

### C2.2-S1 — Customer permission resolution service

| | |
| --- | --- |
| **Scope** | `resolveEffectivePermissions` + assigned role names via `user_roles` chain inside `TenantTransactionService` |
| **Files likely** | `modules/roles/**` (service + module wiring); possibly `common/authorization/permission-resolution.service.ts`; unit/PG tests under `modules/roles/__tests__` or `database/__tests__` |
| **Prereqs** | S0 locked; allowlisted DB with C2.1 catalogue+mappings+baseline roles; `DCMP_PRISMA_RUNTIME=true` for Nest Prisma path; PO S1 authorization |
| **Tests** | Empty assignments → []; Org A/B isolation; no `users.roles` usage; customer keys only; multi-role union |
| **Security** | TrustedTenant required; fail closed on missing tenant |
| **DB impact** | None (schema); fixtures only |
| **Rollback** | Remove service; no schema change |
| **Exclusions** | No HTTP guard; no `/auth/me`; no platform resolver; no mapping changes |
| **PO approval** | **Required before start** |

### C2.2-S2 — `@RequirePermissions` + `PermissionsGuard`

| | |
| --- | --- |
| **Scope** | Decorator with explicit `{ allOf }` / `{ anyOf }`; guard fail-closed; principal-kind customer path |
| **Files likely** | `common/authorization/require-permissions.decorator.ts`, `permissions.guard.ts`, module registration |
| **Prereqs** | S1 complete + PO S2 auth |
| **Tests** | allOf/anyOf; missing metadata deny; missing mode deny; unauthenticated vs 403 |
| **Security** | Re-resolve permissions each `canActivate` (D6 / D-C22-03) |
| **DB impact** | None |
| **Rollback** | Unregister guard |
| **Exclusions** | No global APP_GUARD; no pilot route yet |
| **PO approval** | **Required** |

### C2.2-S3 — `GET /roles` pilot + denial audit + Org A/B

| | |
| --- | --- |
| **Scope** | Customer-only read-only `GET /roles` on `RolesModule`; metadata `allOf: ['customer.roles.read']` (**PO key APPROVED / LOCKED**); authz-deny audit; isolation tests |
| **Files likely** | `roles.controller.ts`, `roles.service.ts`, `roles.module.ts`, `auth-audit.service.ts` (new category), HTTP tests |
| **Prereqs** | S2 + PO S3 auth + key acknowledgment |
| **Tests** | Allow Owner/Admin/Manager; deny Employee; Org A/B; audit on deny |
| **Security** | No writes; no platform; no global rollout |
| **DB impact** | Read-only queries |
| **Rollback** | Remove controller wiring |
| **Exclusions** | Role manage APIs; mapping changes; APP_GUARD global |
| **PO approval** | **Required** |

### C2.2-S4 — `/auth/me` enrichment

| | |
| --- | --- |
| **Scope** | Return identity, org, `user_roles` role names, effective permission keys; no AT permission arrays |
| **Files likely** | `auth.controller.ts`, DTOs, OpenAPI/`api-contracts` as needed, tests |
| **Prereqs** | S1 (+ preferably S2) + PO S4 auth |
| **Tests** | Contract; revocation reflected on next call; no permissions in JWT |
| **DB impact** | Read-only |
| **Rollback** | Revert me handler |
| **Exclusions** | Separate permissions endpoint; platform fields |
| **PO approval** | **Required** |

### C2.2-S5 — Platform boundary (minimal)

| | |
| --- | --- |
| **Scope** | Separate platform principal identification + platform permission resolution; fail-closed cross-namespace; SSA preserved; no admin product |
| **Files likely** | New platform auth/guard path; platform resolver; tests; **not** customer DPoP changes |
| **Prereqs** | Customer pilot stable; PO S5 auth; platform auth design specifics may need further PO detail beyond D-C22-06 boundary rules |
| **Tests** | Platform allow/deny; cross-namespace deny; SSA not bypassed |
| **DB impact** | Read platform tables; no grant/RLS weakening |
| **Rollback** | Disable platform path; remain fail-closed |
| **Exclusions** | Platform user-management UI; role-assignment APIs; admin product |
| **PO approval** | **Required** |

### C2.2-S6 — Validation / security acceptance report

| | |
| --- | --- |
| **Scope** | Execute matrix; regression; publish evidence report |
| **Prereqs** | S1–S5 as authorized; PO S6 auth |
| **Exclusions** | Do not auto-start C2.3 resource scope |
| **PO approval** | **Required** |

---

## 11. File-level implementation impact (expected)

| Area | Likely touchpoints |
| --- | --- |
| Roles / authz | `apps/backend/src/modules/roles/**`, `apps/backend/src/common/authorization/**` |
| Auth me / audit | `auth.controller.ts`, DTOs, `auth-audit.service.ts` |
| Module wiring | `roles.module.ts`, `auth.module.ts`, `app.module.ts` (only if needed for providers) |
| Shared types | Prefer existing `permissions.ts` enum; avoid catalogue edits |
| API contracts | `packages/api-contracts` route/DTO docs if present |
| Tests | New roles/authz specs; reuse database tenant isolation patterns |
| Prisma / SQL / mappings | **No schema/mapping changes** under D-C22-07 |
| Decision register / S0 records | **Do not modify** during implementation |

---

## 12. Test and acceptance matrix

| # | Scenario | Unit | Integration | PG/RLS | HTTP | Security | Regression |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Resolve permissions via `user_roles` chain | ✓ | ✓ | ✓ | | ✓ | |
| 2 | Empty assignments → empty set | ✓ | ✓ | ✓ | | ✓ | |
| 3 | Multi-role union | ✓ | ✓ | | | | |
| 4 | Role revocation visible next request | | ✓ | ✓ | ✓ | ✓ | |
| 5 | Invalid/cross-tenant assignment fail closed | ✓ | ✓ | ✓ | | ✓ | |
| 6 | `allOf` allow/deny | ✓ | | | ✓ | ✓ | |
| 7 | `anyOf` allow/deny | ✓ | | | ✓ | ✓ | |
| 8 | Missing metadata fail closed | ✓ | | | ✓ | ✓ | |
| 9 | Explicit public routes still work | | | | ✓ | | ✓ |
| 10 | Unauthorized customer `GET /roles` | | | | ✓ | ✓ | |
| 11 | Authorized Owner/Admin/Manager `GET /roles` | | | | ✓ | ✓ | |
| 12 | Org A/B isolation | | ✓ | ✓ | ✓ | ✓ | |
| 13 | Tenant GUC non-leak | | ✓ | ✓ | | ✓ | ✓ |
| 14 | Authz-denial audit | ✓ | | | ✓ | ✓ | |
| 15 | `/auth/me` roles+permissions correctness | | ✓ | ✓ | ✓ | ✓ | |
| 16 | No permission snapshots in JWT | ✓ | ✓ | | ✓ | ✓ | |
| 17 | No cross-request permission cache | ✓ | ✓ | | ✓ | ✓ | |
| 18 | Platform/customer namespace separation | ✓ | ✓ | | ✓ | ✓ | |
| 19 | Platform fail-closed until S5 complete | ✓ | | | ✓ | ✓ | |
| 20 | SSA preservation | | ✓ | | ✓ | ✓ | |
| 21 | Authn + password-recovery regression | | ✓ | | ✓ | | ✓ |
| 22 | Health probes remain public | | | | ✓ | | ✓ |

---

## 13. Database and infrastructure impact

| Item | Impact |
| --- | --- |
| Migrations | **None** expected for C2.2 runtime |
| Catalogue / mappings | **No changes** (D-C22-07) |
| Privileges / RLS / BYPASSRLS | **No changes**; preserve B1-A |
| Target DB | Must already contain C2.1a/C2.1b artefacts on allowlisted validation/test DB (e.g. `dcmp_c2_rbac` or equivalent under separate apply auth) |
| Nest Prisma | Requires `DCMP_PRISMA_RUNTIME=true` + `DATABASE_URL` as `dcmp_app` (per `app.module.ts` / `.env.example`) |
| AWS/KMS | No new requirements for customer pilot; existing AT signing unchanged |
| Production DB | **Out of scope** unless separately authorized |

---

## 14. Rollback strategy

| Stage | Rollback |
| --- | --- |
| S1 | Delete/disable resolver service; no schema cleanup needed |
| S2 | Unregister guard; routes revert to prior authn-only behavior |
| S3 | Remove `GET /roles` controller; audit category can remain inert |
| S4 | Restore `/auth/me` to `{ sub, orgId, sid }` |
| S5 | Disable platform path; remain fail-closed |
| S6 | Documentation only |

No irreversible DB writes are part of the C2.2 design under locked decisions.

---

## 15. Outstanding risks and unresolved questions

1. **Implementation DB readiness:** C2.1b was proven on isolated validation DB. Nest/Prisma runtime DB for S1 tests must be confirmed to contain catalogues, baseline roles, and mappings before coding.
2. **Pilot key PO acknowledgment:** **Resolved** — `customer.roles.read` APPROVED / LOCKED (2026-11-24); key-only; does not authorize implementation.
3. **`/auth/me` permission requirement:** Whether the me endpoint itself needs `@RequirePermissions` remains unresolved.
4. **Support-session routes:** Present without Nest guards; classification vs platform fail-closed needs care before any global APP_GUARD.
5. **JWT still carries `users.roles`:** Acceptable only if ignored for authz; long-term cleanup is out of C2.2 unless PO expands scope.
6. **S5 platform auth specifics:** D-C22-06 locks the boundary; concrete login/credential mechanism may need additional PO detail during S5 authorization.
7. **Response DTO finalization:** Illustrative JSON is not a full OpenAPI contract.
8. **Working tree:** Assessment assumes dirty/untracked files (esp. `packages/database/`) must remain preserved; implementers must not discard them.

---

## 16. Readiness verdict

### **READY WITH CONDITIONS**

**Evidence supporting readiness**

- S0 complete: D-C22-01…07 locked and consistent.
- Authn, TrustedTenant, TenantTransaction, Prisma models, and C2.1 catalogue/mappings exist and align with decisions.
- Exact pilot permission key **`customer.roles.read`** verified in TS catalogue, S17 seed, final mapping lock, and inventory — **no mapping change required**.
- Current HTTP surface is small; pilot can be introduced without mass route breakage if guard is not globalized prematurely.
- Staged S1–S6 sequence is dependency-sound.

**Conditions (must be satisfied for implementation authorization / execution)**

1. Separate explicit Product Owner authorization for **each** stage (starting with S1).
2. Confirm / configure Nest Prisma runtime to an allowlisted isolated DB (recommended `dcmp_c2_rbac`) as **`dcmp_app`**.
3. Enable Prisma runtime (`DCMP_PRISMA_RUNTIME=true`) for resolver/guard integration work.
4. ~~Acknowledge `customer.roles.read` as the `GET /roles` metadata key~~ — **RESOLVED** (APPROVED / LOCKED 2026-11-24; key-only).
5. Separately authorize and provision Org A/B **users** and **`user_roles`** fixtures (orgs/roles/mappings already present on `dcmp_c2_rbac`).
6. Do **not** enable global `APP_GUARD` until public/authn/support routes are explicitly classified.
7. Extend audit sink for authorization denials before/with S3.
8. Keep platform path fail-closed until S5 is separately authorized and validated.
9. No catalogue, mapping, RLS, grant, AWS, or production DB changes under C2.2 without new authorization.
10. Preserve dirty/untracked working tree (especially `packages/database/`).

**Not NOT READY** because no hard governance or missing source-of-truth blocker prevents PO from authorizing S1 once remaining conditions are accepted.

**Not unconditional READY FOR IMPLEMENTATION AUTHORIZATION** solely because Nest Prisma runtime configuration, user/`user_roles` fixtures, and staged PO implementation approvals remain mandatory gates. The pilot permission-key blocker is **resolved**.

---

## 17. Explicit authorization boundary

| Statement | Status |
| --- | --- |
| C2.2-S0 complete | Yes |
| This readiness review authorizes C2.2-S1 | **No** |
| S0 locks authorize runtime implementation | **No** |
| Application/DB/Git/AWS changes in this task | **None** |
| Next action | Product Owner review → optional explicit S1 implementation authorization |

**Recommended first implementation stage (when authorized): C2.2-S1 — customer permission resolution service.**

---

## Stop

Readiness review complete. No runtime implementation started. Await Product Owner review.
