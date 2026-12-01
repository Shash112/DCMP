# Phase 2.2 — Milestone D-lite Preflight (MP-P2-08 HTTP A/B Isolation)

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Mode | **READ-ONLY** |
| Target requirement | Master Plan §7.3 acceptance / **MP-P2-08** |
| Companion | `doc/PHASE_2_2_MILESTONE_C2_2_S6_SECURITY_AND_CLOSURE_READINESS_REPORT.md` |
| Implementation | **Not performed / not authorized by this document** |
| **Executive verdict** | **READY WITH CONDITIONS** |

---

## 1. Executive verdict

### **READY WITH CONDITIONS**

The production Nest path from DPoP access-token verification → `verifiedAuth` → trusted tenant → `TenantTransactionService` → Prisma → PostgreSQL RLS **already exists** and is partially exercised by C2.2 S1–S4 (often with **guard overrides**). A genuine authenticated HTTP A/B proof is **architecturally feasible** using the existing customer pilot route **`GET /api/v1/roles`**, without a new resource framework and without S5-D.

**It is not implementable as a true MP-P2-08 proof under current fixture/auth-store posture alone.**

### Precise conditions (Product Owner must authorize before coding)

1. **Login-ready identity bridge** for Org A/B admins (and preferably employees): matching `organization_id` + `user_id` UUIDs with usable `password_hash` in the **auth persistence** database **and** membership/RBAC rows on the **Prisma app** database (`dcmp_c2_rbac`). Today C2 fixtures on `dcmp_c2_rbac` have **`password_hash = NULL`** (by design for S1–S5), and auth regression suites use **`dcmp_validation`** with **`DCMP_PRISMA_RUNTIME=false`**.
2. **Dual-connection test process** explicitly allowed: `AUTH_STORE_DRIVER=postgres` → `dcmp_validation` **plus** `DCMP_PRISMA_RUNTIME=true` + `DATABASE_URL=dcmp_app@dcmp_c2_rbac` in one Nest HTTP suite (no unified-DB rewrite required if UUIDs align).
3. **Accept `GET /roles` as the MP-P2-08 tenant-owned resource** for D-lite (already permission-gated and tenant-scoped), **or** authorize a separate thin locations route + location fixtures (more scope; see §4).
4. Confirm **no** `dcmp_app` platform RBAC grants (S5-D remains unauthorized; D-C22-S5-04 preserved).

Without (1)–(2), any suite that overrides `DpopBoundAuthGuard` or mocks auth remains **insufficient** under the locked PO rule that mock-only / DB-only evidence does not close MP-P2-08.

---

## 2. Locked Product Owner decisions (preserved)

| Decision | Implication for D-lite |
| --- | --- |
| Login-time `organizationId` = Phase 2 active-tenant selection | Login must pass org id; no mid-session switcher |
| `user_roles` authoritative; no assignment write APIs | Consume existing assignments only |
| Production platform authn fail-closed; SSA mandatory | Out of D-lite scope |
| MP-P2-08 requires real HTTP DPoP → verified auth → trusted tenant → Prisma → RLS | No harness-as-auth; no B5-only proof |
| S5-D not authorized | No platform table SELECT grants |

---

## 3. Actual HTTP authentication-to-database execution path

### 3.1 Production code path (source references)

```
HTTP request
  → AuthController.login (apps/backend/src/modules/auth/auth.controller.ts)
       AuthService.login → AuthStore.findUserForLogin + password verify
       issues DPoP-bound AT + refresh; session persisted in AuthStore
  → later: GET /api/v1/roles
       DpopBoundAuthGuard (apps/backend/src/modules/auth/guards/dpop-bound-auth.guard.ts)
         AuthService.authorizeProtectedResource
           verifyAccessTokenClaims (ES256 AT)
           validateDpopProof (+ath / jkt)
           AuthStore.getSession (live PG session)
         sets req.verifiedAuth { organizationId, userId, sessionId, source: 'access_token' }
       PermissionsGuard (apps/backend/src/common/guards/permissions.guard.ts)
         trustedTenantFromVerifiedAuth (apps/backend/src/database/tenant-context/trusted-tenant-from-auth.ts)
         CustomerPermissionResolutionService (S1) via TenantTransactionService
         evaluate allOf customer.roles.read
       RolesController / RolesService (apps/backend/src/modules/roles/*)
         trustedTenantFromVerifiedAuth again
         TenantTransactionService.run (apps/backend/src/database/tenant-context/tenant-transaction.service.ts)
           set_config('app.current_organization_id', orgId, true) on tx
           tx.roles.findMany({ organization_id: tenant.organizationId })
         PostgreSQL RLS + FORCE RLS as dcmp_app
```

### 3.2 What can be exercised **without** replacing production auth

| Segment | Can exercise with real DPoP? | Today |
| --- | --- | --- |
| Login + DPoP mint | Yes, against auth store | Auth suites on `dcmp_validation`; **not** wired to C2 fixture UUIDs |
| AT + DPoP + session verify | Yes | Same |
| `verifiedAuth` construction | Yes | Production guard |
| Trusted tenant + spoof reject | Yes | Production helpers |
| Prisma GUC + RLS | Yes | Requires `DCMP_PRISMA_RUNTIME=true` + `dcmp_app` DB |
| Permission resolution | Yes | Needs matching users on Prisma DB |
| End-to-end login → `/roles` | **Blocked** | Fixture passwords NULL; dual-track UUID mismatch |

### 3.3 What must **not** be used as MP-P2-08 evidence

| Pattern | Why insufficient |
| --- | --- |
| `overrideGuard(DpopBoundAuthGuard)` (S3/S4 style) | Test principal, not production auth |
| B5 `TenantTransactionService` suite alone | DB/Prisma path, not authenticated HTTP |
| Platform S5-C harness | Platform / test-only; wrong principal class |
| Mocked resolvers / empty DB | Explicitly disallowed by PO lock |

---

## 4. Database feasibility

### 4.1 Candidate databases

| Database | Role today | Suitable as Prisma target? | Suitable as auth store? | Notes |
| --- | --- | --- | --- | --- |
| **`dcmp_c2_rbac`** | C2.1b mappings + S1 Org A/B users + roles/`user_roles` | **Yes** (`dcmp_app`) | Not current auth track | Best app/RBAC target; fixtures **not login-ready** |
| **`dcmp_validation`** | Auth persistence (sessions, tokens, users) | **No** for Prisma runtime identity (`dcmp_app` assert) | **Yes** (current) | Auth suites force `DCMP_PRISMA_RUNTIME=false` |
| **`dcmp_b5_tenant_isolation`** | B5 locations A/B RLS proof | Yes for locations | No auth bridge | Strong isolation fixtures; **no** C2 login/RBAC pilot wiring; separate org UUIDs from C2 |
| Protected DBs | Forbidden | No | No | Allowlists already refuse |

### 4.2 Recommendation

| Concern | Recommendation |
| --- | --- |
| Prisma / RLS / RBAC | **`dcmp_c2_rbac` as `dcmp_app`** |
| Auth sessions / login | **`dcmp_validation`** auth store **bridged** to C2 fixture UUIDs |
| Do not use | `dcmp_b5_tenant_isolation` as primary D-lite target unless PO explicitly re-homes C2 identities there (larger, unnecessary if `/roles` is the resource) |
| S5-D | **Do not** grant platform table SELECT |

### 4.3 Required tables for recommended `/roles` proof

On **`dcmp_c2_rbac`** (already present for S1–S4):

- `organizations`, `users`, `roles`, `role_permissions`, `user_roles`, `permissions`
- RLS/FORCE RLS for `dcmp_app` (prior validation)

On **`dcmp_validation`** (auth store):

- Auth `users` / sessions / refresh tables used by `PostgresAuthStore`
- Rows whose **`id` and `organization_id` match** C2 fixtures, with **non-null password hashes**

### 4.4 Locations alternative (optional, larger)

`locations` exist in full schema and on **B5** fixtures, but:

- No Nest `LocationsModule` / controller today
- No `customer.locations.read` key (only `customer.locations.manage`)
- C2 fixtures report does **not** document location rows on `dcmp_c2_rbac`

Prefer **`GET /roles`** to minimize schema/fixture/product surface.

---

## 5. Selected tenant-owned resource and route

### Recommendation: reuse existing **`GET /api/v1/roles`**

| Criterion | Fit |
| --- | --- |
| Authenticated customer identity | `DpopBoundAuthGuard` |
| Verified tenant context | `trustedTenantFromVerifiedAuth` |
| Tenant-aware Prisma transaction | `RolesService` → `TenantTransactionService.run` |
| Customer permission | `@RequirePermissions({ allOf: [customer.roles.read] })` |
| Never trusts client org id | Spoof → `TENANT_MISMATCH` / deny |
| Returns only own org resources | `roles.organization_id = tenant.organizationId` + RLS |

### Optional additive (only if PO requires explicit ID manipulation HTTP)

`GET /api/v1/roles/:roleId` (read-only, same guards): return 404/403 when role belongs to another org. Not required if list-level disjoint ID sets + spoof tests are accepted as sufficient for D-lite.

### Not recommended for D-lite minimum

- New locations module + fixtures + permission-key debate  
- Platform `/platform/me`  
- Org/user CRUD (Phase 3)

---

## 6. Exact HTTP test matrix and expected results

**Assumption after conditions:** Org A Admin / Org B Admin can **real-login** with DPoP; Prisma on `dcmp_c2_rbac`; auth store bridged.

| # | Scenario | Expected | Real auth+DB? |
| --- | --- | --- | --- |
| T1 | Org A Admin login + `GET /roles` | **200**; role names include `ORG_ADMIN`; all `id`s belong to Org A | **Yes — required** |
| T2 | Org B Admin login + `GET /roles` | **200**; Org B role `id`s only | **Yes** |
| T3 | Org A Admin list must not contain any Org B role `id` | Disjoint ID sets | **Yes** |
| T4 | Org B Admin list must not contain any Org A role `id` | Disjoint ID sets | **Yes** |
| T5 | Org A Admin + `X-Organization-Id: Org B` (or body spoof) | Still Org A data **or** 403; **never** Org B roles | **Yes** |
| T6 | Missing Authorization / DPoP | **401** | **Yes** |
| T7 | Invalid/expired AT or bad DPoP | **401** | **Yes** |
| T8 | Org A Employee login + `GET /roles` | **403** insufficient permission (`customer.roles.read`) | **Yes** (if employee login-ready) |
| T9 | Direct ID manipulation (if `:roleId` authorized) Org A AT + Org B `roleId` | **404/403**; no Org B payload | **Yes** (conditional route) |
| T10 | Nested parent-child cross-tenant | **N/A** for roles; required only if locations chosen | — |
| T11 | Prisma/DB failure path | Controlled **503**; never empty **200** success | Prefer real fault injection or existing S1 failure semantics; document if simulated |
| T12 | Regression: S1–S5 unit/guard suites still pass | Green | Existing |

### Explicitly **not** counted as MP-P2-08 close-out

| Test type | Status |
| --- | --- |
| Guard-override Nest tests (S3/S4) | Valid for authz, **not** MP-P2-08 |
| B5 locations Prisma suite | Valid for RLS, **not** MP-P2-08 |
| Mocked `/platform/me` | Irrelevant |

---

## 7. Required implementation files and minimal changes

### If PO authorizes bridge + `/roles`-only D-lite

| Work | Nature |
| --- | --- |
| Login-ready fixture / auth-store bridge tooling | **New PO-authorized** provision/verify (passwords + UUID alignment); **not** S5-D |
| `set-d-lite-http-env.ts` (or similar) | Force dual env: auth → `dcmp_validation`, Prisma → `dcmp_c2_rbac`, `NODE_ENV=test` |
| Nest HTTP integration spec | Real DPoP login helpers (reuse auth test patterns) + T1–T8/T12 |
| **Application route code** | **None** if `/roles` reused |
| Optional `GET /roles/:roleId` | Only if PO locks T9 |

### Explicitly out of scope

- S5-D / platform grants  
- Production platform login  
- Role assignment write APIs  
- Unifying auth+app into one database (unless PO later chooses that architecture)  
- Broad Locations product module  

---

## 8. Required test commands and validation gates (planned)

After implementation authorization (not run in this preflight):

```text
# Dual-env D-lite HTTP suite (name TBD)
node --import ./src/.../set-d-lite-http-env.ts --import tsx --test \
  src/.../mp-p2-08-roles.http.integration.spec.ts

# Regressions
# S1–S5 unit + existing postgres suites
# Auth memory / selected postgres access-token suite
# npm run typecheck && npm run lint && npm run build
```

**Gates for PASS:**

1. Real DPoP login for Org A and Org B (not overrideGuard).  
2. T1–T7 pass on live HTTP.  
3. T8 pass if employees are login-ready; otherwise document as deferred with PO note.  
4. No claims of live platform allow-path; no platform grant changes.  
5. Report distinguishes: real HTTP proof vs prior mocked/DB-only evidence.

---

## 9. Security risks and limitations

| Risk | Mitigation |
| --- | --- |
| Weakening proof with harness auth | Forbidden by PO lock; refuse overrideGuard in D-lite suite |
| Password fixture leakage | Use disposable test hashes; isolated DBs only; never production |
| Dual-DB drift (UUID mismatch) | Provisioner verify mode must assert id/org parity before suite runs |
| Using B5 locations without auth bridge | Tempting but fails MP-P2-08 auth requirement |
| Granting platform SELECT “to make me work” | **Forbidden** (S5-D) |
| Treating same role **names** as isolation | Assert on **role UUIDs** / org binding, not names alone |
| Empty 200 on failure | Preserve S1/S3 fail-closed 403/503 |

**Limitations even after D-lite success:**

- Not full Phase 3 org/admin surface.  
- Not production platform authentication.  
- Not durable authz audit ledger.  
- Nested location hierarchy isolation may remain B5-only until a locations HTTP route exists.

---

## 10. Blocker summary (if conditions not met)

| Blocker | Detail |
| --- | --- |
| **B1** | C2 fixtures `password_hash` NULL → cannot real-login as Org A/B admins |
| **B2** | Auth store on `dcmp_validation` vs Prisma on `dcmp_c2_rbac` without UUID-aligned login users → session org/user won’t resolve permissions/membership on app DB |
| **B3** | Existing auth postgres env forces `DCMP_PRISMA_RUNTIME=false` → intentionally disconnects Prisma enrichment during auth regression |

These are **infrastructure/fixture authorization** blockers, not missing Nest wiring for `/roles`.

**Do not** work around by:

- Reintroducing `overrideGuard` as “HTTP proof”  
- Pointing Prisma at `dcmp_validation` as `dcmp_val_super`  
- Claiming B5 alone closes MP-P2-08  

---

## 11. Explicit confirmation

| Item | Status |
| --- | --- |
| Application / test code modified | **No** |
| SQL / Prisma / grants / RLS / fixtures modified | **No** |
| Databases created or altered | **No** |
| Services started/stopped | **No** |
| AWS/KMS / `.env` / Git | **No** |
| S5-D / production platform auth | **Not begun** |
| Untracked `packages/database/` preserved | **Yes** |

---

## Final verdict

### **READY WITH CONDITIONS**

Ready to seek Product Owner authorization for: (1) login-ready C2 identity bridge across auth store + `dcmp_c2_rbac`, (2) dual-env HTTP suite using production `DpopBoundAuthGuard`, (3) MP-P2-08 evidence via existing **`GET /roles`**. Not ready to implement until those conditions are locked. Not ready to claim Phase 2 closed.

---

## Stop

Preflight complete. **Do not begin D-lite implementation** until separately and explicitly authorized.
