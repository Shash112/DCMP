# DCMP — Phase 3 M2 Readiness Assessment

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Mode | **READ-ONLY** assessment and planning |
| Official Master Plan phase | **Phase 3** — Organization and platform administration (§7.4) |
| Internal workstream | **P3-M2** (not a new official phase) |
| Predecessor | **P3-M1 CLOSED** — `doc/PHASE_3_M1_FINAL_LIVE_VALIDATION_REPORT.md` |
| Implementation authorized | **No** |
| Final recommendation | **P3-M2 READY WITH CONDITIONS** |

---

## 1. Executive summary

P3-M1 delivered and live-validated customer organization profile and branding APIs. Per the locked Phase 3 kickoff sequence (`doc/PHASE_3_KICKOFF_READINESS_ASSESSMENT.md` §6) and the P3-M1 decision record (locations/departments explicitly deferred to **P3-M2+**), the next Master Plan–aligned workstream is:

**P3-M2 — Locations and departments HTTP CRUD** under verified customer auth, `PermissionsGuard`, trusted tenant context, and PostgreSQL RLS as `dcmp_app`.

That advances **MP-P3-04** (locations, departments; optional teams remain deferred). It does **not** include domains/hostname branding resolve (M3), org create/invites (M4), platform operator surfaces (M5), or web BFF acceptance (M6 / MP-P3-ACC).

**Technical path is open:** DB tables, RLS (B5 locations evidence), permission keys (`customer.locations.manage`, `customer.departments.manage`), and M1 Nest patterns already exist. **Product API surface is missing:** no Nest locations/departments modules; Zod location/department schemas absent; OpenAPI currently covers list/create only.

**Verdict:** Product Owner may authorize P3-M2 kickoff after locking a small set of scope decisions (§10). No hard security/architecture blocker prevents starting the customer API path. This document does **not** authorize implementation.

---

## 2. Master Plan requirements and traceability

### 2.1 Verbatim Master Plan §7.4 (excerpt)

From `docs/DCMP_AI_Implementation_Master_Plan_v1.0.docx`:

1. Create organization, owner invitation and initial tenant configuration flow.  
2. Implement verified subdomain/domain mapping and hostname-to-tenant routing.  
3. Implement branding settings and organization time zone/language.  
4. Implement locations, departments and optional team hierarchy.  
5. Implement platform customer list/detail, status and license assignment surfaces with platform-only permissions.  

**Acceptance:** same web app resolves tenant branding by verified domain while authenticated membership remains the authority for data access.

### 2.2 Traceability after P3-M1 close

| ID | Requirement | Status after M1 | P3-M2 role |
| --- | --- | --- | --- |
| **MP-P3-01** | Org create + owner invitation + initial config | **Not implemented** | **Out of M2** → M4 |
| **MP-P3-02** | Domain mapping + hostname→tenant routing | Foundation only (`organization_domains`) | **Out of M2** → M3 |
| **MP-P3-03** | Branding + timezone/language | **Implemented & live-verified (M1)** | Preserve; do not reopen |
| **MP-P3-04** | Locations, departments, optional teams | DB/Prisma + B5 locations RLS; **no HTTP** | **Primary M2 target** (teams deferred) |
| **MP-P3-05** | Platform customer/license surfaces | Scaffolding only; platform authn fail-closed | **Out of M2** → M5 |
| **MP-P3-ACC** | Web branding by verified domain | Not met | **Out of M2** → M3+M6 / GAP-005 |

### 2.3 Why P3-M2 follows P3-M1

1. Kickoff sequence locked M1 → M2 on the unblocked customer path.  
2. M1 PO decision explicitly deferred locations/departments.  
3. M1 established the Nest + DPoP + `PermissionsGuard` + `TenantTransactionService` pattern for Phase 3 tenant resources.  
4. Locations/departments do **not** require invitation writes, platform authn, or BFF.

---

## 3. Current implementation assessment

Classification key: **IV** = implemented & verified; **INV** = implemented, not sufficiently verified; **PI** = partial; **NI** = not implemented; **DEF** = deferred by PO.

| Capability | Class | Evidence |
| --- | --- | --- |
| Org profile/branding APIs (M1) | **IV** | Nest `OrganizationsController`/`Service`; unit + mocked HTTP; live postgres **10/10** (`FINAL_LIVE_VALIDATION_REPORT`) |
| Trusted tenant from verified auth | **IV** | `trustedTenantFromVerifiedAuth`; M1 spoof case live PASS; D-lite precedent |
| TenantTransactionService + GUC + RLS as `dcmp_app` | **IV** | Phase 2 B5 + M1 live |
| Customer `PermissionsGuard` + catalogue | **IV** | C2.2; keys include `customer.locations.manage` / `customer.departments.manage`; role maps grant them to ORG_ADMIN and ORG_OWNER (C2.1b inventory) |
| `locations` / `departments` tables + Prisma | **PI** | `02_identity.prisma`; S01 schema; RLS present |
| Locations Prisma A/B isolation | **INV** (DB path) | `b5-two-tenant.isolation.spec.ts` exercises locations via Prisma tx — **not** product HTTP |
| Locations/departments Nest HTTP | **NI** | No `locations`/`departments` modules under `apps/backend` |
| Zod location/department schemas | **NI** | No matches in `packages/validation-schemas` |
| OpenAPI locations/departments | **PI** | `GET`/`POST` `/locations`, `/departments` + create schemas; **no** path-param detail/update/delete in YAML inspected |
| API route constants | **PI** | `API_ROUTES.ORGANIZATIONS.LOCATIONS` / `DEPARTMENTS` present |
| `organization_domains` + hostname resolve API | **PI** / **NI** | Table/model only; no Nest resolve (M3) |
| Audit (org branding/profile) | **IV** (M1 in-process) | Fail-open sink pattern; location/dept audit events **not yet defined** |
| Web BFF / HttpOnly cookies (GAP-005) | **DEF** / **NI** | Not required for API-first M2 |
| Customer-web Settings UI | **NI** | Sidebar `/settings` label; no real locations UI |
| Platform org APIs / S5-D | **DEF** | Still fail-closed / not authorized |
| Invitations / `user_roles` product writes | **DEF** | D-C22-07 consume-only remains |
| Teams hierarchy | **DEF** | Kickoff D-P3-06; table exists |
| Licensing / device activation | **DEF** | Phase 8 / later |
| Migration tooling / S19 logo grant | **IV** (validation) | Runner S00–S19; M1 privilege fix applied on `dcmp_c2_rbac` |
| `packages/database/` | **PI** | Present, **untracked**; runtime works under `DCMP_PRISMA_RUNTIME` |

**Evidence distinction:** M1 org APIs have **live postgres** proof. Locations have **DB-path** B5 proof only. Departments lack even that HTTP/Prisma product suite. Frontend has **no** M2 evidence.

---

## 4. Reused components and outstanding gaps

### 4.1 Reuse (do not rebuild)

- `DpopBoundAuthGuard`, `PermissionsGuard`, `@RequirePermissions`
- `trustedTenantFromVerifiedAuth` / `TenantTransactionService` / Prisma `dcmp_app`
- Permission keys + C2.1b role mappings for locations/departments manage
- M1 Nest module layout, Zod-strict body pattern, audit fail-open pattern, postgres integration harness style
- Validation cluster Path A / `dcmp_c2_rbac` (when separately authorized for live gates)
- OpenAPI path prefixes and create request shapes as contract starting points

### 4.2 Gaps M2 must close

| Gap | Notes |
| --- | --- |
| Nest `LocationsModule` / `DepartmentsModule` (or equivalent) | Controllers, services, DTOs, module wiring in `app.module` |
| Zod create/update/list schemas | Missing today |
| Contract alignment | Decide whether M2 is list+create only or full CRUD (get/patch/soft-delete); update OpenAPI/routes accordingly |
| Soft-delete semantics | Models have `deleted_at`; list should exclude deleted by default |
| `parent_id` rules | Optional shallow parent within same org; reject cross-tenant/cross-org parents |
| Unique `(organization_id, code)` conflicts | Map to 409 |
| Cross-tenant ID spoof tests | Required exit proof (list disjoint, detail/mutate deny) |
| Audit categories | e.g. location/department create/update/delete |
| Frontend | Optional thin UI; **not** required to close API-first M2 |

### 4.3 Explicitly outside P3-M2

- Domains / hostname branding resolve (M3)  
- Org create, invitations, owner bootstrap writes (M4)  
- Platform customer/license APIs and S5-D (M5)  
- GAP-005 BFF and full MP-P3-ACC web proof (M6)  
- Teams hierarchy product APIs  
- Checklist/assignment/inspection/evidence/offline/reporting (Phases 4–9)  
- Reopening Phase 2 or P3-M1 decisions without new PO record  
- Schema wipe, grant broadening beyond least privilege, production cutover  

---

## 5. Security and architecture assessment

| Principle | M2 implication |
| --- | --- |
| Verified auth = tenant authority | All location/department routes use trusted tenant; never authorize from client `organizationId` / spoof headers |
| Preserve RLS + app authz | Reads/writes only inside `TenantTransactionService`; `PermissionsGuard` with `customer.locations.manage` / `customer.departments.manage` |
| `user_roles` authoritative | Consume-only; M2 does **not** need assignment writes (ORG_ADMIN already has manage keys) |
| Modular monolith | New Nest modules beside `organizations`; no microservice split |
| API-first | Contracts/Zod before or with Nest handlers; UI optional |
| Soft-delete | Prefer `deleted_at` over hard DELETE unless PO locks otherwise |
| Isolation proof | Live (or authorized) HTTP A/B suite analogous to M1; B5 alone is insufficient for M2 exit |

No architecture change is required to start M2 safely on the customer path.

---

## 6. Risks and dependencies

| ID | Risk / dependency | Severity | Mitigation |
| --- | --- | --- | --- |
| R1 | OpenAPI incomplete for detail/update/delete | Medium | PO locks endpoint set; update contracts in M2.0 |
| R2 | Missing Zod schemas → inconsistent validation | Medium | Author schemas in first coding slice |
| R3 | Treating B5 as HTTP isolation proof | High if misclaimed | Require Nest HTTP A/B suite for exit |
| R4 | `parent_id` cycles / cross-tenant attach | Medium | Same-org parent checks; reject cycles |
| R5 | Live suite DPoP override (M1 pattern) | Accepted limit | Document; full DPoP login remains Phase 2/D-lite evidence, not M2 exit |
| R6 | Validation fixture residue (Org A display name) | Low for M2 | Do not silently “fix” to C2.1b names without PO; M2 can use fresh location/dept fixtures |
| R7 | `packages/database/` untracked | Soft | Preserve; promote only under separate ADR/PO task |
| R8 | Expanding into teams/domains/invites | Scope creep | Hard exclusions in kickoff decision |
| R9 | Employee without manage key | Expected | 403 tests |
| R10 | CI still weak for auth/DB suites | Medium | Document local live gate; optional CI follow-up |

**Unsafe/impractical?** No — M2 is practical once PO locks CRUD depth and hierarchy policy.

---

## 7. Recommended milestone breakdown (under P3-M2)

Keep slices independently reviewable. Prefer API-first; no frontend required for M2 exit.

### P3-M2.0 — Kickoff locks + contracts

| Item | Content |
| --- | --- |
| **Objective** | Lock M2 scope and align contracts before Nest code |
| **Deliverables** | PO decision record; OpenAPI/routes/Zod for chosen verbs; permission key confirmation |
| **API/backend** | Contract/schema only (or scaffolding stubs if authorized) |
| **Frontend** | None |
| **Database** | None (unless PO later requires grant/migration — not expected) |
| **Security** | Reaffirm trusted-tenant + RLS + PermissionsGuard |
| **Tests** | Schema/unit for Zod if authored |
| **Acceptance** | Decision record published; contracts match locked verbs |
| **Dependencies** | P3-M1 closed |

### P3-M2.1 — Locations HTTP API

| Item | Content |
| --- | --- |
| **Objective** | Tenant-scoped locations list/create/(get/update/soft-delete per lock) |
| **Deliverables** | Nest locations module; service; DTOs; audit events; wired in `app.module` |
| **API** | `/api/v1/locations` (+ `/:id` if locked) |
| **Permission** | `customer.locations.manage` (clarify if list shares manage or needs read — catalogue today has manage only) |
| **Database** | Use existing `locations` table; no schema redesign expected |
| **Security** | DPoP + PermissionsGuard + trusted tenant + TenantTransactionService; code uniqueness → 409; cross-tenant ID → 404/403 |
| **Tests** | Unit service; mocked Nest HTTP allow/deny; live postgres A/B isolation suite |
| **Acceptance** | Org A can manage own locations; Org B cannot see/mutate Org A; spoof denied; unauthenticated 401; missing permission 403 |
| **Dependencies** | M2.0 locks |

### P3-M2.2 — Departments HTTP API

| Item | Content |
| --- | --- |
| **Objective** | Same pattern for departments |
| **Deliverables** | Nest departments module; parity tests with locations |
| **API** | `/api/v1/departments` (+ `/:id` if locked) |
| **Permission** | `customer.departments.manage` |
| **Database** | Existing `departments` table; optional `parent_id` same-org only |
| **Security** | Identical isolation rules; do not implement teams |
| **Tests** | Unit + mocked HTTP + live A/B suite |
| **Acceptance** | Same bar as M2.1 for departments |
| **Dependencies** | M2.1 preferred first (pattern reuse); can parallelize only if PO accepts dual review load |

### P3-M2.3 — Combined live acceptance gate (optional but recommended)

| Item | Content |
| --- | --- |
| **Objective** | Single documented live gate for locations **and** departments |
| **Deliverables** | Verification report analogous to M1 final live report |
| **Acceptance** | All locked cases PASS; residuals documented; no privilege/schema surprises |
| **Dependencies** | M2.1 + M2.2 |

---

## 8. Acceptance criteria (P3-M2 workstream)

1. Locked OpenAPI/Zod/Nest surface for locations and departments matches PO decision.  
2. Every route: authenticated customer + required permission + trusted tenant + RLS.  
3. Cross-tenant list disjointness; cross-tenant detail/mutate denied; header/claim spoof denied.  
4. Create scoped to caller org; duplicate `code` → conflict.  
5. Soft-deleted rows not returned by default (if soft-delete locked).  
6. Teams, domains, invites, platform APIs, BFF **not** shipped as part of M2.  
7. Evidence: unit + mocked HTTP + **live** postgres isolation (or PO-accepted equivalent local gate).  
8. No weakening of Phase 2 / M1 security decisions.

---

## 9. Explicit exclusions and deferred items

| Item | Status |
| --- | --- |
| Teams hierarchy APIs | Deferred (D-P3-06) |
| Domains / hostname branding resolve | M3 |
| Org create / invitations / `user_roles` writes | M4 + separate unlock |
| Platform org/license APIs / S5-D | M5 |
| GAP-005 BFF / full web ACC | M6 |
| Licensing / devices | Deferred |
| Phase 4+ product domains | Out of Phase 3 M2 |
| Permanent C2.1b display-name “cleanup” | Separate fixture PO task if desired |
| Promoting `packages/database/` | Separate ADR/PO task |

---

## 10. PO decisions required before implementation

| # | Decision | Recommendation |
| --- | --- | --- |
| **D-P3-M2-01** | Authorize P3-M2 implementation | Required |
| **D-P3-M2-02** | Endpoint set: list+create only vs full CRUD (get/patch/soft-delete) | Prefer **full thin CRUD** with soft-delete for isolation proof quality |
| **D-P3-M2-03** | Hierarchy: flat only vs optional same-org `parent_id` | Prefer **optional shallow parent**; reject cycles; **no teams** |
| **D-P3-M2-04** | Permission model: manage-only for list+mutate vs introduce read keys | Prefer **manage for all M2 verbs** (matches catalogue); document |
| **D-P3-M2-05** | Live postgres gate required for M2 exit? | Prefer **Yes** (M1 precedent) |
| **D-P3-M2-06** | Frontend in M2? | Prefer **API-only**; UI in later M6 |
| **D-P3-M2-07** | Audit event categories for location/dept mutations | Define minimal in-process categories consistent with M1 |

No need to reopen S5-D, invitations, or GAP-005 for M2 kickoff.

---

## 11. Confirmation — no implementation or prohibited operations

| Restriction | Honored? |
| --- | --- |
| No application source changes | **Yes** |
| No SQL / Prisma / migrations | **Yes** |
| No DB queries/mutations | **Yes** |
| No grants / RLS changes | **Yes** |
| No service start/stop | **Yes** |
| No AWS/KMS / `.env` | **Yes** |
| No Git mutations | **Yes** |
| Dirty/untracked preserved (incl. `packages/database/`) | **Yes** |
| No P3-M2 implementation begun | **Yes** |

Read-only inspection of docs, Master Plan extract, OpenAPI, Prisma models, Nest organizations module, routes, permission catalogue, and B5 locations tests only.

---

## 12. Final recommendation

### **P3-M2 READY WITH CONDITIONS**

**Reasoning:** Master Plan §7.4 item 4 is the correct next slice; kickoff sequencing and M1 PO locks already named locations/departments as M2; runtime security stack and permission catalogue are ready; Nest/Zod/OpenAPI product surface is still missing and must be locked then built. Conditions are **scope/contract locks and a live isolation gate**, not foundational blockers.

**Recommended first implementation milestone after PO authorization:**  
**P3-M2.0 (kickoff locks + contracts) → immediately P3-M2.1 (Locations HTTP API).**

---

## 13. Stop

Assessment complete. **Await Product Owner review and explicit P3-M2 authorization** before any coding, migrations, or live suite work.
