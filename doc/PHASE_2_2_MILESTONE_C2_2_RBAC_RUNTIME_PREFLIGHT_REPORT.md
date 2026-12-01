# Phase 2.2 Milestone C2.2 — RBAC Runtime Authorization Preflight Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Mode | **READ-ONLY** readiness assessment |
| Milestone intent | Connect C2.1 RBAC foundation to NestJS authz runtime |
| Implementation | **Not performed / not authorized by this document** |
| **Readiness verdict** | **READY FOR PRODUCT OWNER REVIEW** |

---

## 1. Executive summary

C2.1 delivered an approved catalogue and locked role→permission mappings on isolated `dcmp_c2_rbac`. NestJS already provides **authentication** (DPoP-bound access tokens, session checks, TrustedTenant → RLS GUC) but **does not enforce permissions**. `/auth/me` returns only `{ sub, orgId, sid }`; JWT/AT still carries denormalized `users.roles`; `AuthService.toAuthUser` hardcodes `permissions: []` and `isPlatformAdmin: false`; `RolesModule` is an empty placeholder; there is no `PermissionsGuard`.

Master Plan §7.3 / P0 identity work still requires **server-side permission enforcement**, guards, and `/auth/me` enrichment. Approved C2 decisions **D3–D6** already define authority (`user_roles` graph), API targets (guards + `/auth/me` permissions), login-time org binding, and **per-request revalidation**.

**C2.2** should implement permission resolution + guards + `/auth/me` effective permissions under D6, without resource-scope evaluators (**C2.3+**, D-C21B-17).

This report proposes a staged plan for separate Product Owner **implementation** authorization. It does **not** authorize C2.2 coding.

---

## 2. Authoritative source documents

| Source | Actual path | Role |
| --- | --- | --- |
| Master Plan | `docs/DCMP_AI_Implementation_Master_Plan_v1.0.docx` | Top-level Phase 2 identity/RBAC/guard requirements (**present**; XML text extract) |
| Phase 2.2 readiness | `doc/PHASE_2_2_READINESS_AND_IMPLEMENTATION_PLAN.md` | Operational sequencing |
| Progress audit | `doc/DCMP_COMPLETE_PROJECT_PROGRESS_AUDIT.md` | Status context |
| Final mapping lock | `doc/PHASE_2_2_MILESTONE_C2_1B_FINAL_MAPPING_LOCK.md` | 216 Yes; C2.3+ scope boundary |
| Decision register | `doc/PHASE_2_2_MILESTONE_C2_1B_PRODUCT_OWNER_DECISION_REGISTER.md` | D-C21B-01…17; B1-A; IMPL |
| C2.1b execution | `doc/PHASE_2_2_MILESTONE_C2_1B_EXECUTION_REPORT.md` | Isolated apply evidence |
| Independent audit | `doc/PHASE_2_2_MILESTONE_C2_1B_INDEPENDENT_AUDIT_REPORT.md` | PASS WITH LIMITATIONS |
| M1/L1 remediation | `doc/PHASE_2_2_MILESTONE_C2_1B_AUDIT_FINDING_REMEDIATION_REPORT.md` | Verifier exact-set + register wording |
| C2 PO decisions | `doc/PHASE_2_2_MILESTONE_C2_PRODUCT_OWNER_DECISIONS.md` | **D1–D8** (D3/D4/D5/D6 critical for C2.2) |
| Prior C2 RBAC plan | `doc/PHASE_2_2_MILESTONE_C2_RBAC_PREFLIGHT_AND_IMPLEMENTATION_PLAN.md` | Historical stage sketch (**note:** older C2.2/C2.3 numbering differs; see §8) |

**Path note:** Requested `apps/backend/src/auth/` does **not** exist. Actual auth lives under `apps/backend/src/modules/auth/`.

Phase 2.2 remains an **internal** operational label under Master Plan Phase 2.

---

## 3. C2.1 baseline verification (from evidence; no write tests)

| Item | Status | Evidence |
| --- | --- | --- |
| C2.0 catalogue (TS) | Complete | `packages/shared-types/src/permissions.ts` — 65 keys, 11 roles, `ROLE_STORE_AUTHORITY` |
| C2.1a seed + SELECT grant | Complete on `dcmp_c2_rbac` | C2.1a reports; S17 |
| C2.1b mappings | Complete (isolated) | Execution + independent audit |
| 65 keys / 11 roles | Locked | Final mapping lock |
| Platform 55 / customer 161/org | Locked + applied | Inventory + S18 + Option A provisioning |
| Inventory SHA-256 | `7153e0296c2ea2264b340e4cadac17fc506db1b981524a1e198daf9a45f92d35` | Inventory + remediation tests |
| M1/L1 remediation | **PASS** | Exact-set unit tests; register wording fixed |
| Remaining C2.1b limitations | Live verifier T13 write-attempt; live idempotency not re-run in audit | Independent audit I1/M1 (M1 now remediated in tooling) |
| Production / Nest wiring | **Not authorized / not done** | Explicit exclusions |

**C2.1b PASS does not authorize C2.2.**

---

## 4. Current runtime architecture

```
Client
  → DPoP AT + proof
  → DpopBoundAuthGuard
       → AuthService.authorizeProtectedResource
            (JWT verify + session org/user/jkt match)
       → req.verifiedAuth { userId, organizationId, sessionId }
  → @TrustedTenant / trustedTenantFromVerifiedAuth
       → TrustedTenantContext { organizationId, userId, source: verified_auth }
  → TenantTransactionService.run
       → set_config('app.current_organization_id', org, true) on same Prisma tx
       → tenant queries under FORCE RLS as dcmp_app

Authorization (permissions / role graph):  *** NOT IMPLEMENTED ***
```

**Platform vs customer:** Customer path is DPoP + org session. Platform admin principal resolution is **not** wired (`isPlatformAdmin: false` hardcoded). SSA support path exists separately under `support/` services and must remain mandatory for content access.

---

## 5. Current implementation inventory

| Concern | Location | Behavior |
| --- | --- | --- |
| Access-token validation | `AuthService.verifyAccessTokenClaims`, `authorizeProtectedResource` | ES256 + iss/aud + DPoP jkt + live session |
| JWT claims | `AuthService.signAccess` | `sub`, `orgId`, `roles` (from user record), `sid`, `cnf.jkt`, email; **no permissions** |
| `/auth/me` | `AuthController.me` | Returns `{ sub, orgId, sid }` only |
| Auth user DTO | `AuthService.toAuthUser` | `permissions: []`, `isPlatformAdmin: false`, `roles` from store |
| Login user load | `PostgresAuthStore` + `dcmp_security.lookup_user_for_login` | Reads denormalized `users.roles` |
| Guards | `DpopBoundAuthGuard` only | Authn, not authz |
| Decorators | `VerifiedAuth`, `TrustedTenant` | Tenant binding; no permission metadata |
| Roles module | `modules/roles/roles.module.ts` | Empty placeholder |
| Permission enums | `packages/shared-types/src/permissions.ts` | Catalogue + `ROLE_STORE_AUTHORITY` (D3 documented) |
| Prisma + RLS | `TenantTransactionService` | `SET LOCAL`-equivalent via `set_config(..., true)` |
| Tenant spoof resistance | `trustedTenantFromVerifiedAuth` | Header/body org cannot override verified org |
| Auth audit | `AuthAuditService` | Login/refresh/recovery events; **no permission-denial event type for guards** |
| Tests | Auth gateway, DPoP, B4/B5 tenant/RLS, C2.1b mapping unit tests | **No PermissionsGuard tests** |

---

## 6. Requirement-by-requirement gap analysis

| Requirement | Current implementation | Evidence | Gap | Dependency | Risk |
| --- | --- | --- | --- | --- | --- |
| Resolve perms from DB role graph | Absent | No resolver service | Build `PermissionResolutionService` over `user_roles→roles→role_permissions→permissions` | C2.1b data + TrustedTenant | **BLOCKER** for C2.2 |
| `user_roles` authoritative | Documented only | `ROLE_STORE_AUTHORITY`; login still uses `users.roles` | Cutover authz reads to `user_roles` | D3 | **HIGH** — wrong source if ignored |
| Do not authz from `users.roles` | Still used for JWT `roles` | `signAccess`, postgres store | Stop using for authorization decisions; JWT roles informational at most | D3 | **HIGH** |
| Org-scoped customer resolution | RLS + TrustedTenant ready; no permission query | `TenantTransactionService` | Query inside tenant tx only | B4/B5 | **MEDIUM** if queried outside tx |
| Platform roles separate | Platform tables seeded; no Nest resolver | C2.1b; `isPlatformAdmin: false` | Platform principal authn/authz path | D4 / platform identity | **HIGH** for platform routes |
| No cross-namespace grants | DB FKs + lock | C2.1b | Guard must reject wrong namespace for principal kind | Resolver | **HIGH** if omitted |
| `@RequirePermissions` + `PermissionsGuard` | Missing | Repo-wide | Implement default-deny guard | Resolver | **BLOCKER** |
| AND/OR semantics | Unspecified in PO docs | — | **PO decision required** | Design | **MEDIUM** (blocks precise decorator contract) |
| Default deny / missing metadata | N/A | — | Fail closed if route lacks metadata when policy requires it | Guard conventions | **HIGH** |
| D6 revalidate every sensitive request | Authn revalidates session; **not** permissions | `authorizeProtectedResource` | Load permissions from DB each guarded request (or equivalent fail-closed freshness) | D6 | **BLOCKER** vs JWT-only snapshots |
| AT expiry unchanged | ~15m TTL | `signAccess` | Keep; do not shorten/lengthen for revocation semantics | D6 | — |
| Cache | None for permissions | — | Optional short cache only if PO allows and invalidation is safe; default **no cache** | D6 | **HIGH** if cache ignores revocation |
| `/auth/me` permissions | Not returned | `AuthController.me` | Enrich with roles + effective permission keys | D4 | **HIGH** (product contract) |
| Membership / multi-org switch | Single org on user/session | trusted-tenant comments | D5: login-time binding OK; no switcher in C2.2 | D5 | **LOW** for C2.2 |
| Hostname as selection only | Tenant claim annotation ignored for authz | `trustedTenantFromVerifiedAuth` | Preserve | D5 | — |
| SSA for support content | Separate support services | `support-session.service.ts` | Do not bypass with platform permission alone | D-C21B-08 | **HIGH** if conflated |
| Denial audit | No guard denial audit | AuthAudit login-focused | Add authz-deny audit events | Audit module | **MEDIUM** |
| Prisma/RLS same tx | Implemented | `TenantTransactionService` | Guard/resolver must use it | B4 | **HIGH** if bypassed |
| `dcmp_app` NOBYPASSRLS | Verified in C2.1b | Audit evidence | Preserve; no privilege expansion | D2 | **BLOCKER** if expanded |
| Resource scope (location/team/own) | Not implemented | D-C21B-17 | **Defer to C2.3+** | C2.3 | Production risk if C2.2 claimed complete without it |

---

## 7. Security and tenant-isolation analysis

**Strengths already present**

- DPoP-bound AT + live session org/user/jkt checks.  
- TrustedTenant refuses header/body org spoof.  
- Transaction-local tenant GUC for Prisma.  
- Split permission catalogues and zero cross-namespace baseline grants in DB.

**Critical gaps for C2.2**

1. **No permission enforcement** — any authenticated caller can hit routes that only use `DpopBoundAuthGuard`.  
2. **Denormalized roles in JWT** — stale after `user_roles` changes until AT expiry unless D6 DB revalidation is added.  
3. **Empty permissions on identity objects** — clients and servers lack authoritative effective keys.  
4. **Platform principal path missing** — cannot correctly authorize platform-only keys.  
5. **Authz denial auditing missing**.

**Must not weaken**

- SSA for support content access.  
- FORCE RLS / NOBYPASSRLS.  
- Login-time org binding (D5).

---

## 8. C2.2 versus C2.3 boundary

| In **C2.2** (this milestone) | Deferred to **C2.3+** | Out of C2 / Phase 3 |
| --- | --- | --- |
| Permission resolution from `user_roles` graph | Location/team/assignment/own-record **scope evaluators** (D-C21B-17) | Full org/user CRUD UI |
| `PermissionsGuard` + decorator | Matrix RBAC-M scope/SoD cases needing domain APIs | Mid-session org switcher |
| D6 per-request permission revalidation | Production reliance on scoped keys | Broad platform admin product |
| `/auth/me` effective permissions | | |
| Principal-kind boundary (platform vs customer) on guarded routes | | |
| Authz denial audit | | |
| Minimal pilot route wiring | | |

**Numbering note:** Older `PHASE_2_2_MILESTONE_C2_RBAC_PREFLIGHT_AND_IMPLEMENTATION_PLAN.md` labeled “C2.2 = resolver” and “C2.3 = guards”. **This preflight supersedes that numbering for planning:** current program uses **C2.2 = runtime authorization (resolver+guards+/auth/me)** and **C2.3 = resource scope**.

---

## 9. Proposed sequential implementation plan (not authorized)

### Stage C2.2-S0 — Product Owner decision lock (docs only)

| | |
| --- | --- |
| **Objective** | Lock open semantics before code |
| **Files** | Decision addendum only |
| **DB** | None |
| **Stop** | No coding until decisions recorded |

### Stage C2.2-S1 — Permission resolution service

| | |
| --- | --- |
| **Objective** | `resolveEffectivePermissions(trustedTenant, userId)` via `user_roles` chain inside `TenantTransactionService` |
| **Files** | `apps/backend/src/modules/roles/**` or `authorization/permission-resolution.service.ts`; Prisma models/queries under existing schema |
| **DB** | **No migration** if using C2.1 tables; fixtures only on allowlisted test DBs under later apply auth |
| **Tests** | Unit + PG integration: org A/B isolation; empty assignments → empty set; no `users.roles` usage |
| **Security** | Never query without TrustedTenant; never mix platform/customer catalogues |
| **Rollback** | Remove service; no schema change |
| **Prereq** | C2.1b complete; S0 decisions |
| **Stop** | No HTTP guard yet |

### Stage C2.2-S2 — PermissionsGuard + decorator

| | |
| --- | --- |
| **Objective** | `@RequirePermissions(...)` + `PermissionsGuard`; default deny; principal-kind checks |
| **Files** | `apps/backend/src/common/authorization/**`; register in module |
| **DB** | None |
| **API** | None until wired |
| **Tests** | Guard unit tests: allow/deny; missing metadata policy; unauthenticated vs 403 |
| **Security** | Fail closed; D6 revalidation via resolver each `canActivate` |
| **Rollback** | Unregister guard |
| **Stop** | Not globally applied to all controllers yet |

### Stage C2.2-S3 — Pilot route wiring + denial audit

| | |
| --- | --- |
| **Objective** | Protect a minimal pilot surface (e.g. stub/roles-read or agreed thin route); emit authz-deny audit |
| **Files** | Selected controller(s); `AuthAuditService` event types |
| **Tests** | HTTP allow/deny; audit assertion |
| **Stop** | Do not mass-apply to all modules |

### Stage C2.2-S4 — `/auth/me` enrichment

| | |
| --- | --- |
| **Objective** | Return identity + org + roles (from `user_roles`) + effective permission keys; no secrets |
| **Files** | `auth.controller.ts`, `auth.service.ts`, DTOs/OpenAPI |
| **Tests** | Contract tests; revoked role disappears on next me/guard call |
| **Security** | Do not trust client-supplied permission lists |
| **Stop** | Do not enlarge AT with full permission arrays by default |

### Stage C2.2-S5 — Platform boundary fail-closed (minimal)

| | |
| --- | --- |
| **Objective** | Distinguish platform vs customer principals; block cross-namespace permission checks |
| **Files** | Principal resolver; guard branch; optional thin platform stub |
| **Deps** | May need PO design for platform authn (separate from customer DPoP) |
| **Stop** | No Phase 3 admin product |

### Stage C2.2-S6 — Validation report

| | |
| --- | --- |
| **Objective** | Evidence report; security matrix executed for C2.2 scope |
| **Stop** | Do not auto-start C2.3 |

---

## 10. Security acceptance matrix

| # | Scenario | Expected | Stage |
| --- | --- | --- | --- |
| 1 | Platform principal with required platform permission | Allow | S5 (+ S2) |
| 2 | Platform principal missing permission | 403 + audit | S2/S5 |
| 3 | Customer user with org role granting permission | Allow | S2/S3 |
| 4 | Customer user without permission | 403 + audit | S2/S3 |
| 5 | User token org ≠ resource org | 403/tenant mismatch; RLS deny | S1–S3 + existing authn |
| 6 | No active organization on principal | 401/403 fail closed | S2 |
| 7 | Hostname/header spoof org | Ignored / fail if conflicts verified org | Existing + S2 |
| 8 | Cross-tenant resource access | Denied (authz + RLS) | S1–S3 |
| 9 | Revoked `user_roles` assignment | Next guarded request denies (D6) | S1/S2 |
| 10 | Revoked membership / disabled user | Deny (session/user checks) | Authn + S2 |
| 11 | Platform role requesting customer-only permission | Deny | S5 |
| 12 | Customer role requesting platform-only permission | Deny | S5 |
| 13 | Protected route missing permission metadata | Fail closed (configurable strict mode) | S2 |
| 14 | Unauthenticated request | 401 | Existing guard |
| 15 | RLS GUC not leaking across pool connections | GUC empty outside tx | Existing B4/B5 |
| 16 | Authorization denial audit event | Recorded | S3 |
| 17 | Support content without approved SSA | Deny despite support ticket perms | S5 + existing SSA (not weaken) |

Location/own-record scope cases remain **C2.3+** acceptance items.

---

## 11. Product Owner decisions still required

| ID (proposed) | Question | Status (as of S0 recording) | Why |
| --- | --- | --- | --- |
| **D-C22-01** | `@RequirePermissions` semantics: **all** (AND) vs **any** (OR), or support both explicitly? | **LOCKED** — both `allOf` and `anyOf` explicit; no silent inference (`doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md`) | Decorator contract |
| **D-C22-02** | Strict mode: routes under global authz module **must** declare permissions? | **LOCKED** — YES strict default-deny; explicit permission metadata; missing/ambiguous fail closed; public routes explicitly marked; no silent skip; classify existing routes before strict enforcement; preserve D-C22-01 (`doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md`, `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-02_DECISION_RECORD_REPORT.md`). Historical preflight framing of this row as an open question is superseded by this lock. | Default-deny completeness |
| **D-C22-03** | Permission cache: **forbidden** vs short TTL with explicit invalidation? | **LOCKED** — no cross-request permission caching in C2.2; DB-backed resolution via `TenantTransactionService` per guarded request; no JWT permission snapshots; request-local reuse only; future caching requires separate PO decision (`doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md`, `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-03_DECISION_RECORD_REPORT.md`). Historical preflight framing of this row as an open question is superseded by this lock. | D6 tension |
| **D-C22-04** | `/auth/me` payload: full permission key list vs roles + separate permissions endpoint? | **LOCKED** — `/auth/me` includes identity, org context, assigned customer roles (`user_roles` / D3), and complete effective permission keys from PostgreSQL; no separate permissions endpoint in C2.2; no permission snapshots in access tokens; follows D-C22-03; UI may use returned permissions; backend guards remain authoritative; platform fields deferred to D-C22-06 (`doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md`, `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-04_DECISION_RECORD_REPORT.md`). Historical preflight framing of this row as an open question is superseded by this lock. | AT/me size & clients |
| **D-C22-05** | Pilot route set for first guard wiring | **LOCKED** — one customer-only, read-only `GET /roles` on existing `RolesModule`; explicit permission metadata from C2.1 catalogue/mapping (**exact key not selected here**; verify before implementation); `allOf`; authz-deny audit; Org A/B isolation; no writes, no platform, no global rollout (`doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md`, `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-05_DECISION_RECORD_REPORT.md`). Historical preflight framing of this row as an open question is superseded by this lock. | Limits blast radius |
| **D-C22-06** | Platform principal authentication model for C2.2 (extend customer DPoP vs separate admin auth) | **LOCKED** — separate platform authentication path, independent of customer auth; separate platform RBAC catalogue; no cross-namespace permissions; platform requests fail closed until implemented/validated; SSA remains mandatory for support-content access; does not authorize platform auth/authz implementation (`doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md`, `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-06_DECISION_RECORD_REPORT.md`). Historical preflight framing of this row as an open question is superseded by this lock. | S5 blocker |
| **D-C22-07** | Confirm C2.2 **excludes** role-assignment write APIs (defer) vs includes minimal assign/unassign | **LOCKED** — exclude role-assignment and role-management write APIs from C2.2; consume existing `user_roles`; defer role management to a later milestone requiring separate PO authorization (`doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md`, `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-07_DECISION_RECORD_REPORT.md`). Historical preflight framing of this row as an open question is superseded by this lock. | Scope vs older C2.4 sketch |

D1–D8 and D-C21B-01…17 / B1-A remain authoritative and unchanged. **All seven** D-C22-01 through D-C22-07 locks are design-only and do **not** authorize C2.2-S1 implementation. C2.2-S0 is complete; await separate Product Owner authorization for runtime implementation.

---

## 12. Risks and stop conditions

| Risk | Mitigation |
| --- | --- |
| Scope creep into C2.3 resource scope | Explicit boundary in every stage stop |
| Applying guard globally before resolver solid | Pilot routes only in S3 |
| JWT role trust | D6 DB revalidation; never authorize from client role lists |
| Platform path half-implemented | Fail closed until D-C22-06 decided |
| Weakening SSA via platform permissions | Keep SSA mandatory for content |
| Using protected/production DBs | Allowlisted validation DBs only under later auth |

**Stop conditions:** missing PO decisions for S0; any proposal to expand `dcmp_app` privileges; any RLS/BYPASSRLS change; starting C2.3/production without new authorization.

---

## 13. Explicit non-implementation statement

This preflight:

- Created **only** this report document.  
- Did **not** modify application/SQL/Prisma/Nest source.  
- Did **not** run migrations, provisioning, or DB writes.  
- Did **not** use AWS/KMS or Git writes.  
- Did **not** start C2.2 implementation or C2.3.

---

## 14. Final readiness verdict

### **READY FOR PRODUCT OWNER REVIEW**

Technical prerequisites from C2.1 and Nest authn/RLS foundations are sufficient to **design and authorize** C2.2. Open Product Owner decisions (especially AND/OR, pilot surface, platform authn, cache) should be locked in S0 before coding.

**Not labeled implementation-authorized.**

---

## Stop

Await separate Product Owner authorization before any C2.2 implementation. Do not begin C2.3 or production provisioning.
