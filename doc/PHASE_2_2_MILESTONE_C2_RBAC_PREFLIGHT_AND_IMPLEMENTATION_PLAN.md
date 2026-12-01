# Phase 2.2 Milestone C2 — RBAC Preflight and Implementation Plan

| Field | Value |
| --- | --- |
| Date | 2026-11-23 |
| Nature | Preflight assessment + **C2.0 decisions lock** (catalogue alignment authorized separately) |
| Upstream | C1.1 COMPLETE (`doc/PHASE_2_2_MILESTONE_C1_1_S16_APPLICATION_AND_VALIDATION_REPORT.md`) |
| Official roadmap | Master Plan §7.3 — Identity, authorization and tenant isolation |
| Workstream label | **C2** (internal Phase 2.2 Milestone C residual: RBAC) |
| PO decisions | **D1–D8 APPROVED** — `doc/PHASE_2_2_MILESTONE_C2_PRODUCT_OWNER_DECISIONS.md` |
| Currently authorized stage | **C2.0 only** (decisions + TypeScript catalogue alignment) |
| C2.1+ | **Not authorized** — database create/migrate/grants and runtime RBAC require separate PO approval |
| Recommendation | **READY WITH PRODUCT-OWNER DECISIONS** → decisions locked; await C2.1 authorization |

---

## 1. Executive summary

C1.1 delivered secure password recovery. The remaining Master Plan §7.3 blocking authorization work is **application RBAC enforcement** (audit ID **MP-P2-04**) plus a **minimal platform-vs-customer authorization boundary** (MP-P2-01). Schema tables, RLS on org-scoped role tables, TypeScript role/permission enums, TrustedTenant + `dcmp_app` RLS foundations (B1–B5), and authentication (login/refresh/logout/me/recovery) are in place. Nest **does not** enforce permissions: `RolesModule` / `UsersModule` / `OrganizationsModule` / `PlatformAdminModule` / `AuditModule` are empty placeholders; there is no `PermissionsGuard`, no role-assignment API, no production catalogue seed, and `AuthService.toAuthUser` hardcodes `permissions: []` and `isPlatformAdmin: false`.

**Update (C2.0):** D1–D8 are now **approved** and recorded in `doc/PHASE_2_2_MILESTONE_C2_PRODUCT_OWNER_DECISIONS.md`. TypeScript catalogue alignment to Matrix §7 / Appendix A is the only coding stage currently authorized. **C2.1 is not authorized.** Database creation, migration application, and grants require separate approval. Later C2 stages (guards, seeds, role APIs, `/auth/me` permissions, proof route) remain pending.

This assessment did **not** invent new official phases. C2 remains an internal workstream under Master Plan Phase 2. Phase 3 organization/platform admin product features stay out of scope except where a thin authenticated route is required for MP-P2-08 (Milestone D).

---

## 2. Official Phase 2 RBAC requirements

### 2.1 Source of truth

Extracted from `docs/DCMP_AI_Implementation_Master_Plan_v1.0.docx` §7.3 (*Identity, authorization and tenant isolation*):

1. Implement platform identities separately from customer user membership, or enforce an equally strong distinct authorization boundary.
2. Implement login, refresh rotation, logout/revocation, forgot/reset password and `/auth/me`.
3. Implement organization membership and active-tenant selection **if** multi-organization membership is supported.
4. Implement **permission catalogue, role assignment, guards and resource-level authorization policy helpers**.
5. Implement TenantContext and tenant-aware Prisma repository/service patterns.
6. Add `organization_id` to tenant-owned tables; composite unique/FK; RLS SQL migrations.
7. Use a non-owner runtime DB role and transaction-local tenant setting; validate pool behavior.
8. **Acceptance:** Tenant A/B authenticate; neither can read/mutate/attach/infer the other's resources through API, nested relations, or ID manipulation.

Master Plan §8 also requires: seed system permissions and platform roles; seed sample tenant data only in non-production.

Master Plan agent rules (binding for C2): never trust client `organizationId`; enforce permissions server-side; UI hiding is not security; TenantContext required for tenant-owned services.

### 2.2 Supporting authority (not substitutes for §7.3)

| Document | Role |
| --- | --- |
| `docs/DCMP_User_Roles_and_Permissions_Matrix_v1.0.docx` | Official role catalogue, permission keys, scope model, test IDs RBAC-M01–M15 |
| `docs/DCMP_Security_and_Tenant_Isolation_Design_v1.0.docx` | Tenant/auth principles |
| ADR-031 | RLS **+** application authorization (accepted) |
| ADR-032 / 033 / 034 | BFF cookies; Prisma + raw SQL; staged SQL authoritative |
| `doc/PHASE_2_2_READINESS_AND_IMPLEMENTATION_PLAN.md` | Milestone C = authz surface; D = two-tenant HTTP proof |
| `doc/PHASE_2_CLOSURE_READINESS_AUDIT.md` | MP-P2-* traceability (stale on password recovery — now Complete via C1/C1.1) |

### 2.3 Status of §7.3 items entering C2

| ID | Requirement | Status entering C2 |
| --- | --- | --- |
| MP-P2-01 | Platform vs customer authz boundary | **Partial** — schema + SSA path; runtime product boundary incomplete |
| MP-P2-02a–c,e | Login / refresh / logout / me | **Implemented and verified** (prior auth suites) |
| MP-P2-02d | Forgot / reset password | **Implemented and verified** (C1 + C1.1) |
| MP-P2-03 | Membership / active tenant | **Partial** — login-bound org; no mid-session switch (accepted Phase 2 posture pending formal PO confirmation) |
| MP-P2-04 | Catalogue + assignment + guards + policies | **Partial (tables/enums only)** — **C2 primary** |
| MP-P2-05–07 | TenantContext / RLS / `dcmp_app` | **Foundation complete** (B1–B5) |
| MP-P2-08 | Two-tenant API acceptance | **Partial** — B5 DB path; HTTP product e2e → Milestone D |

---

## 3. Current implementation inventory

Status legend used below:

- **Implemented and verified** — code path exists and tests have exercised it
- **Implemented but not verified** — code path exists; no dedicated suite for this concern
- **Partially implemented** — tables/types/stubs without enforcement
- **Missing** — required for MP-P2-04 / matrix enforcement and not present
- **Proposed** — improvement beyond strict Phase 2 minimum (called out separately)

| Area | Status | Evidence |
| --- | --- | --- |
| Org RBAC tables (`roles`, `permissions`, `role_permissions`, `user_roles`) | Partially implemented | S01 + Prisma `01_platform.prisma` / `02_identity.prisma` |
| Platform RBAC tables (`platform_*`) | Partially implemented | S01 + Prisma; no Nest product APIs |
| TS role/permission enums | Partially implemented | `packages/shared-types/src/permissions.ts` — **keys diverge from official matrix** |
| Production catalogue seed | Missing | No seed under `packages/database/`; only test seed `seed_tenant_pairs.sql` |
| Nest `PermissionsGuard` / `@RequirePermission` | Missing | Repo-wide absence |
| Role assignment APIs | Missing | OpenAPI `/roles`, `/users` declared; Nest modules empty |
| Resource-level policy helpers / scope evaluator | Missing | Matrix §6 required; not in backend |
| DPoP auth guard | Implemented and verified | `dpop-bound-auth.guard.ts` |
| TrustedTenant from verified auth | Implemented and verified | `trusted-tenant-from-auth.ts` + unit/B5 tests |
| Tenant GUC + Prisma runtime | Implemented and verified | B4/B5 |
| Auth emits permissions into AT / `/me` | Missing | `permissions: []`, roles from denormalized `users.roles` |
| Authz denial audit | Missing | `AuthAuditService` covers AUTH_*/DPOP_* only |
| Platform admin Nest module | Missing (placeholder) | `platform-admin.module.ts` empty |
| Support SSA path | Partially implemented | Auth support controllers; grant-bound DB path (Phase 2.1.19) — not product RBAC |
| C2 milestone work | Missing | Explicitly “not started” in C1 reports |

---

## 4. Database and Prisma assessment

### 4.1 Models (present)

**Customer / org authorization**

| Model | Scope | Notes |
| --- | --- | --- |
| `permissions` | Global catalogue | `key` unique; **no** `organization_id` |
| `roles` | Org-scoped | Unique `(organization_id, name)` |
| `role_permissions` | Org-scoped junction | `(role_id, permission_id)` + `organization_id` |
| `user_roles` | Org-scoped junction | Unique `(organization_id, user_id, role_id)` — **supports multiple roles per user** |
| `users.roles` | Denormalized `String[]` | Default `["inspector"]` — **parallel** to `user_roles` |
| `user_organizational_assignments` | Location/dept/team | Scope substrate — not RBAC roles |

**Platform authorization**

| Model | Notes |
| --- | --- |
| `platform_admins` | Separate identity from `users` |
| `platform_roles` / `platform_permissions` | Separate catalogues |
| `platform_role_permissions` / `platform_admin_role_assignments` | Assignments |
| `platform_admin_audit_logs` | Platform audit |

**Membership model:** No separate `memberships` table. Membership is implied by `users.organization_id` (single-org binding per user row). Same email may exist per org (historical unique constraint pattern). Mid-session org switching is **not** required for Phase 2 (accepted posture).

### 4.2 Migrations S00–S16 (RBAC relevance)

| Stage | RBAC relevance |
| --- | --- |
| S00 | PG roles (`dcmp_app`, `dcmp_platform_admin`, …) — not app RBAC |
| S01 | Creates all app RBAC + platform RBAC tables |
| S08 | FORCE RLS on `roles`, `role_permissions`, `user_roles`; not on global `permissions` / `platform_*` |
| S09 | `dcmp_app` DML on org role tables; **`permissions` + all `platform_*` granted to `dcmp_platform_admin` only** |
| S10 | Catalog asserts RBAC tables exist |
| S11–S14 | Security/SSA/Prisma compat — peripheral |
| S15–S16 | Password recovery — **not** C2 |

### 4.3 Grants gap (blocking for runtime catalogue reads)

B3 report (`PHASE_2_2_MILESTONE_B3_RUNTIME_ROLE_REPORT.md`): `dcmp_app` has **no SELECT** on `public.permissions`. Org `roles` / `role_permissions` / `user_roles` are readable under tenant RLS, but resolving permission **keys** via join to `permissions` will fail at the database unless:

- PO authorizes a least-privilege migration (e.g. future **S17** `GRANT SELECT ON public.permissions TO dcmp_app`), or
- A SECURITY DEFINER helper returns keys without table SELECT, or
- Application embeds the catalogue in code only (DB rows become decorative — **not recommended** given Master Plan seed requirement).

Platform catalogues correctly remain off `dcmp_app`.

### 4.4 Seeds

| Location | Content |
| --- | --- |
| `infrastructure/database-validation/tests/phase-2.1.19/seed_tenant_pairs.sql` | Test-only fake `perm.a` / `ROLE-A` |
| Matrix Appendix A | Recommended baseline role codes — **not applied** |
| `packages/database` | **No** production seed |

### 4.5 Platform vs org separation in schema

**Clear and correct at the data model:** platform identities and permissions are separate tables from customer `users` / `roles` / `permissions`. Customer custom roles cannot structurally reference `platform_permissions` today (separate tables). Enforcement that customer admins cannot obtain platform permissions must still be implemented in Nest + seed rules (matrix §11).

### 4.6 Dual role representation (risk)

| Mechanism | Used by |
| --- | --- |
| `users.roles TEXT[]` | Login helpers (`lookup_user_for_login`), JWT `roles`, `toAuthUser` |
| `user_roles` → `roles` → `role_permissions` → `permissions` | Intended RBAC model; **unused by AuthService** |

Until C2 chooses a single authoritative path, permission checks and tokens can diverge.

### 4.7 Prisma enums

None. Keys live in TypeScript. Acceptable if synchronized with seeded SQL rows and OpenAPI.

---

## 5. Backend authorization assessment

### 5.1 Authentication (implemented and verified)

- `DpopBoundAuthGuard` — AT + DPoP + session check
- Access/refresh crypto, rotation, revocation
- Password recovery (C1/C1.1)
- Login requires `organizationId`; client org cannot escalate into another tenant

### 5.2 Tenant context (implemented and verified)

- `VerifiedAuthContext` from server-side session/token only
- `TenantMiddleware` records client claims for logging — **must not authorize**
- `trustedTenantFromVerifiedAuth` fail-closed on spoofed org
- `TenantTransactionService` sets transaction-local GUC

### 5.3 Authorization (missing / partial)

| Component | Status | Path |
| --- | --- | --- |
| `PermissionsGuard` | Missing | — |
| Role guard | Missing | — |
| `@RequirePermission` / similar | Missing | — |
| Permission resolution service (user → keys) | Missing | — |
| Scope evaluator (location/dept/team/own) | Missing | Matrix §6 |
| Delegation ceiling (cannot grant above self) | Missing | Matrix §11 |
| Platform principal guard | Missing | Empty `PlatformAdminModule` |
| Authz denial audit category | Missing | Auth audit only |
| Background-job authz context | Missing | Matrix / ADR-031 §3.6 — defer full jobs to later; document for C2 |

### 5.4 Token / identity claims (unsafe for RBAC as-is)

`AuthService.toAuthUser`:

- `isPlatformAdmin: false` always
- `permissions: []` always
- `roles` from denormalized `users.roles`, not `user_roles`

JWT carries `roles` but **not** a verified permission set. Even if roles were accurate, comparing role **names** in controllers would violate matrix §9 (“avoid scattered role-name comparisons”).

### 5.5 Placeholder modules (do not mistake for coverage)

Registered in `app.module.ts` with empty controllers/providers: Organizations, Users, Roles, Licensing, Checklists, Inspections, Assignments, Evidence, Notifications, Audit, PlatformAdmin.

---

## 6. Platform versus customer authorization boundary

### 6.1 Required distinction (Master Plan + matrix)

| Boundary | Principals | Data |
| --- | --- | --- |
| **Platform** | Super Admin, Operations Admin, Support Agent, Auditor (matrix) | Platform metadata, licenses, releases, diagnostics; **no routine** inspection answers/evidence |
| **Customer** | Owner, Admin, Manager, Supervisor, Author, Inspector, Auditor | Own organization only |

### 6.2 Current state

| Control | Status |
| --- | --- |
| Separate SQL identities (`platform_admins` vs `users`) | Implemented (schema) |
| Separate permission tables | Implemented (schema) |
| Nest refuses customer token on `/admin/*` | Missing (no `/admin` controllers) |
| Nest refuses platform elevation via customer JWT claims | Partial — `isPlatformAdmin` hardcoded false (fail-closed accidental), but no real platform login path in Nest product APIs |
| Support content access only via SSA grant | Partially implemented (support gateway); must stay grant-bound |
| Customer admin cannot assign `platform.*` | Missing (no assignment API yet — must be designed fail-closed) |

### 6.3 Support personnel vs customer business data

Official rule (Master Plan § operations + matrix): support sees technical diagnostics by default; customer inspection content requires **customer-approved, scoped, time-limited** grant. C2 must **not** weaken SSA. Platform RBAC for support tickets can be stubbed; exceptional content access remains existing SSA design.

### 6.4 Recommended C2 boundary (minimal)

1. Introduce explicit principal kinds: `customer_user` vs `platform_admin` in authorization context.
2. Customer permission guard never consults `platform_*` tables.
3. Platform guard never uses customer `user_roles`.
4. Deny by default if principal kind mismatches route class.
5. Do **not** implement full platform admin UX in C2 (Phase 3 / Milestone E) — only fail-closed separation + optional read of own platform permission keys if a thin admin health route is added.

---

## 7. Permission catalogue

### 7.1 Official catalogue (authoritative for product)

Source: `docs/DCMP_User_Roles_and_Permissions_Matrix_v1.0.docx` §7 — keys use **dot** namespaces (`platform.organizations.create`, `customer.roles.manage`, …).

Role catalogue (matrix §2) includes **Platform Auditor** and **Checklist Author**, which are **absent** from `packages/shared-types/src/permissions.ts` enums.

### 7.2 TypeScript catalogue (C2.0 aligned)

`packages/shared-types/src/permissions.ts` now uses Matrix §7 **dot** keys and Appendix A role codes (65 permissions, 11 baseline roles including Platform Auditor and Checklist Author). Deterministic unit tests lock the catalogue.

**Status:** Catalogue constants **aligned** (C2.0). DB seed, grants, and Nest enforcement remain **missing** (C2.1+).

### 7.3 Mapping table (selected — full official list is in the matrix)

| Official key (matrix) | Scope | In `shared-types` today? | DB seeded? | Enforced? |
| --- | --- | --- | --- | --- |
| `platform.organizations.create` | Platform | No (approx `PLATFORM_MANAGE_TENANTS`) | No | No |
| `platform.support.access.request` | Platform | Approx `PLATFORM_REQUEST_SUPPORT_ACCESS` | No | SSA partial |
| `platform.audit.read` | Platform | No | No | No |
| `customer.settings.update` | Org | Approx `ORG_SETTINGS_UPDATE` | No | No |
| `customer.users.invite` | Org | Approx `ORG_USERS_MANAGE` | No | No |
| `customer.roles.manage` | Org | Approx `ORG_ROLES_MANAGE` | No | No |
| `customer.locations.manage` | Org | Approx `ORG_LOCATIONS_MANAGE` | No | No |
| `customer.checklists.*` | Org | Partial colon variants | No | No |
| `customer.assignments.*` | Org | Partial | No | No |
| `customer.inspections.*` | Org | Partial | No | No |
| `customer.inspection.evidence.*` | Org | Partial | No | No |
| `customer.issues.*` | Org | Partial | No | No |
| `customer.reports.*` / `customer.audit.*` | Org | Partial | No | No |

### 7.4 Proposed improvement (separate from official set)

Do **not** invent new product permissions in C2. Align TS + DB seed to the **official matrix**. Any extra diagnostic keys for engineering (e.g. `customer.rbac.self.read` for `/auth/me` permission dump) should be marked **proposed** and require PO approval.

### 7.5 Baseline role bundles

Use matrix §10 + Appendix A as seed templates for:

- Platform: `PLATFORM_SUPER_ADMIN`, `PLATFORM_OPS_ADMIN`, `PLATFORM_SUPPORT`, `PLATFORM_AUDITOR`
- Customer system roles per org: Owner, Admin, Manager, Supervisor, Author, Inspector, Auditor

Custom org roles: allowed later within `customer.*` only (matrix §11) — C2 should enforce the ceiling even if custom-role CRUD is deferred to Phase 3.

---

## 8. Endpoint-to-permission mapping

### 8.1 Implemented Nest routes today

| Endpoint | Authn | Membership | Org permission | Platform permission | Extra checks |
| --- | --- | --- | --- | --- | --- |
| `GET /health` | None | — | — | — | Public probe |
| `GET /.well-known/jwks.json` | None | — | — | — | Public keys |
| `POST /auth/login` | None | Validated in service | — | — | Org lookup; password |
| `POST /auth/refresh` | Refresh+DPoP | Session org | — | — | Rotation / reuse |
| `POST /auth/logout` | Token | Session | — | — | Revoke |
| `GET /auth/me` | DPoP guard | Session org | Authn only (OK) | — | Return claims; **should eventually include resolved permissions** |
| `POST /auth/sessions/revoke` | DPoP | Session org match | Authn + ownership | — | Body org/session must match verified auth |
| `POST /auth/sessions/status` | Refresh-like | — | — | — | Status only |
| `POST /auth/forgot-password` | None | Lookup | — | — | Rate limit; no authz grant |
| `POST /auth/reset-password` | Token | Bound org/user | — | — | Single-use |
| `POST /auth/support/*` | Support gateway | SSA | — | Support/platform path | Grant-bound; **not** customer RBAC |

### 8.2 Contract routes without Nest implementation (Phase 3+ product, C2 may stub thin proof)

Permissions below are **planned mappings** from the official matrix — not enforced today.

| Contract route | Suggested permission(s) | Notes |
| --- | --- | --- |
| `GET /organizations/current` | `customer.settings.read` (or dashboard read) | Authn + org membership |
| `PATCH/PUT branding/settings` | `customer.settings.update` | |
| `CRUD /locations`, `/departments` | `customer.locations.manage` / `customer.departments.manage` | Scope-aware for Manager |
| `GET/POST /users` | `customer.users.read` / `invite` | |
| `GET/PATCH /users/{id}` | `customer.users.read` / `update` | |
| `GET /roles` | `customer.roles.read` | |
| Role mutate (if added) | `customer.roles.manage` | Delegation ceiling |
| Checklist routes | `customer.checklists.*` | Phase 4+ product; map for completeness |
| Assignment routes | `customer.assignments.*` | |
| Inspection routes | `customer.inspections.*` + evidence/issue keys | Ownership/SoD rules |
| Sync routes | Authn + per-entity checks | |
| License activate/status | Authn + `customer.license.read` where applicable | |
| `GET/POST /admin/tenants` | `platform.organizations.*` | Platform principal only |
| ` /admin/licenses` | `platform.licenses.*` | |
| ` /admin/support/*` | `platform.support.*` | Distinct from SSA low-level gateway |

### 8.3 C2-minimum API surface (recommended)

To satisfy MP-P2-04 without starting Phase 3 wholesale:

1. **Internal services + guards** (no UI).
2. **Role/permission read + assignment APIs** under `/roles` and user-role binding (or `/users/{id}/roles`) gated by `customer.roles.manage` / `customer.users.update`.
3. **`GET /auth/me` enrichment** — return effective permission keys for the authenticated org (authn-only endpoint, data derived server-side).
4. **One thin tenant-owned proof route** (e.g. `GET /locations` read) with permission + TrustedTenant + RLS — supports Milestone D / MP-P2-08, not full admin UX.

Defer full checklist/inspection/admin CRUD to later official phases.

---

## 9. Security gap analysis

| # | Requirement | Assessment |
| --- | --- | --- |
| 1 | Deny by default | **Gap** — no permission guard; unprotected product modules empty (safe by absence, not by policy) |
| 2 | Explicit permission checks | **Gap** |
| 3 | Tenant-scoped role assignments | **Schema yes / runtime no** |
| 4 | No cross-org permission inheritance | **Schema supports; untested at API** |
| 5 | No privilege via client IDs | **Authn path good**; must preserve on new APIs |
| 6 | Platform / customer separation | **Schema yes / Nest incomplete** |
| 7 | Server-side authz every sensitive op | **Gap** for future routes |
| 8 | RLS defense-in-depth | **Verified** for tenant tables (B5); keep independent |
| 9 | Authz changes auditable | **Gap** |
| 10 | Revocation policy | Matrix: **next authorized request**; AT may remain until expiry — **PO confirm TTL interaction** |
| 11 | Background jobs trusted context | **Gap** (document; implement when jobs land) |
| 12 | No frontend-only authz | **N/A** (no RBAC UI yet) — keep rule |

### Additional risks

1. **Permission key dual taxonomy** — shipping both colon and dot keys will break clients and seeds.
2. **`users.roles` vs `user_roles`** — silent privilege drift.
3. **`dcmp_app` cannot SELECT `permissions`** — enforcement joins fail-closed at DB (good) but blocks legitimate resolution until grant/helper approved.
4. **Empty modules registered** — future contributors may add controllers without guards.
5. **Support controller without Nest guards** — relies on internal gateway checks; C2 must not expose it as a customer RBAC pattern.
6. **JWT role claims stale** — prefer DB (or short-lived permission snapshot) revalidation on sensitive mutations.

---

## 10. C2 acceptance test plan

Use **isolated fixtures** only (new DB or dedicated allowlisted DB). Do **not** modify `dcmp_validation`, `dcmp_full_schema_b2`, `dcmp_full_schema_validation`, `dcmp_b5_tenant_isolation`, or `dcmp_c11_password_recovery` unless separately PO-authorized.

### 10.1 Unit

- Permission resolver aggregates multiple roles.
- Deny when permission missing.
- Delegation ceiling rejects grant of unheld permission.
- TrustedTenant spoof still fail-closed.
- Platform principal rejected by customer guard and vice versa.

### 10.2 Integration / HTTP (matrix-aligned)

| ID | Scenario | Expected |
| --- | --- | --- |
| RBAC-M01 | Employee hits user-management API | 403 |
| RBAC-M03 | Customer admin hits platform license API | 403 |
| RBAC-M07 | Body/header `organization_id` for other org | Ignored / denied; no cross-tenant data |
| RBAC-C2-01 | Unauthenticated protected route | 401 |
| RBAC-C2-02 | Authenticated without permission | 403 |
| RBAC-C2-03 | Authenticated with permission | 200/2xx |
| RBAC-C2-04 | Org A user → Org B resource id | Denied / empty (RLS + app) |
| RBAC-C2-05 | Multiple roles → union of permissions | Allow if any role grants |
| RBAC-C2-06 | Remove role / permission; next request | Denied (per revocation policy) |
| RBAC-C2-07 | Inactive / deleted user | Denied |
| RBAC-C2-08 | Assign role outside caller ceiling | 403 + audit |
| RBAC-C2-09 | Controlled RLS bypass test (app filter omitted in test harness) | DB still blocks cross-tenant |
| RBAC-C2-10 | Authz denial writes audit/security event | Event present |

Defer full RBAC-M02/M05/M06/M08/M15 scope/SoD/export cases to domain milestones when those APIs exist; keep them on the roadmap.

### 10.3 Regression (must remain green)

- `test:auth:memory`, password-recovery suites, `test:auth:kms-unit`
- `test:database:unit`, `test:database:integration`
- Backend typecheck / build / lint / Prisma validate

Do **not** run protected `dcmp_validation` suite or apply C2 migrations to protected DBs without PO auth.

---

## 11. Proposed implementation stages

Each stage is independently reviewable. **Do not start until PO decisions (§12) are resolved.**

### Stage C2.0 — Decisions lock + catalogue alignment (docs/types only) — **AUTHORIZED**

| | |
| --- | --- |
| **Objective** | Freeze canonical permission keys and role codes to the official matrix; document dual-storage deprecation |
| **Files** | `packages/shared-types/src/permissions.ts`; `doc/PHASE_2_2_MILESTONE_C2_PRODUCT_OWNER_DECISIONS.md`; catalogue unit tests |
| **DB** | None |
| **Tests** | Deterministic catalogue unit tests vs Matrix §7 / Appendix A |
| **Deps** | D1–D8 approved |
| **Status** | **Currently authorized stage** (see C2.0 completion report) |
| **Risks** | Breaking early consumers of colon keys (low — unused in guards) |

### Stage C2.1 — Catalogue seed + optional `permissions` SELECT grant — **NOT AUTHORIZED**

| | |
| --- | --- |
| **Objective** | Seed global `permissions` (+ platform permission rows); seed system platform roles; provide org bootstrap helper for system customer roles |
| **Files** | New migration proposal (e.g. `S17_…`) under proposals → migrations after PO apply auth; seed SQL; Prisma sync if needed (ADR-034) |
| **DB** | Insert-only catalogue; **optional** `GRANT SELECT ON permissions TO dcmp_app` if D2 chooses table read |
| **Backend** | Seed runner / migrator path only |
| **Tests** | Migration apply on **new isolated DB**; checksum; SELECT probe as `dcmp_app` |
| **Deps** | C2.0 complete; **separate PO apply authorization** (like S16) — **not yet issued** |
| **Status** | **Blocked pending separate PO authorization** |
| **Risks** | Touching grants — least privilege only; never grant platform_* to `dcmp_app` |

### Stage C2.2 — Permission resolution service

| | |
| --- | --- |
| **Objective** | Given TrustedTenant + userId, load effective permission key set from `user_roles` chain (authoritative) |
| **Files** | `apps/backend/src/modules/roles/**` or `authorization/**`; Prisma queries inside `TenantTransactionService` |
| **DB** | No schema change if C2.1 done |
| **Tests** | Unit + PG integration with fixtures |
| **Deps** | C2.1 |
| **Risks** | N+1 queries — acceptable initially; cache later |

### Stage C2.3 — Guards, decorators, deny-by-default module

| | |
| --- | --- |
| **Objective** | `PermissionsGuard` + `@RequirePermissions(...)`; principal-kind check; fail closed |
| **Files** | `apps/backend/src/common/authorization/**`; wire into selected controllers |
| **Tests** | Guard unit tests; HTTP denial cases on stub controller |
| **Deps** | C2.2 |
| **Risks** | Forgetting to apply guard on new routes — add lint/convention checklist |

### Stage C2.4 — Role assignment APIs + audit

| | |
| --- | --- |
| **Objective** | List roles; assign/unassign `user_roles`; enforce `customer.roles.manage` + delegation ceiling; audit before/after |
| **Files** | `RolesModule`, `UsersModule` partial; OpenAPI/validation alignment; audit sink extension |
| **DB** | Possibly none |
| **Tests** | RBAC-C2-02/03/05/06/08/10 |
| **Deps** | C2.3 |
| **Risks** | Privilege escalation via self-assignment — ceiling + owner policy |

### Stage C2.5 — `/auth/me` effective permissions + stop using denormalized roles for authz

| | |
| --- | --- |
| **Objective** | Return effective permissions; JWT/AT roles become informational or derived; authz never trusts client role lists |
| **Files** | `auth.service.ts`, DTOs, contracts |
| **Tests** | me payload; revocation next-request behavior |
| **Deps** | C2.2–C2.4 |
| **Risks** | AT size growth — prefer me endpoint over stuffing all keys in JWT |

### Stage C2.6 — Platform boundary fail-closed + thin proof route

| | |
| --- | --- |
| **Objective** | Platform principal type cannot call customer guarded routes; customer cannot call `/admin/*`; optional `GET /locations` (or equivalent) with permission + RLS for MP-P2-08 prep |
| **Files** | Minimal `PlatformAdminModule` guard; thin Organizations/Locations read |
| **Tests** | RBAC-M03, RBAC-C2-04, RLS bypass controlled test |
| **Deps** | C2.3+ |
| **Risks** | Scope creep into Phase 3 — keep thin |

### Stage C2.7 — C2 validation report

| | |
| --- | --- |
| **Objective** | Write `PHASE_2_2_MILESTONE_C2_*_REPORT.md` with counts; stop; do not auto-start C3/D/Phase 3 |

---

## 12. Product-owner decisions

**Status: D1–D8 APPROVED** (2026-11-23). Full text: `doc/PHASE_2_2_MILESTONE_C2_PRODUCT_OWNER_DECISIONS.md`.

| ID | Decision | Status | Notes |
| --- | --- | --- | --- |
| **D1** | Canonical permission keys = Matrix v1.0 **dot** keys | **Approved** | Applied in C2.0 TypeScript catalogue |
| **D2** | `dcmp_app` SELECT-only on `public.permissions`; no `platform_*` | **Design approved** | **Grant/migration not authorized** until separate PO apply |
| **D3** | `user_roles` graph authoritative; `users.roles` deprecated for authz | **Approved** | Documented; runtime cutover later |
| **D4** | Guards + role APIs + `/auth/me` perms + one thin proof route; defer full CRUD to Phase 3 | **Approved** | Implementation = later C2 stages |
| **D5** | Login-time org binding; no mid-session switch for Phase 2 | **Approved** | |
| **D6** | Revalidate permissions every sensitive request; AT expiry unchanged | **Approved** | |
| **D7** | Include Platform Auditor + Checklist Author in baseline | **Approved** | In C2.0 role enums |
| **D8** | New isolated DB e.g. `dcmp_c2_rbac` | **Design approved** | **DB create not authorized** in C2.0 |

**Stage gate:** Only **C2.0** is authorized. **C2.1+**, database creation, migration application, and grants require separate product-owner authorization.

Open matrix decisions (owners approve own inspections, managers create custom roles, etc.) remain **deferred** until those workflows are implemented — not silent assumptions.

---

## 13. Dependencies and risks

### Dependencies

- C1.1 complete (done)
- ADR-031–034 accepted (done)
- B1–B5 TrustedTenant / `dcmp_app` / RLS foundation (done)
- Official Roles & Permissions Matrix v1.0 (done)
- PO authorization for any new migration apply
- Isolated PostgreSQL for C2 tests

### Risks

| Risk | Mitigation |
| --- | --- |
| Catalogue drift (TS vs SQL vs OpenAPI) | Single seed + generated or shared constant source |
| Grant creep on global tables | Review like S16; SELECT-only; no platform_* to app |
| Dual role columns | D3 + migration plan; tests fail if TEXT[] used for authz |
| Phase 3 scope leak | Stage C2.6 thin surface only |
| Milestone D (MP-P2-08) incomplete | Track separately after C2 guards exist |
| Stale closure audit text (password recovery) | Prefer C1.1 report over closure audit for 02d |

### Out of scope for C2

- C3 / Milestone D full HTTP isolation suite (may start after C2.6 with separate auth)
- Phase 3 org onboarding, branding UX, full platform console
- Checklist/inspection product features
- AWS/KMS/SES changes
- Production DB applies
- Git commit/push unless separately requested

---

## 14. Explicit confirmation of read-only execution and Git safety

This preflight:

- **Did not** modify source code, Prisma schemas, SQL migrations, roles, grants, or RLS.
- **Did not** create, drop, or alter databases; did not apply migrations; did not seed or delete data.
- **Did not** start/stop PostgreSQL or Redis; did not call AWS/KMS/SES.
- **Did not** change CI, env/secrets, or dependencies.
- **Did not** stage, commit, push, reset, clean, or stash Git changes.
- **Preserved** all existing dirty and untracked files (including `packages/database/`).
- **Did not** begin C2 implementation, C3, D, or Phase 3.

Document created only:

`doc/PHASE_2_2_MILESTONE_C2_RBAC_PREFLIGHT_AND_IMPLEMENTATION_PLAN.md`

Referenced Master Plan and Roles Matrix were read via temporary extract of existing `docs/*.docx` files; no repository binaries were altered.

---

## Final recommendation

**READY WITH PRODUCT-OWNER DECISIONS** → **D1–D8 locked.**

C2.0 (catalogue alignment) is the only coding stage currently authorized. Do **not** begin C2.1 (seed/grant/migration), guards, role APIs, AuthService changes, or database creation without a **separate** product-owner authorization.

**Stop after C2.0.** Do not begin C2.1 automatically.
