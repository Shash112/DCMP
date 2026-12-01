# Phase 2.2 Milestone C2.2-S5-B — Platform Authorization Guard Implementation Preflight

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Mode | **READ-ONLY** inspection and planning |
| Milestone stage | C2.2 → S5-B — Platform permission metadata + `PlatformPermissionsGuard` |
| Prior stage | S5-A **PASS WITH LIMITATIONS** (resolver live; no live allow-path as `dcmp_app`) |
| Design locks preserved | D-C22-01…07; S1–S4; D-C22-S5-01…04; S5 security locks |
| Implementation | **Not performed / not authorized by this document** |
| **Executive verdict** | **READY WITH CONDITIONS** |

---

## 1. Executive verdict

### **READY WITH CONDITIONS**

S5-A provides a reusable platform resolver. Customer S2 patterns (`@RequirePermissions`, `PermissionsGuard`, Reflector precedence, `evaluatePermissionRequirement`, `AUTHZ_DENIAL` audit fail-open-for-write) are a proven parallel. A **small platform-specific** decorator + guard can be designed without a generalized multi-principal framework and without product HTTP routes.

**Conditions before S5-B coding authorization:**

1. Product Owner should lock **test-principal placement** (test-file injection only in S5-B vs formal harness module in S5-C) — see §10 **D-C22-S5-B-01**.
2. Product Owner should lock **platform denial audit category** (reuse `AUTHZ_DENIAL` vs new category) — see §10 **D-C22-S5-B-02**.
3. Product Owner should confirm **S5-B excludes** any grant/SQL/fixture work and accepts **unit/Nest-mock allow-path only** (live Postgres allow-path remains unavailable under D-C22-S5-04) — see §10 **D-C22-S5-B-03**.

This preflight **does not authorize** S5-B or S5-C coding.

---

## 2. Current implementation inventory

### 2.1 Platform path (S5-A)

| Component | State |
| --- | --- |
| `PlatformPermissionResolutionService` | Live — `resolveEffectivePlatformPermissions({ adminId })` |
| Platform resolution errors | Live — missing/invalid/inactive/not-found → 403; DB → 503 |
| `PlatformAdminModule` | Exports resolver when `DCMP_PRISMA_RUNTIME=true`; **no controllers** |
| Platform authn / `verifiedPlatformAuth` | **Absent** |
| `@RequirePlatformPermissions` | **Absent** |
| `PlatformPermissionsGuard` | **Absent** |
| `GET /platform/me` | **Absent** (locked for later; D-C22-S5-02) |
| Test-harness platform principal | **Absent** (D-C22-S5-01 Option B deferred) |

### 2.2 Customer path (reuse patterns; do not rewrite)

| Component | State |
| --- | --- |
| `@RequirePermissions` | Live — validates `CUSTOMER_PERMISSION_KEYS`; rejects `platform.*` |
| `PermissionsGuard` | Live — requires `req.verifiedAuth`; S1 resolver; Reflector `getAllAndOverride` |
| `AuthorizationModule` | Exports customer `PermissionsGuard` only; **no APP_GUARD** |
| `AuthAuditService` | Live — `AUTHZ_DENIAL` category; in-process sink |
| `DpopBoundAuthGuard` / customer auth | Live — establishes customer `verifiedAuth` only |
| `VerifiedAuthContext` | `{ organizationId, userId, sessionId?, source }` on `TenantRequest` |

### 2.3 Shared evaluation helper

`evaluatePermissionRequirement(mode, required, effective)` in `permission-metadata.validation.ts` is **namespace-agnostic** and reusable for platform `allOf` / `anyOf` without coupling catalogues.

### 2.4 Shared catalogue

`PLATFORM_PERMISSION_KEYS` in `@dcmp/shared-types` is the authoritative allowlist for platform decorator validation (parallel to `CUSTOMER_PERMISSION_KEYS`).

---

## 3. Locked decisions (authoritative — preserved)

| ID / lock | Outcome |
| --- | --- |
| **D-C22-S5-01** | Option B — test-harness principal for later proof; production platform authn fail-closed |
| **D-C22-S5-02** | Pilot `GET /platform/me` authn-only (later); permission guard via **test-only routes** |
| **D-C22-S5-03** | `/auth/support/*` Nest platform guards deferred; SSA mandatory |
| **D-C22-S5-04** | No schema/SQL/grants/RLS/catalogue/mapping/credential/session changes |
| Principal separation | Never derive platform principal from customer `verifiedAuth` |
| Resolver | Platform RBAC tables only |
| Namespace | Strict customer ↔ platform separation |
| Caching | No cross-request permission cache (request-local reuse OK, matching S2) |
| APP_GUARD | Forbidden |
| SSA | Platform roles do not bypass SSA |
| Audit | Sink failures must not convert denial → allow |

---

## 4. S5-A reuse assessment

| Capability | S5-B reuse |
| --- | --- |
| `resolveEffectivePlatformPermissions({ adminId })` | Guard calls this with `adminId` from **platform principal only** |
| Fail-closed codes (`ADMIN_*`, `DATABASE_FAILURE`) | Propagate as-is (403 / 503); never coerce to allow |
| No org/tenant inputs | Guard must **not** pass `organizationId`, GUC, or customer tenant context into the resolver |
| Live DB allow-path | **Unavailable** as `dcmp_app` — S5-B must mock the resolver for allow-path tests |

**Do not rewrite** S5-A service or customer S1–S4 systems. Guard is a consumer.

---

## 5. Proposed metadata and guard design

### 5.A `@RequirePlatformPermissions`

Parallel to `@RequirePermissions`, **separate** metadata key (e.g. `dcmp:require_platform_permissions`).

| Rule | Behavior |
| --- | --- |
| Shape | `{ mode: 'allOf' \| 'anyOf', permissions: string[] }` |
| Mode | Explicit; missing/unknown → fail closed |
| Permissions | Non-empty; no duplicates |
| Catalogue | Accept only keys in `PLATFORM_PERMISSION_KEYS` |
| Cross-namespace | Reject any `customer.*` (and any non-platform key) |
| Decoration time | Validate in decorator (fail closed at boot/load for static misuse) |
| Runtime | Guard re-validates Reflector payload (defense in depth, matching S2) |
| Precedence | `Reflector.getAllAndOverride(handler, class)` — **handler over controller**, same as customer |

Do **not** overload `@RequirePermissions` with platform keys.

### 5.B `PlatformPermissionsGuard`

Opt-in via `@UseGuards(…, PlatformPermissionsGuard)`. **Not** `APP_GUARD`.

Recommended canActivate sequence:

1. **Principal** — require `req.verifiedPlatformAuth` with valid `adminId` (UUID) and explicit `source` (see §6).  
   - Missing → deny (401/403 controlled; recommend **401** unauthenticated-equivalent for missing principal, **403** for malformed/wrong-kind — PO may accept mirroring AuthErrors patterns).  
   - **Reject** using `req.verifiedAuth` as substitute.  
   - **Reject** wrong-kind / incomplete platform principal.
2. **Metadata** — Reflector platform key; missing → deny; invalid → deny.
3. **Resolve** — `PlatformPermissionResolutionService.resolveEffectivePlatformPermissions({ adminId })`.  
   - Request-local reuse only (optional symbol on request, parallel to `EFFECTIVE_CUSTOMER_PERMISSIONS_REQ_KEY`).  
   - **No** cross-request cache.
4. **Evaluate** — reuse `evaluatePermissionRequirement`.
5. **Deny** — insufficient → 403; emit audit; never allow on audit failure.
6. **Propagate** — S5-A `DATABASE_FAILURE` / resolution exceptions → controlled 503/403; unexpected errors fail closed.

### 5.C Module wiring

| Option | Recommendation |
| --- | --- |
| Register guard in `PlatformAdminModule` | Preferred for S5-B — keeps platform authz colocated; export guard for test-only controllers later |
| Or extend `AuthorizationModule` | Acceptable if PO prefers one authz module; must not register APP_GUARD or mix customer/platform providers carelessly |

Gate providers on `DCMP_PRISMA_RUNTIME=true` (same as S5-A / S2).

### 5.D Explicit non-goals for S5-B

- No `GET /platform/me` product route  
- No production `PlatformAuthGuard` / JWT / DPoP platform login  
- No `/auth/support/*` changes; no SSA changes  
- No grant/SQL/Prisma/fixture changes  
- No customer guard rewrite beyond optional reciprocal principal-kind checks if separately locked  

---

## 6. Principal validation design

### 6.1 Recommended type (planning only)

```ts
interface VerifiedPlatformAuthContext {
  adminId: string;           // platform_admins.id UUID
  source: 'test_harness';     // S5-B/C: only harness until real authn authorized
  // Future (not S5-B): 'platform_access_token' | …
}
```

Attach as `req.verifiedPlatformAuth` on a platform-capable request type. **Never** write this field from customer DPoP / `verifiedAuth` mapping.

### 6.2 Guard rules

| Input | Result |
| --- | --- |
| No `verifiedPlatformAuth` | Deny |
| `verifiedAuth` present, no platform principal | Deny (customer token ≠ platform) |
| Malformed `adminId` / missing source | Deny |
| `source` not in allowlist for current stage | Deny |
| Valid harness principal + mocked/resolved permissions | Evaluate metadata |

Tenant headers / `tenantClaim` / `organizationId` must have **zero** authorization effect on the platform guard.

### 6.3 Customer `PermissionsGuard` reciprocity

Today: missing `verifiedAuth` → already denies. A platform-only principal on a customer route therefore fails closed without changes.

**Optional hardening (needs PO lock if coded in S5-B):** explicitly reject requests that present `verifiedPlatformAuth` **instead of** or **as substitute for** customer auth on customer guards. Not required for minimum security given current customer guard contract; useful for clearer cross-namespace tests and defense in depth.

---

## 7. Test-only principal recommendation

### Recommendation: **keep S5-B free of production harness code; use test-file injection**

| Approach | Stage | Notes |
| --- | --- | --- |
| **A. Unit / Nest override injection (recommended for S5-B)** | **S5-B** | Tests set `req.verifiedPlatformAuth` on mock `ExecutionContext`, or use Nest `overrideGuard` / test-local `CanActivate` **inside `*.spec.ts` only** (same pattern as S4 `TestVerifiedAuthGuard`). No HTTP header/query/body activation. No production module export of a harness guard. |
| **B. Formal `PlatformTestHarnessAuthGuard` in app modules** | **S5-C** | Only if Nest HTTP test-only controllers need a reusable production-compiled guard. Must hard-require `NODE_ENV === 'test'` at construction **and** refuse to activate otherwise; still must not read client-controlled claims. Prefer keeping this out of default AppModule imports when `NODE_ENV !== 'test'`. |

**Why not fold formal harness into S5-B:** Decision record already deferred “test-only principal injection” past S5-A; shipping a Nest-visible harness guard expands attack surface review without buying product value. Customer S2 unit tests already proved guards without a harness auth module.

**Safety properties for any future S5-C harness:**

1. `NODE_ENV === 'test'` required (fail closed otherwise).  
2. No header / query / body / client JWT claim can create the principal.  
3. Cannot populate `verifiedAuth`.  
4. Cannot run in development/staging/production builds that set `NODE_ENV` incorrectly without also failing closed on missing test-only compile/import gates.  
5. Easy to isolate: live only in test files or test-only Nest modules.

**D-C22-S5-01 Option B** remains satisfied by Approach A for S5-B authorization proofs; Approach B is optional later.

---

## 8. Database privilege limitation and testing strategy

### Limitation (unchanged)

`dcmp_app` has **no** `SELECT` on `platform_admins`, `platform_roles`, `platform_permissions`, `platform_role_permissions`, `platform_admin_role_assignments`. S5-A live resolve → `DATABASE_FAILURE` / `42501`. **D-C22-S5-04 forbids** grants, SECURITY DEFINER, RLS changes, fixtures.

### S5-B testing strategy

| Layer | Strategy | Claims |
| --- | --- | --- |
| **Unit** | Mock `PlatformPermissionResolutionService`; inject `verifiedPlatformAuth` on request stub | Full allow/deny/metadata/principal-kind/audit matrix |
| **Nest integration (optional)** | Test module + test-only controller + mocked resolver + test-file principal | Guard wiring / Reflector / HTTP status mapping — **label as harness/mock** |
| **PostgreSQL** | Optional: call guard/resolver under `dcmp_app` and assert **fail-closed 503** on resolve (deny privilege posture); do **not** claim allow-path | Privilege posture regression only |

**PostgreSQL allow-path proof remains explicitly unavailable** until a separate Product Owner decision authorizes a controlled read path (revising D-C22-S5-04).

---

## 9. Cross-namespace security test matrix

| # | Case | Expected | Layer |
| --- | --- | --- | --- |
| T1 | Customer `verifiedAuth` → platform guard | Denied | Unit (+ Nest mock) |
| T2 | Platform principal → customer `PermissionsGuard` | Denied (no `verifiedAuth`) | Unit |
| T3 | `customer.*` in `@RequirePlatformPermissions` | Rejected at validation | Unit |
| T4 | `platform.*` in `@RequirePermissions` | Rejected (existing S2) | Unit regression |
| T5 | Missing platform principal | Denied | Unit |
| T6 | Invalid / wrong-kind platform principal | Denied | Unit |
| T7 | Missing / malformed platform metadata | Denied | Unit |
| T8 | Valid principal + insufficient permission | 403 + audit | Unit |
| T9 | Valid principal + sufficient permission | Allow | Unit (**mocked resolver**) |
| T10 | Resolver / DB failure | Controlled fail-closed (503) | Unit + optional Postgres deny |
| T11 | Audit sink throws | Original denial preserved | Unit |
| T12 | Two requests → two resolve calls (no cross-request cache) | Pass | Unit |
| T13 | Org/tenant headers do not authorize platform | Denied / ignored | Unit |
| T14 | Customer S1–S4 suites unchanged | Regression green | Existing suites |
| T15 | SSA / support routes unchanged | No Nest platform guard attachment | Review + non-touch confirmation |

Label all allow-path tests **harness/mock**. Do **not** claim full platform authentication E2E.

---

## 10. Unresolved Product Owner decisions

Recommendations are **not** approved until locked.

### D-C22-S5-B-01 — Test principal placement for S5-B

| Field | Value |
| --- | --- |
| **Question** | Should S5-B rely on test-file principal injection only, or also ship a formal `NODE_ENV=test` Nest harness guard? |
| **Recommended choice** | **Test-file injection only in S5-B**; defer formal harness guard to **S5-C** if Nest HTTP test controllers need it. |
| **Security impact** | Minimizes production-compiled bypass surface; still allows full unit proof of guard semantics. |
| **Simpler alternative** | Same as recommended. |

### D-C22-S5-B-02 — Platform denial audit category

| Field | Value |
| --- | --- |
| **Question** | Should platform guard denials reuse `AUTHZ_DENIAL` or introduce `PLATFORM_AUTHZ_DENIAL`? |
| **Recommended choice** | Reuse **`AUTHZ_DENIAL`** with detail distinguishing `principalKind: 'platform'` (matches S3 in-process sink; least churn). |
| **Security impact** | Low — audit must remain fail-open-for-write / fail-closed-for-authz. |
| **Simpler alternative** | New category if ops filtering needs hard separation later. |

### D-C22-S5-B-03 — Accept mock-only allow-path for S5-B acceptance

| Field | Value |
| --- | --- |
| **Question** | Is S5-B acceptance allowed without live PostgreSQL platform graph allow-path? |
| **Recommended choice** | **Yes** — unit/Nest-mock allow-path + optional Postgres privilege-deny regression; preserve D-C22-S5-04. |
| **Security impact** | Does not weaken production fail-closed posture; defers live graph proof to a future grant/read-path decision. |
| **Simpler alternative** | Block S5-B until grants authorized (delays boundary enforcement code unnecessarily). |

### D-C22-S5-B-04 — Reciprocal customer-guard hardening

| Field | Value |
| --- | --- |
| **Question** | Should S5-B add explicit customer `PermissionsGuard` rejection when only a platform principal is present (beyond missing `verifiedAuth`)? |
| **Recommended choice** | **Defer** — current customer guard already denies; keep S5-B platform-only to minimize blast radius. |
| **Security impact** | Low if deferred; clearer errors if added. |
| **Simpler alternative** | Document-only + T2 unit test on current behavior. |

---

## 11. Exact implementation stages (planning)

### S5-B (recommended minimum after coding authorization)

1. Platform metadata types + validation (`PLATFORM_PERMISSION_KEYS`, reject `customer.*`).  
2. `@RequirePlatformPermissions` decorator.  
3. Platform guard errors + `PlatformPermissionsGuard` consuming S5-A.  
4. Module export (no APP_GUARD; no product routes).  
5. Unit tests for §9 matrix (mocked resolver + injected principal on request).  
6. Optional Nest test-module with test-only controller + mocked resolver.  
7. Optional Postgres: privilege-deny / 503 fail-closed only.  
8. Execution report; confirm S1–S4 untouched.

### S5-C (separate authorization — if needed)

- Formal test-harness principal establishment (`NODE_ENV=test` only), and/or  
- Authn-only `GET /platform/me` under D-C22-S5-02 (still no real production login under Option B).

### Later (separate PO)

- Controlled `dcmp_app` read path for platform tables (revises D-C22-S5-04)  
- Real platform authentication (Option A)  
- Support-route Nest classification (D-C22-S5-03)  

---

## 12. Audit behavior

| Rule | Design |
| --- | --- |
| When | On platform authz denials (missing/invalid metadata, permission denied, principal rejected if auditable) |
| Sink | Existing `AuthAuditService.record` |
| Category | Pending **D-C22-S5-B-02** (recommend `AUTHZ_DENIAL`) |
| Payload | No tokens/secrets; no full effective permission dump; include reason, mode, required keys, requestId if present, `principalKind: 'platform'`, `adminId` only if already validated |
| Failure | Catch audit errors; **still throw denial** (mirror customer `safeRecordAuthzDenial`) |

---

## 13. Explicit authorization boundary

| This preflight allows | This preflight forbids |
| --- | --- |
| Planning + PO decision requests for S5-B | Any S5-B/S5-C application or test coding |
| Recommending designs | Treating recommendations as locked |
| Preserving S5-A / S1–S4 / D-C22-S5-01…04 | Grant/SQL/Prisma/fixture/SSA/env/Git/AWS changes |
| | Product `GET /platform/me`, real platform login, APP_GUARD |

**S5-B coding requires a separate Product Owner implementation authorization record** after conditions in §1 / locks in §10.

---

## Final verdict

### **READY WITH CONDITIONS**

Technically ready for Product Owner to lock §10 decisions and issue **S5-B implementation authorization** for decorator + guard + mock/unit (and optional Nest mock) tests only.

---

## Stop

Preflight complete. **Do not** implement S5-B or S5-C until separately and explicitly authorized.
