# Phase 2.2 Milestone C2.2-S5 — Platform Authorization Boundary Preflight Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Mode | **READ-ONLY** inspection and planning |
| Milestone stage | C2.2 → S5 — Platform Authorization Boundary |
| Prior stages | S1 accepted with limitations; S2 **PASS**; S3 **PASS WITH LIMITATIONS**; S4 **PASS WITH LIMITATIONS** |
| Design locks preserved | D-C22-01…07; S1–S4 approvals; C2.1b platform catalogue/mappings |
| Implementation | **Not performed / not authorized by this document** |
| **Executive verdict** | **READY WITH CONDITIONS** |

---

## 1. Executive verdict

### **READY WITH CONDITIONS**

Customer authz (S1–S4) is stable enough to design a **separate** platform authorization boundary per **D-C22-06**. Platform RBAC tables and locked C2.1b platform mappings exist. Nest **platform authentication, platform guards, and platform permission resolution are absent**.

**Conditions before S5 implementation authorization:**

1. Product Owner must lock **platform authentication mechanism** (see §6 D-C22-S5-01). `platform_admins` has **no** `password_hash` / session model today — a real login path may require separately authorized schema work, or S5 must start with a constrained test/harness principal strategy.
2. Product Owner must lock the **S5 pilot route** and required platform permission key (see §6 D-C22-S5-02).
3. Product Owner must decide whether **`/auth/support/*` enters S5** or remains explicitly deferred while staying fail-closed / SSA-bound (see §6 D-C22-S5-03).
4. Confirm **no schema/grant/RLS/catalogue changes** in the first S5 coding authorization unless a follow-on decision explicitly allows credential/session tables.

This preflight **does not authorize** S5 coding.

**Note on Master Plan document:** `docs/DCMP_AI_Implementation_Master_Plan_v1.0.docx` was **not found** in the workspace. Preflight relied on `doc/PHASE_2_2_READINESS_AND_IMPLEMENTATION_PLAN.md`, C2.2 decision register, D-C22-06 record, S1–S4 execution/decision docs, and live code.

---

## 2. Current implementation inventory

### 2.1 Customer path (complete for C2.2 customer pilot)

| Component | State |
| --- | --- |
| Customer DPoP + `DpopBoundAuthGuard` | Live |
| `verifiedAuth` + `trustedTenantFromVerifiedAuth` | Live |
| `CustomerPermissionResolutionService` | Live (S1; S4 additive roles+permissions) |
| `@RequirePermissions` + `PermissionsGuard` | Live (customer keys only; rejects `platform.*`) |
| `GET /roles` pilot | Live (S3) |
| `/auth/me` enrichment | Live (S4; customer roles/permissions; no platform fields) |
| Authz denial audit `AUTHZ_DENIAL` | Live (S3; in-process `AuthAuditService`) |
| `isPlatformAdmin` on customer `AuthUser` | Hardcoded `false` |

### 2.2 Platform Nest surface — largely absent

| Component | Live state |
| --- | --- |
| `PlatformAdminModule` | **Empty placeholder** (no controllers/providers) |
| Platform login / token mint | **Absent** |
| Platform guard / `verifiedPlatformAuth` | **Absent** |
| Platform permission resolver | **Absent** |
| Platform `@RequirePlatformPermissions` (or equivalent) | **Absent** |
| `apps/platform-admin` API client | Stub expects **`Authorization: Bearer`** (not customer DPoP) — implies separate auth model in product intent, not implemented in backend |

### 2.3 Platform data model & catalogue (present; not wired to Nest authz)

| Model | Purpose |
| --- | --- |
| `platform_admins` | Identity: `email`, `display_name`, `is_active` — **no credential/session columns** |
| `platform_roles` | Global role codes (e.g. `PLATFORM_SUPER_ADMIN`, …) |
| `platform_permissions` | `platform.*` keys |
| `platform_role_permissions` | Role → permission |
| `platform_admin_role_assignments` | Admin → role |
| `platform_admin_audit_logs` | Platform admin audit table (no Nest writer for authz deny) |

C2.1b locked platform mappings (S18) and shared-types `PLATFORM_PERMISSION_KEYS` / `PlatformRole` enums exist. `dcmp_app` privilege posture historically **cannot** mutate platform mappings (read/authz only for app role).

### 2.4 SSA / support path (exists; not Nest-guarded)

| Item | State |
| --- | --- |
| `SupportSessionController` (`/api/v1/auth/support/*`) | Live when `AUTH_STORE_DRIVER=postgres` |
| Nest `@UseGuards` on support routes | **None** — body carries `adminId`; service/SQL/SSA crypto enforce flow |
| SSA mint/open/replay/revoke tests | Present (Phase 2.1.20+) |
| D-C22-06 rule | Platform permissions alone must **not** bypass SSA for customer-content access |

Support routes are **not** a completed platform authz implementation. S5 must not treat them as “platform RBAC done.”

### 2.5 Namespace separation already partially enforced (customer side)

- Customer metadata validation **rejects** `platform.*` keys on `@RequirePermissions`.
- Customer resolver returns only `customer.*` keys.
- Customer `/auth/me` must not add platform fields (D-C22-04 / S4).

Missing: reciprocal enforcement that platform metadata rejects `customer.*`, and that customer DPoP cannot satisfy a platform guard.

---

## 3. Existing security boundaries (preserve)

| Boundary | Rule |
| --- | --- |
| Customer auth | DPoP-bound AT + live session → `verifiedAuth` |
| Customer authz | PostgreSQL `user_roles` graph; no JWT roles/permissions; no cross-request cache |
| Tenant | Trusted org from verified auth; RLS GUC via `TenantTransactionService` |
| Platform catalogue | Separate tables; separate `platform.*` keys |
| Fail closed | Platform requests denied until platform path implemented/validated (D-C22-06 §10) |
| SSA | Mandatory for support access to customer content |
| No APP_GUARD | Customer/platform guards remain **local** / opt-in |
| No admin product | D-C22-06 forbids broad platform user-management / admin product in C2.2 |

---

## 4. Proposed minimum architecture

Avoid a generalized multi-principal framework. Prefer a **small platform-specific parallel** to S1–S3.

```
Platform request
  → PlatformAuthGuard (establishes verifiedPlatformAuth ONLY)
  → PlatformPermissionsGuard
       @RequirePlatformPermissions({ mode: 'allOf'|'anyOf', permissions: ['platform.…'] })
       → PlatformPermissionResolutionService
            platform_admin_role_assignments → platform_roles → platform_role_permissions → platform_permissions
  → Handler (pilot route)
```

### 4.1 Principal establishment (authn)

| Requirement | Recommendation (not locked) |
| --- | --- |
| Separate from customer DPoP | Do **not** reuse `DpopBoundAuthGuard` / customer session store as platform identity |
| Explicit platform principal | `req.verifiedPlatformAuth = { adminId, source }` — never populated from customer `verifiedAuth` |
| Token shape | Align with platform-admin stub: **Bearer** platform access token with distinct `iss`/`aud`/`type` (e.g. `platform_access`); **no** customer `orgId` authorization meaning |
| Credential store | **Blocking gap:** `platform_admins` lacks password/session fields — see §6 D-C22-S5-01 |

### 4.2 Authorization

| Piece | Recommendation |
| --- | --- |
| Resolver | `PlatformPermissionResolutionService.resolveEffectivePermissionKeys({ adminId })` reading **only** platform tables |
| Metadata | `@RequirePlatformPermissions` validating **only** `platform.*` catalogue keys; reject `customer.*` |
| Guard | Fail closed: missing platform principal; wrong principal kind; missing/invalid metadata; missing permissions; DB failure → deny/503 |
| Cross-namespace | Customer `PermissionsGuard` must reject platform principals; Platform guard must reject customer `verifiedAuth` |
| Caching | Follow D-C22-03: no cross-request permission cache |
| Audit | Emit `AUTHZ_DENIAL` (or platform-specific category) via existing `AuthAuditService`; audit failure must not allow |

### 4.3 What not to build in minimal S5

- Platform admin UI / user CRUD / role-assignment APIs  
- Global `APP_GUARD`  
- Merging platform fields into customer `/auth/me`  
- Using customer `PermissionsGuard` with platform keys  
- Weakening SSA or auto-granting content access from platform roles  

### 4.4 Pilot recommendation (pending PO lock)

**Recommended pilot (subject to D-C22-S5-02):**

| Item | Suggestion |
| --- | --- |
| Route | `GET /api/v1/platform/me` (or `/platform/session`) under `PlatformAdminModule` |
| Permission | Authn-only for “me” **or** `allOf: ['platform.dashboard.read']` — **PO must choose** |
| Response | Platform admin id + assigned platform role names + effective `platform.*` keys (mirror customer S4 shape; **no** customer tenant fields) |
| Alternative pilot | Single read-only `GET /platform/organizations` requiring `platform.organizations.read` — more product surface; prefer `/platform/me` first |

Support SSA routes should **not** be the S5 RBAC pilot unless PO explicitly expands scope (D-C22-S5-03).

---

## 5. Route classification (current → S5 intent)

| Route class | Examples | Today | S5 intent |
| --- | --- | --- | --- |
| Customer authn | `/auth/login`, refresh, logout | Customer DPoP | Unchanged |
| Customer authz pilot | `GET /roles` | Customer guard + `customer.roles.read` | Unchanged; platform token → deny |
| Customer self context | `GET /auth/me` | Customer DPoP + customer graph | Unchanged; no platform fields |
| Support/SSA | `/auth/support/*` | No Nest authz guard; SSA service | Fail closed for “platform RBAC complete”; SSA preserved; guard classification = PO decision |
| Platform placeholder | `PlatformAdminModule` | Empty | Host S5 pilot + guards |
| Unclassified customer modules | orgs/users/… placeholders | Often unguarded | Out of S5; remain non-platform |

---

## 6. Required Product Owner decisions (unresolved)

Recommendations are **not** approved until locked.

### D-C22-S5-01 — Platform authentication mechanism

| Field | Value |
| --- | --- |
| **Question** | How are platform principals authenticated and sessions/tokens established in C2.2-S5? |
| **Recommended choice** | **Option A (preferred for security clarity):** Separate platform Bearer JWT (distinct issuer/audience) minted after platform-admin credential verification; never accept customer DPoP as platform identity. **Option B (implementation-first authz proof):** `NODE_ENV=test` harness principal only for S5 authz tests, with production platform routes fail-closed until a follow-on auth stage. |
| **Security / product impact** | `platform_admins` has no password/session columns — Option A likely needs **separately authorized** schema or an external IdP decision. Option B proves cross-namespace deny/allow without shipping incomplete login. |
| **Simpler alternative** | Option B first, then Option A under a dedicated “S5-auth” authorization. |

### D-C22-S5-02 — S5 pilot route and permission metadata

| Field | Value |
| --- | --- |
| **Question** | Which single platform route is the S5 pilot, and is it authn-only or permission-gated? |
| **Recommended choice** | `GET /api/v1/platform/me` returning platform identity + roles + effective `platform.*` keys; **authn-only** (parallel to customer `/auth/me` policy), **or** require `platform.dashboard.read` if PO wants guard exercise on first route. |
| **Impact** | Defines first allow-path test; avoids admin product scope. |
| **Simpler alternative** | Authn-only `/platform/me` + a tiny internal test controller for permission deny/allow in Nest tests only (not product API). |

### D-C22-S5-03 — Support/SSA routes in S5 scope

| Field | Value |
| --- | --- |
| **Question** | Does S5 attach platform Nest guards to `/auth/support/*`, or defer support-route classification? |
| **Recommended choice** | **Defer** Nest platform guards on support routes in first S5 coding auth; keep SSA mandatory; document that support HTTP remains outside “platform RBAC complete.” |
| **Impact** | Avoids conflating SSA with platform catalogue checks; reduces blast radius. |
| **Simpler alternative** | Only add “reject customer DPoP as sufficient for support admin actions” checks without full RBAC wiring. |

### D-C22-S5-04 — Schema / credential persistence (if Option A)

| Field | Value |
| --- | --- |
| **Question** | Are platform credential and/or session tables authorized for S5? |
| **Recommended choice** | **No by default** (preserve D-C22-06 exclusion of schema changes). If Option A is chosen, issue a **separate** schema authorization with exact columns/grants. |
| **Impact** | Prevents silent migrations; keeps S5 focused on authz boundary. |
| **Simpler alternative** | External IdP / existing secrets manager — still needs PO design lock. |

---

## 7. Detailed test matrix

### 7.1 Layers

| Layer | Purpose |
| --- | --- |
| Unit | Metadata validation; principal-kind checks; evaluator; resolver pure logic; audit fail-open |
| Integration (Postgres) | Platform graph resolution against `dcmp_c2_rbac` mappings; cross-namespace denies |
| HTTP / Nest | Pilot route allow/deny with platform vs customer credentials |
| Full E2E | Only after real platform login exists (D-C22-S5-01 Option A); do not claim E2E with harness-only principals |

### 7.2 Required proof cases

| # | Case | Expected |
| --- | --- | --- |
| T1 | Customer DPoP AT on platform pilot route | **Denied** (401/403) — not treated as platform principal |
| T2 | Platform principal on customer `GET /roles` | **Denied** — customer guard rejects non-customer principal |
| T3 | Missing platform principal on platform route | **Denied** |
| T4 | Invalid / expired / wrong-audience platform token | **Denied** |
| T5 | Valid platform principal **without** required platform permission | **403** |
| T6 | Valid platform principal **with** required permission | **200** on authorized pilot only |
| T7 | `@RequirePlatformPermissions` with `customer.*` key | Reject at decoration/validation (fail closed) |
| T8 | `@RequirePermissions` with `platform.*` key | Already rejected (customer path) — regression |
| T9 | Customer effective permissions cannot satisfy platform metadata | Deny |
| T10 | Platform effective permissions cannot satisfy customer metadata | Deny |
| T11 | Spoofed tenant / org headers cannot grant platform authz | Deny / ignored |
| T12 | Platform role alone cannot open customer content without SSA | SSA still required; content path denied without grant |
| T13 | Platform resolver DB failure | Fail closed (503 / controlled deny) — not empty allow |
| T14 | Authz denial audit sink throws | Response remains deny |
| T15 | No cross-request platform permission cache | Two requests → two resolutions |
| T16 | Customer `/auth/me` still has no platform fields | Regression |
| T17 | JWT/customer AT still has no permission snapshots | Regression |

Fixtures: prefer existing C2.1b platform mappings on `dcmp_c2_rbac`; do **not** mutate catalogues. Platform admin identity fixtures for allow-tests may need PO-authorized seed strategy if not present.

---

## 8. Risks and dependencies

| Risk | Mitigation |
| --- | --- |
| No platform credentials in schema | Lock D-C22-S5-01/04 before coding login |
| Conflating SSA with platform RBAC | Keep support routes out of first pilot; preserve SSA |
| Reusing customer DPoP for platform | Explicit separate guard + token type/iss/aud |
| Expanding into admin product | Hard scope exclusions in S5 authorization record |
| APP_GUARD global enablement | Forbidden; local guards only |
| Catalogue/mapping drift | Read-only use of locked C2.1b platform sets |
| Support routes unauthenticated at Nest layer | Document as known gap; do not claim fixed by S5 unless scoped |
| Dependency on S1–S4 | Customer path must remain intact; no rewrites |

**Dependencies:** S1–S4 accepted; D-C22-06; C2.1b platform catalogue/mappings on allowlisted DB; PO locks §6; separate S5 implementation authorization.

---

## 9. Exact implementation stages (recommended after PO locks)

Stages below are a **plan only**. Each still needs explicit coding authorization.

### S5-A — Platform permission resolution (read-only)

- `PlatformPermissionResolutionService` over platform tables  
- Unit + postgres tests for keys/roles; active admin checks  
- No HTTP routes required  

### S5-B — Platform metadata + guard (local)

- `@RequirePlatformPermissions` + `PlatformPermissionsGuard`  
- Principal-kind enforcement; deny customer `verifiedAuth`  
- Denial audit; no APP_GUARD  

### S5-C — Principal establishment (per D-C22-S5-01)

- PlatformAuthGuard + token verification **or** test harness principal  
- Fail closed for customer tokens on platform routes  

### S5-D — Pilot route

- Minimal `GET /platform/me` (or locked alternative) in `PlatformAdminModule`  
- Contract tests + cross-namespace HTTP matrix  

### S5-E — SSA non-bypass proof

- Tests proving platform permission alone cannot access customer content without SSA  
- No SSA redesign  

### S5-F — (Optional follow-on) Real platform login/session persistence

- Only if D-C22-S5-01 Option A + schema/IdP authorization granted  

**Do not** start S6 full milestone acceptance until S5 allow/deny matrix for platform boundary is evidenced.

---

## 10. Explicit implementation authorization boundary

| This preflight allows | This preflight forbids |
| --- | --- |
| Planning and PO decision requests for S5 | Any S5 application/test/schema coding |
| Documentation of gaps and recommendations | Treating recommendations as locked decisions |
| Preserving S1–S4 / D-C22-01…07 | Weakening SSA; APP_GUARD; admin product; customer path rewrites |
| | Git / `.env` / AWS / fixture / SQL / Prisma changes |

**S5 coding requires a separate Product Owner implementation authorization record** (and the §6 locks, or an explicit decision to proceed with harness-only principals).

---

## Final verdict

### **READY WITH CONDITIONS**

Technically ready to seek Product Owner **decision locks** (§6) and then a dedicated **S5 implementation authorization**. Not ready to code until authentication mechanism, pilot route, and support-route scope are locked (and schema implications acknowledged).

---

## Stop

Preflight complete. **Do not** implement platform authentication or authorization until separately and explicitly authorized.
