# Phase 2.2 Milestone C2.2 — Product Owner Decision Register (S0)

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Purpose | Record C2.2-S0 Product Owner decisions for RBAC runtime authorization design |
| Companion preflight | `doc/PHASE_2_2_MILESTONE_C2_2_RBAC_RUNTIME_PREFLIGHT_REPORT.md` |
| Implementation (S0 alone) | **Not authorized** by S0 design locks alone — later stages required separate PO authorizations (see § Stage implementation authorization) |
| Status | **7 of 7 proposed S0 decisions locked** (D-C22-01 through D-C22-07). C2.2-S0 design lock complete. Subsequent S1–S5 / D-lite stages were separately authorized and executed. Master Plan Phase 2 **closed** 27 November 2026 (**D-MP-P2-CLOSE**). |

---

## Relationship to prior decisions

The following remain **LOCKED** and unchanged by this register:

- C2 catalogue / stage decisions **D1–D8** (`doc/PHASE_2_2_MILESTONE_C2_PRODUCT_OWNER_DECISIONS.md`)
- Mapping decisions **D-C21B-01…17**
- Security model **D-C21B-B1-A**
- Isolated implementation authorization **D-C21B-IMPL** (does not authorize C2.2)

---

## Locked decisions

| Decision ID | Locked outcome | Locked at |
| --- | --- | --- |
| **D-C22-01** | Support **both** explicit evaluation modes: `allOf` (AND) and `anyOf` (OR). Mode must be explicit; do not silently infer when metadata is missing or ambiguous. | 2026-11-24 |
| **D-C22-02** | **YES — strict default-deny.** Protected routes under the authorization system must declare permission metadata; missing/ambiguous metadata fails closed; public routes must be explicitly marked; no silent skip of authz checks; classify existing routes before enabling strict enforcement. | 2026-11-24 |
| **D-C22-03** | **No cross-request permission caching in C2.2.** Resolve effective permissions from PostgreSQL per guarded sensitive request via `TenantTransactionService`; no JWT permission snapshots; request-local reuse only; future caching requires a separate PO decision. | 2026-11-24 |
| **D-C22-04** | `/auth/me` includes identity, org context, assigned customer roles (`user_roles` / D3), and complete effective permission keys from PostgreSQL; no separate permissions endpoint in C2.2; no permission snapshots in access tokens; follows D-C22-03; UI may use returned permissions; backend guards remain authoritative; platform fields deferred to D-C22-06. | 2026-11-24 |
| **D-C22-05** | Initial pilot: customer-only, read-only `GET /roles` on existing `RolesModule`; explicit permission metadata; `allOf`; authz-deny audit; Org A/B isolation; no writes, no platform, no global rollout. **Pilot key acknowledgement (2026-11-24): `customer.roles.read` APPROVED / LOCKED** — key only; does not authorize implementation. | 2026-11-24 |
| **D-C22-06** | Separate platform authentication path, independent of customer auth; separate platform RBAC catalogue; no cross-namespace permissions; platform requests fail closed until implemented/validated; SSA remains mandatory for support-content access. | 2026-11-24 |
| **D-C22-07** | **Exclude** role-assignment and role-management write APIs from C2.2; consume existing `user_roles`; defer role management to a later milestone requiring separate PO authorization. | 2026-11-24 |

---

## D-C22-01 — `@RequirePermissions` evaluation semantics

| Field | Value |
| --- | --- |
| **Status** | **LOCKED — APPROVED** |
| **Locked date** | 2026-11-24 |
| **Topic** | `@RequirePermissions` evaluation semantics |
| **Authority** | Explicit Product Owner approval recorded in conversation and `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-01_DECISION_RECORD_REPORT.md` |
| **Implementation authorized** | **No** — design lock only; C2.2-S1+ requires separate authorization |

### Approved semantics

The Product Owner approves supporting **both** permission evaluation modes explicitly:

1. **`allOf`** — AND semantics. The authenticated principal must possess **every** listed permission.
2. **`anyOf`** — OR semantics. The authenticated principal must possess **at least one** listed permission.

### Contract rules

- The decorator/API contract must make the selected evaluation mode **explicit**.
- Do **not** silently infer an evaluation mode when permission metadata is missing or ambiguous.
- Ambiguous or missing mode metadata must **fail closed** (deny), consistent with default-deny authorization design.

### Explicitly not decided by D-C22-01

- D-C22-01 does not itself decide strict route-metadata policy (see **D-C22-02**, locked separately).
- D-C22-01 does not itself decide permission-caching policy (see **D-C22-03**, locked separately).
- D-C22-01 does not itself decide `/auth/me` payload policy (see **D-C22-04**, locked separately).
- D-C22-01 does not itself decide the pilot route set (see **D-C22-05**, locked separately).
- D-C22-01 does not itself decide the platform principal authentication model (see **D-C22-06**, locked separately).
- D-C22-01 does not itself decide role-assignment API scope (see **D-C22-07**, locked separately).
- No implementation of guards, resolvers, `/auth/me` enrichment, or database changes is authorized by this decision alone.

**Preservation note:** D-C22-01 approved semantics (`allOf` / `anyOf`, explicit mode) are **unchanged** by D-C22-02 through D-C22-07.

---

## D-C22-02 — Strict authorization metadata / default-deny mode

| Field | Value |
| --- | --- |
| **Status** | **LOCKED — APPROVED** |
| **Locked date** | 2026-11-24 |
| **Topic** | Strict authorization metadata / default-deny mode |
| **Authority** | Explicit Product Owner approval recorded in conversation and `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-02_DECISION_RECORD_REPORT.md` |
| **Implementation authorized** | **No** — design lock only; C2.2-S1+ requires separate authorization |

### Approved outcome

**YES — strict default-deny.**

### Exact approved rules

1. Every protected route registered under the authorization system must explicitly declare permission metadata.
2. A protected route with missing or ambiguous permission metadata must fail closed and deny access.
3. Public routes must be explicitly marked public.
4. Authentication and authorization guards must never silently skip required authorization checks.
5. Existing authentication-only routes must be reviewed and classified before strict enforcement is enabled.
6. Do not automatically classify existing routes as public or protected without examining their intended access requirements.
7. Preserve D-C22-01:
   - `allOf` = AND.
   - `anyOf` = OR.
   - Evaluation mode must be explicit.

### Explicitly not decided by D-C22-02

- D-C22-02 does not itself decide permission-caching policy (see **D-C22-03**, locked separately).
- D-C22-02 does not itself decide `/auth/me` payload policy (see **D-C22-04**, locked separately).
- D-C22-02 does not itself decide the pilot route set (see **D-C22-05**, locked separately).
- D-C22-02 does not itself decide the platform principal authentication model (see **D-C22-06**, locked separately).
- D-C22-02 does not itself decide role-assignment API scope (see **D-C22-07**, locked separately).
- No guard/decorator implementation, database changes, or C2.2-S1 coding is authorized by this decision alone.

**Preservation note:** D-C22-02 approved rules are **unchanged** by D-C22-03 through D-C22-07.

---

## D-C22-03 — Permission caching policy for C2.2

| Field | Value |
| --- | --- |
| **Status** | **LOCKED — APPROVED** |
| **Locked date** | 2026-11-24 |
| **Topic** | Permission cache: forbidden vs short TTL with invalidation |
| **Authority** | Explicit Product Owner approval recorded in conversation and `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-03_DECISION_RECORD_REPORT.md` |
| **Implementation authorized** | **No** — design lock only; C2.2-S1+ requires separate authorization |

### Approved outcome

**No cross-request permission caching in C2.2.**

### Exact approved rules

1. **No cross-request permission caching:** Effective permissions must not be cached across separate HTTP requests in C2.2.
2. **Database-backed authorization:** Resolve effective permissions from PostgreSQL for every guarded sensitive request.
3. **Tenant transaction context:** Use the existing `TenantTransactionService` and its tenant-scoped transaction for customer permission resolution.
4. **No JWT permission snapshots:** Do not authorize requests using permission snapshots stored in access tokens or other potentially stale authentication claims.
5. **Request-local reuse:** Reusing a permission-resolution result within the same HTTP request is acceptable, provided it cannot survive into another request.
6. **Future caching:** Distributed or cross-request caching may be considered later only through a separate Product Owner decision that explicitly defines cache invalidation, permission revocation, and consistency guarantees.

### Explicitly not decided by D-C22-03

- D-C22-03 does not itself decide `/auth/me` payload policy (see **D-C22-04**, locked separately).
- D-C22-03 does not itself decide the pilot route set (see **D-C22-05**, locked separately).
- D-C22-03 does not itself decide the platform principal authentication model (see **D-C22-06**, locked separately).
- D-C22-03 does not itself decide role-assignment API scope (see **D-C22-07**, locked separately).
- No resolver/guard implementation, database changes, or C2.2-S1 coding is authorized by this decision alone.

**Preservation note:** D-C22-01 and D-C22-02 remain **LOCKED** and unchanged. D-C22-03 approved rules are **unchanged** by D-C22-04 through D-C22-07.

---

## D-C22-04 — `/auth/me` response contract

| Field | Value |
| --- | --- |
| **Status** | **LOCKED — APPROVED** |
| **Locked date** | 2026-11-24 |
| **Topic** | `/auth/me` payload shape (full keys vs roles + separate endpoint) |
| **Authority** | Explicit Product Owner approval recorded in conversation and `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-04_DECISION_RECORD_REPORT.md` |
| **Implementation authorized** | **No** — design lock only; C2.2-S1+ requires separate authorization |

### Approved outcome

Include assigned roles and the complete effective permission key list directly in `/auth/me`. Do **not** create a separate permissions endpoint in C2.2. Do **not** include permission snapshots in access tokens.

### Exact approved rules

1. `/auth/me` must return the authenticated user's identity and session context.
2. It must include the active organization context.
3. It must include the user's assigned customer roles, resolved from the authoritative `user_roles` graph, consistent with D3.
4. It must include the complete effective customer permission key list resolved from PostgreSQL.
5. Do not create a separate permissions endpoint in C2.2.
6. Do not include permission snapshots or full permission arrays in access tokens.
7. Permission resolution must follow D-C22-03:
   - Resolve from PostgreSQL for every `/auth/me` request.
   - Use the existing `TenantTransactionService` and tenant-scoped transaction.
   - Do not use cross-request permission caching.
   - Request-local reuse is allowed only within that request.
8. The frontend may use returned permissions to control UI visibility, but backend authorization guards remain authoritative.
9. Do not add platform-specific identity or permission fields as part of this decision. Platform principal handling remains subject to D-C22-06.

### Illustrative response shape (not a final implementation contract)

The following JSON is **illustrative only**. It does **not** settle additional DTO details, optional fields, error responses, or platform identity semantics. Actual permission values are dynamically resolved from the database and depend on the user's current role assignments.

```json
{
  "sub": "user-id",
  "orgId": "organization-id",
  "sid": "session-id",
  "roles": [
    "ORG_ADMIN"
  ],
  "permissions": [
    "organization.read",
    "organization.update",
    "users.read"
  ]
}
```

### Explicitly not decided by D-C22-04

- D-C22-04 does not itself decide the pilot route set (see **D-C22-05**, locked separately).
- D-C22-04 does not itself decide the platform principal authentication model (see **D-C22-06**, locked separately).
- D-C22-04 does not itself decide role-assignment API scope (see **D-C22-07**, locked separately).
- No `/auth/me` implementation, DTO/OpenAPI changes, guard/resolver coding, database changes, or C2.2-S1 work is authorized by this decision alone.

**Preservation note:** D-C22-01, D-C22-02, and D-C22-03 remain **LOCKED** and unchanged. D-C22-04 approved rules are **unchanged** by D-C22-05 through D-C22-07.

---

## D-C22-05 — Pilot route set for first guard wiring

| Field | Value |
| --- | --- |
| **Status** | **LOCKED — APPROVED** |
| **Locked date** | 2026-11-24 |
| **Topic** | Pilot route set for first guard wiring |
| **Authority** | Explicit Product Owner approval recorded in conversation and `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-05_DECISION_RECORD_REPORT.md` |
| **Implementation authorized** | **No** — design lock only; C2.2-S1+ requires separate authorization |

### Approved outcome

Use **one** customer-only, read-only **`GET /roles`** route as the initial authorization pilot.

### Pilot route

| Field | Value |
| --- | --- |
| HTTP method | `GET` |
| Route | `/roles` |
| Module | Existing `RolesModule` |
| Principal type | Customer principal only |
| Operation | Read-only |
| Scope | Minimal pilot for C2.2 authorization enforcement |

### Authorization requirements

1. The route must require explicit permission metadata.
2. The permission must belong to the approved customer permission catalogue.
3. The exact permission key and its role mapping must be verified against the authoritative C2.1 catalogue and mapping records before implementation. Do **not** invent or assume a permission key. Source-of-truth references include `doc/PHASE_2_2_MILESTONE_C2_1B_FINAL_MAPPING_LOCK.md` and related C2.1 catalogue / D-C21B decision records.
   - **Historical note (as originally locked):** D-C22-05 initially deferred selection of a specific permission key pending C2.1 verification.
   - **Follow-on acknowledgement (2026-11-24):** see **Pilot permission-key acknowledgement** below — `customer.roles.read` is now **APPROVED / LOCKED** as the exact pilot key. This acknowledgement does **not** authorize implementation.
4. Use `allOf` evaluation semantics, consistent with D-C22-01.
5. Unauthorized customer users must receive an authorization denial.
6. Authorization-denial events must be audited.
7. Tenant isolation between Organization A and Organization B must be validated.

### Pilot permission-key acknowledgement (D-C22-05 follow-on)

| Field | Value |
| --- | --- |
| **Status** | **APPROVED / LOCKED** |
| **Locked date** | 2026-11-24 |
| **Approved key** | **`customer.roles.read`** |
| **Scope** | Exact permission metadata for the customer-only, read-only `GET /roles` C2.2 pilot |
| **Authority** | Explicit Product Owner approval; recorded in `doc/PHASE_2_2_MILESTONE_C2_2_S1_PERMISSION_KEY_APPROVAL_REPORT.md` |
| **Implementation authorized** | **No** — confirms the permission key only |

Constraints of this acknowledgement:

- Does **not** authorize C2.2-S1 or later implementation.
- Does **not** authorize database configuration, fixture creation, migrations, grants, RLS changes, or catalogue/mapping changes.
- Does **not** expand the pilot beyond D-C22-05 route/scope limits.
- Does **not** approve `customer.roles.manage` or any write APIs.

### Explicit exclusions

- No create, update, or delete routes.
- No role-assignment or role-unassignment APIs.
- No platform routes.
- No global guard rollout across all controllers.
- No platform principal implementation.
- No resource-scope evaluators from C2.3+.
- No expansion of the pilot beyond `GET /roles` without a separate Product Owner decision.

### Existing decision constraints (preserved)

- **D-C22-01:** Explicit `allOf` and `anyOf` semantics (pilot uses `allOf`).
- **D-C22-02:** Strict default-deny and explicit route metadata.
- **D-C22-03:** No cross-request permission caching; PostgreSQL resolution per guarded sensitive request.
- **D-C22-04:** `/auth/me` returns identity, organization, roles, and effective permission keys; no separate permissions endpoint or access-token permission snapshots.

Platform principal authentication is governed by **D-C22-06** (locked separately). Role-assignment API scope is governed by **D-C22-07** (locked separately).

### Explicitly not decided by D-C22-05 (and its key acknowledgement)

- D-C22-05 does not itself decide the platform principal authentication model (see **D-C22-06**, locked separately).
- D-C22-05 does not itself decide role-assignment API scope (see **D-C22-07**, locked separately).
- No route implementation, guard wiring, database changes, Nest Prisma env configuration, fixture provisioning, or C2.2-S1 coding is authorized by D-C22-05 or the pilot-key acknowledgement alone.
- D-C22-05 remains **customer-only**; it is **not** expanded to platform principals, platform routes, or role-management write APIs.

**Preservation note:** D-C22-01 through D-C22-04 remain **LOCKED** and unchanged. D-C22-05 approved pilot route/scope is **unchanged** by D-C22-06, D-C22-07, and the 2026-11-24 key acknowledgement (key acknowledgement fills only the previously deferred key selection).

---

## D-C22-06 — Platform principal authentication model for C2.2

| Field | Value |
| --- | --- |
| **Status** | **LOCKED — APPROVED** |
| **Locked date** | 2026-11-24 |
| **Topic** | Platform principal authentication model for C2.2 |
| **Authority** | Explicit Product Owner approval recorded in conversation and `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-06_DECISION_RECORD_REPORT.md` |
| **Implementation authorized** | **No** — design lock only; platform auth/authz implementation and C2.2-S1+ require separate authorization |

### Approved outcome

Use a **separate platform authentication path**, independent of the existing customer authentication path.

### Authentication boundary

1. Platform principals must use a separate platform authentication path in C2.2.
2. Existing customer authentication remains unchanged.
3. A customer account must not automatically be treated as a platform principal.
4. Platform principals must be explicitly provisioned and authenticated through the platform identity boundary.
5. Customer authentication credentials, sessions, and principal context must not implicitly grant platform identity.

### Authorization boundary

6. Platform permissions must be resolved from the separate platform RBAC catalogue.
7. Platform authorization must never resolve permissions from the customer permission catalogue.
8. Customer principals must not receive platform permissions.
9. Platform principals must not receive customer permissions through cross-namespace evaluation.
10. Platform requests must fail closed until the platform authentication and authorization path is implemented and validated.

### Scope restrictions

11. Do not implement a complete platform administration product in C2.2.
12. Do not expand this decision into platform user-management or broad administrative functionality.
13. Preserve the existing Scoped Support Access (SSA) requirement for support-content access. Platform permissions alone must not bypass SSA.

### Explicitly not authorized by D-C22-06

- Platform authentication implementation.
- Platform login UI or user-management UI.
- Platform guard or principal resolver implementation.
- Platform role-assignment APIs.
- Platform administration product development.
- Changes to existing customer authentication.
- Changes to database schema, grants, RLS, or platform permissions.
- Expansion of the D-C22-05 `GET /roles` pilot to platform principals or platform routes.

### Explicitly not decided by D-C22-06

- D-C22-06 does not itself decide role-assignment API scope (see **D-C22-07**, locked separately).
- No C2.2-S1 or later implementation is authorized by this decision alone.

**Preservation note:** D-C22-01 through D-C22-05 remain **LOCKED** and unchanged. D-C22-05 remains customer-only. D-C22-06 approved rules are **unchanged** by D-C22-07.

---

## D-C22-07 — Role-assignment and role-management API scope

| Field | Value |
| --- | --- |
| **Status** | **LOCKED — APPROVED** |
| **Locked date** | 2026-11-24 |
| **Topic** | Include vs exclude role-assignment write APIs in C2.2 |
| **Authority** | Explicit Product Owner approval recorded in conversation and `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-07_DECISION_RECORD_REPORT.md` |
| **Implementation authorized** | **No** — design lock only; C2.2-S1+ and future role-management milestones require separate authorization |

### Approved outcome

**Exclude** role-assignment and role-management write APIs from C2.2. Defer them to a later milestone requiring separate Product Owner authorization.

### Exact approved rules

1. C2.2 will consume existing role assignments from the authoritative `user_roles` graph.
2. C2.2 will resolve effective permissions using existing role assignments.
3. C2.2 will enforce permissions through the approved authorization runtime.
4. C2.2 will not introduce role assignment or unassignment endpoints.
5. C2.2 will not introduce role creation, editing, or deletion APIs.
6. C2.2 will not modify role-to-permission mappings.
7. Existing database provisioning and isolated baseline role mappings remain unchanged.
8. Future role-management APIs require a separate Product Owner decision and separately authorized milestone.
9. Future role-management design must address:
   - Authorization and separation of duties.
   - Audit logging.
   - Input validation.
   - Tenant isolation.
   - Role-assignment and revocation behavior.

### Relationship to D-C22-05

D-C22-05 remains limited to the approved customer-only, read-only `GET /roles` pilot. D-C22-07 does **not** authorize additional role-management endpoints.

### Explicitly not authorized by D-C22-07

- Role assignment, unassignment, creation, editing, or deletion APIs.
- Role-to-permission mapping changes.
- C2.2-S1 or any runtime implementation.
- Future role-management milestone work (requires separate PO authorization).

**Preservation note:** D-C22-01 through D-C22-06 remain **LOCKED** and unchanged.

---

## Open decisions (not approved)

| ID | Topic | Status |
| --- | --- | --- |
| _(none)_ | All seven proposed S0 decisions are locked | — |

---

## Stage implementation authorization (separate from S0 design locks)

S0 design locks (D-C22-01…07) do **not** authorize stage coding by themselves. Stage implementation requires a separate Product Owner authorization record.

| Stage | Decision ID | Status | Record |
| --- | --- | --- | --- |
| C2.2-S2 — Permission decorator and guard | **D-C22-S2-IMPL** | **APPROVED** (2026-11-24) | `doc/PHASE_2_2_MILESTONE_C2_2_S2_PRODUCT_OWNER_AUTHORIZATION_DECISION_RECORD.md` |
| C2.2-S3 — GET /roles pilot | **D-C22-S3-IMPL** (+ D-C22-S3-01, D-C22-S3-02) | **APPROVED** (2026-11-24) | `doc/PHASE_2_2_MILESTONE_C2_2_S3_PRODUCT_OWNER_DECISION_RECORD.md` |
| C2.2-S4 — `/auth/me` enrichment | **D-C22-S4-IMPL** (+ D-C22-S4-01…03) | **APPROVED** (2026-11-24) | `doc/PHASE_2_2_MILESTONE_C2_2_S4_PRODUCT_OWNER_DECISION_RECORD.md` |
| C2.2-S5 — Platform authorization (S5-A) | **D-C22-S5-IMPL** (+ D-C22-S5-01…04) | **APPROVED for S5-A** (2026-11-24) | `doc/PHASE_2_2_MILESTONE_C2_2_S5_PRODUCT_OWNER_DECISION_RECORD.md` |
| C2.2-S5-B — Platform permission metadata + guard | **D-C22-S5-B-IMPL** (+ D-C22-S5-B-01…04) | **APPROVED** (2026-11-24) | `doc/PHASE_2_2_MILESTONE_C2_2_S5_B_PRODUCT_OWNER_DECISION_RECORD.md` |
| C2.2-S5-C — Test harness + `GET /platform/me` | **D-C22-S5-C-IMPL** (+ D-C22-S5-C-01…03; C-04 deferred) | **APPROVED** (2026-11-24); S5-D / live allow-path not authorized | `doc/PHASE_2_2_MILESTONE_C2_2_S5_C_PRODUCT_OWNER_DECISION_RECORD.md` |
| C2.2-S6 — Security / closure readiness | _(read-only audit)_ | Historical **NOT READY** (2026-11-24); superseded for closure status by D-lite + D-MP-P2-CLOSE | `doc/PHASE_2_2_MILESTONE_C2_2_S6_SECURITY_AND_CLOSURE_READINESS_REPORT.md` |
| Milestone D-lite — MP-P2-08 HTTP A/B | **D-lite PO authorization** (2026-11-24) | **EXECUTED / PASS** | `doc/PHASE_2_2_MILESTONE_D_LITE_EXECUTION_REPORT.md` |
| Master Plan Phase 2 closure | **D-MP-P2-CLOSE** | **APPROVED — PHASE 2 CLOSED WITH ACCEPTED LIMITATIONS** (2026-11-27) | `doc/PHASE_2_CLOSURE_DECISION_RECORD.md` |

Companion S2 preflight (design readiness only; does not authorize coding):  
`doc/PHASE_2_2_MILESTONE_C2_2_S2_PERMISSION_GUARD_IMPLEMENTATION_PREFLIGHT.md`

Companion S3 preflight (design readiness; coding authorized only by D-C22-S3-IMPL):  
`doc/PHASE_2_2_MILESTONE_C2_2_S3_GET_ROLES_IMPLEMENTATION_PREFLIGHT_REPORT.md`

Companion S4 preflight (design readiness; coding authorized only by D-C22-S4-IMPL):  
`doc/PHASE_2_2_MILESTONE_C2_2_S4_AUTH_ME_IMPLEMENTATION_PREFLIGHT_REPORT.md`

S3 product locks (response contract + authz-denial audit):

| Decision ID | Topic | Status |
| --- | --- | --- |
| **D-C22-S3-01** | `GET /roles` response contract (`id`, `name`, `description`; sort by name; no pagination) | **APPROVED / LOCKED** |
| **D-C22-S3-02** | Authz-denial audit via `AuthAuditService` + `AUTHZ_DENIAL` (no durable `audit_logs` writer) | **APPROVED / LOCKED** |

S4 product locks (`/auth/me` enrichment):

| Decision ID | Topic | Status |
| --- | --- | --- |
| **D-C22-S4-01** | `/auth/me` DTO: `sub`, `orgId`, `sid`, `roles: string[]`, `permissions: string[]` | **APPROVED / LOCKED** |
| **D-C22-S4-02** | `/auth/me` remains authn-only (`DpopBoundAuthGuard`; no `PermissionsGuard`) | **APPROVED / LOCKED** |
| **D-C22-S4-03** | Prisma/resolution unavailable → HTTP 503 (never empty-array success) | **APPROVED / LOCKED** |

S5 product locks (platform authorization boundary — design + S5-A):

| Decision ID | Topic | Status |
| --- | --- | --- |
| **D-C22-S5-01** | Platform authn = Option B (test-harness principal later; production platform authn fail-closed) | **APPROVED / LOCKED** |
| **D-C22-S5-02** | Pilot `GET /api/v1/platform/me` authn-only; permission guard via test-only routes later | **APPROVED / LOCKED** |
| **D-C22-S5-03** | `/auth/support/*` Nest platform guards deferred; SSA mandatory; no SSA bypass | **APPROVED / LOCKED** |
| **D-C22-S5-04** | No schema/SQL/grants/RLS/catalogue/mapping/credential/session changes | **APPROVED / LOCKED** (unchanged; S5-C-04 deferred) |

Companion S5 preflight (design readiness; S5-A coding authorized only by D-C22-S5-IMPL):  
`doc/PHASE_2_2_MILESTONE_C2_2_S5_PLATFORM_AUTHORIZATION_PREFLIGHT_REPORT.md`

Companion S5 decision record:  
`doc/PHASE_2_2_MILESTONE_C2_2_S5_PRODUCT_OWNER_DECISION_RECORD.md`

Companion S5-B preflight (design readiness; coding authorized only by D-C22-S5-B-IMPL):  
`doc/PHASE_2_2_MILESTONE_C2_2_S5_B_IMPLEMENTATION_PREFLIGHT_REPORT.md`

S5-B product locks (platform metadata + guard):

| Decision ID | Topic | Status |
| --- | --- | --- |
| **D-C22-S5-B-01** | Test-file-only principal injection; formal harness deferred to S5-C | **APPROVED / LOCKED** |
| **D-C22-S5-B-02** | Reuse `AUTHZ_DENIAL` with `principalKind: 'platform'` | **APPROVED / LOCKED** |
| **D-C22-S5-B-03** | Mock-only allow-path acceptable; live Postgres allow-path not required | **APPROVED / LOCKED** |
| **D-C22-S5-B-04** | Defer customer `PermissionsGuard` changes; prove reciprocity via tests | **APPROVED / LOCKED** |

Companion S5-C preflight (design readiness; coding authorized only by D-C22-S5-C-IMPL):  
`doc/PHASE_2_2_MILESTONE_C2_2_S5_C_IMPLEMENTATION_PREFLIGHT_REPORT.md`

Companion S5-C decision record:  
`doc/PHASE_2_2_MILESTONE_C2_2_S5_C_PRODUCT_OWNER_DECISION_RECORD.md`

S5-C product locks (harness + `/platform/me`):

| Decision ID | Topic | Status |
| --- | --- | --- |
| **D-C22-S5-C-01** | `/platform/me` authn-only; DTO `{ sub, roles, permissions }` | **APPROVED / LOCKED** |
| **D-C22-S5-C-02** | Test-file-local Nest harness; `NODE_ENV=test`; no production login | **APPROVED / LOCKED** |
| **D-C22-S5-C-03** | Mock Nest allow-path + live privilege-deny OK; live allow-path not required | **APPROVED / LOCKED** |
| **D-C22-S5-C-04** | Database read-access carve-out (SELECT grants / fixtures) | **DEFERRED / NOT APPROVED** |

### Master Plan Phase 2 closure (recorded 2026-11-27)

| Decision ID | Topic | Status |
| --- | --- | --- |
| **D-MP-P2-CLOSE** | Close Master Plan Phase 2 (§7.3) with accepted limitations | **APPROVED / LOCKED** (27 November 2026) |

**Chronology clarification:** The S0 header statement that implementation was “not authorized” applied to **S0 design locks alone**. It did **not** prevent later, separately authorized stages (S1 fixtures/resolution, S2–S5, D-lite). Those stages required and received their own Product Owner authorizations, recorded above.

**Preserved — no S5-D:** **D-C22-S5-04** and **D-C22-S5-C-04** remain in force. Phase 2 closure does **not** authorize S5-D, platform SELECT grants to `dcmp_app`, production platform authentication, or production cutover.

Accepted closure limitations (authoritative text: `doc/PHASE_2_CLOSURE_DECISION_RECORD.md`):

1. Collection-only `GET /api/v1/roles` HTTP tenant-isolation proof.
2. Consume-only `user_roles` (assignment write APIs deferred).
3. Production platform authentication fail-closed; SSA mandatory.
4. No S5-D / platform SELECT grants.
5. Broader resource authorization with future product modules.

---

## Stop — C2.2-S0 complete

**D-C22-01** through **D-C22-07** are locked (**7 of 7**).

**All seven S0 decisions being locked does not itself authorize runtime implementation.**

Historical S0 stop guidance (preserved): do not treat S0 locks as permission to implement the resolver, guards, `/auth/me` enrichment, `GET /roles`, platform authz, or role-management write APIs without stage-level Product Owner authorization.

**C2.2-S2 implementation authorization is APPROVED** — see **D-C22-S2-IMPL** (2026-11-24).

**C2.2-S3 implementation authorization is APPROVED** — see **D-C22-S3-IMPL** / **D-C22-S3-01** / **D-C22-S3-02** (2026-11-24).

**C2.2-S4 implementation authorization is APPROVED** — see **D-C22-S4-IMPL** / **D-C22-S4-01** / **D-C22-S4-02** / **D-C22-S4-03** (2026-11-24). S4 coding is limited to that record’s scope and exclusions.

**C2.2-S5-A implementation authorization is APPROVED** — see **D-C22-S5-IMPL** / **D-C22-S5-01…04** (2026-11-24): `PlatformPermissionResolutionService` only.

**C2.2-S5-B implementation authorization is APPROVED** — see **D-C22-S5-B-IMPL** / **D-C22-S5-B-01…04** (2026-11-24): platform metadata decorator + `PlatformPermissionsGuard` only.

**C2.2-S5-C implementation authorization is APPROVED** — see **D-C22-S5-C-IMPL** / **D-C22-S5-C-01…03** (2026-11-24): test-file-local harness + authn-only `GET /platform/me` with mocked Nest allow-path and live privilege-deny only. **D-C22-S5-C-04** is **DEFERRED / NOT APPROVED**; **D-C22-S5-04** remains unchanged. Do **not** begin S5-D / live PostgreSQL platform graph allow-path without separate authorization. Production platform authentication remains fail-closed under D-C22-S5-01 Option B.

**Await separate Product Owner authorization for each subsequent implementation stage.**

**Master Plan Phase 2 closure (2026-11-27):** **D-MP-P2-CLOSE** is **APPROVED / LOCKED**. Phase 2 is closed with accepted limitations. Do **not** begin Phase 3 implementation, S5-D, or production cutover without a **separate** Product Owner authorization. See `doc/PHASE_2_CLOSURE_DECISION_RECORD.md`.
