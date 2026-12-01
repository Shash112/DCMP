# DCMP — Master Plan Phase 3 Kickoff Readiness Assessment

| Field | Value |
| --- | --- |
| Assessment date | 27 November 2026 |
| Mode | **READ-ONLY** assessment and planning |
| Official target | Master Plan **Phase 3** — Organization and platform administration (§7.4) |
| Phase 2 authority | **D-MP-P2-CLOSE** — CLOSED WITH ACCEPTED LIMITATIONS (27 November 2026) |
| Implementation performed | **None** |
| Git / AWS / DB / `.env` / services | **Not modified** |

---

## 1. Executive readiness verdict

### **READY FOR PHASE 3 KICKOFF — WITH CONDITIONS**

Master Plan Phase 2 is formally closed. Schema, RLS, tenant-aware Prisma transactions, customer RBAC guards, and the D-lite HTTP isolation pattern provide a **usable foundation** for Phase 3 customer-tenant administration APIs.

Phase 3 **product** work is almost entirely **not implemented**: Nest organization/users modules are empty placeholders; there are no locations/departments/branding/invitation controllers; customer-web and platform-admin remain shells; OpenAPI routes for Phase 3 are contract-only.

**Verdict meaning:** Product Owner may authorize Phase 3 planning and a first implementation milestone **now**. Full §7.4 acceptance (especially platform operator surfaces and “branding by verified domain” in the same web app) is **conditionally gated** by decisions listed in §9 — chiefly platform authentication (still fail-closed; S5-D not approved), web session/BFF (GAP-005), and a narrow unlock of consume-only `user_roles` for owner bootstrap / invites.

This assessment does **not** authorize implementation. Phase 2 closure does **not** authorize Phase 3 coding.

### Conditions summary

| Condition | Blocks |
| --- | --- |
| Separate PO Phase 3 kickoff authorization | All coding |
| Platform authn path (S5-D / SSA-gated ops / defer platform UI) | Live `/platform/organizations*` product path |
| Narrow assignment-write / invite policy vs D-C22-07 | Owner invitation & admin bootstrap APIs |
| GAP-005 BFF (or interim secure session approach) | Full web acceptance of domain→branding |
| Promote or formally consume `packages/database/` | Clean Nest↔Prisma packaging for new modules |

**No hard blocker** prevents starting **customer-authenticated** org settings / branding / locations / departments APIs on the existing DPoP + `PermissionsGuard` + `TenantTransactionService` path.

---

## 2. Official Phase 3 requirement traceability matrix

### 2.1 Verbatim Master Plan §7.4

Extracted from `docs/DCMP_AI_Implementation_Master_Plan_v1.0.docx`:

> **7.4 Phase 3 — Organization and platform administration**  
> 1. Create organization, owner invitation and initial tenant configuration flow.  
> 2. Implement verified subdomain/domain mapping and hostname-to-tenant routing.  
> 3. Implement branding settings and organization time zone/language.  
> 4. Implement locations, departments and optional team hierarchy.  
> 5. Implement platform customer list/detail, status and license assignment surfaces with platform-only permissions.  
> **Acceptance:** same web app resolves tenant branding by verified domain while authenticated membership remains the authority for data access.

§6 exit gate (summary): *Tenant onboarding and admin control verified.* Indicative effort: ~2–3 weeks.

### 2.2 Requirement IDs (audit)

| ID | Requirement | Classification | Evidence / notes |
| --- | --- | --- | --- |
| **MP-P3-01** | Create organization + owner invitation + initial tenant config | **NOT IMPLEMENTED** | OpenAPI `POST /platform/organizations`; Zod `CreateOrganizationSchema`; empty Nest modules. No invitations table/model. Org rows exist only via validation fixtures / SQL. |
| **MP-P3-02** | Verified subdomain/domain mapping + hostname→tenant routing | **FOUNDATION ONLY** | SQL/Prisma `organization_domains`; GAP-006 header fallback accepted for **dev**. No Nest resolve API; no customer-web host routing. |
| **MP-P3-03** | Branding settings + timezone/language | **FOUNDATION ONLY** | `organizations.logo_url`, `timezone`, `locale`; `organization_settings` JSONB; Zod branding schema; OpenAPI GET branding/current. **No** Nest handlers/UI. |
| **MP-P3-04** | Locations, departments, optional teams | **FOUNDATION ONLY** (DB) / **NOT IMPLEMENTED** (API/UI) | Tables + Prisma models; B5 RLS exercised `locations` via Prisma tx (not HTTP). OpenAPI list/create. No Nest modules. Teams table exists; treat hierarchy as **optional** MVP deferral. |
| **MP-P3-05** | Platform customer list/detail, status, license assignment (platform-only perms) | **NOT IMPLEMENTED** (product) / **PARTIAL** (authz scaffolding) | OpenAPI `/platform/organizations`, `/platform/licenses*`. Keys `platform.organizations.*`, `platform.licenses.*` seeded. Only live platform HTTP: `GET /platform/me` (authn-only; production platform authn **fail-closed**). |
| **MP-P3-ACC** | Web resolves branding by verified domain; membership remains data-access authority | **NOT MET** | No branding resolution endpoint/UI; membership/`organization_id` at login already Phase 2 authority (do not regress). |

**Contract references (design, not implementation):** `docs/DCMP_API_OpenAPI_v1.0.yaml`; `packages/api-contracts/src/routes.ts`; `packages/validation-schemas/src/organization.schema.ts`.

---

## 3. Existing implementation inventory

### 3.1 Reusable Phase 2 runtime (do not rebuild)

| Capability | Status | Path / note |
| --- | --- | --- |
| Customer DPoP auth (login/refresh/logout/me, password recovery) | Implemented | `apps/backend/src/modules/auth` |
| Trusted tenant from verified auth | Implemented | `trusted-tenant-from-auth.ts` |
| Tenant-aware Prisma + GUC | Implemented | `TenantTransactionService` |
| Customer RBAC resolve + `PermissionsGuard` | Implemented | C2.2 S1–S2 |
| Pilot tenant resource HTTP | Implemented | `GET /api/v1/roles` (D-lite) |
| Platform permission metadata + guard scaffolding | Implemented | C2.2 S5-A/B; live allow-path / S5-D **not** approved |
| SSA support access | Implemented | Fail-closed platform login; SSA mandatory |
| Dual-tier RLS SQL | Validated | Staged migrations; B5 + D-lite evidence |

### 3.2 Nest modules relevant to Phase 3

| Module | Implementation |
| --- | --- |
| `organizations` | **Placeholder** — empty controllers/providers |
| `users` | **Placeholder** |
| `licensing` | **Placeholder** |
| Locations / departments / branding / invitations | **No modules** |
| `roles` | Real — collection read only |
| `platform-admin` | Real — `GET /platform/me` only |

### 3.3 Database / Prisma

| Artifact | Present? | Product feature? |
| --- | --- | --- |
| `organizations`, `organization_domains`, `organization_settings` | Yes (S01 + Prisma) | **No** APIs |
| `locations`, `departments`, `teams` | Yes | **No** APIs |
| `users`, `user_roles` | Yes | Auth + consume-only RBAC; **no** invite/write APIs |
| License tables (S02) | Yes | **No** assignment UX/API |
| Invitations table | **No** | Design gap |
| `packages/database/` | On disk, **untracked** | Wired when `DCMP_PRISMA_RUNTIME=true`; promotion still open |

**Do not treat schema presence as feature completion.**

### 3.4 Frontends

| App | Phase 3 surface |
| --- | --- |
| `apps/customer-web` | Single dashboard shell; Settings label not routed |
| `apps/platform-admin` | Overview shell; Tenants/Licenses sidebar labels not routed |
| Web BFF / HttpOnly cookies (GAP-005) | **NOT IMPLEMENTED** |

### 3.5 RBAC keys already catalogued (usable for Phase 3)

Customer: `customer.settings.read|update`, `customer.locations.manage`, `customer.departments.manage`, `customer.users.read|invite|update|deactivate`, `customer.roles.read|manage`, `customer.license.read`.

Platform: `platform.organizations.read|create|update|suspend`, `platform.licenses.read|manage`, …

### 3.6 Tests today

- **HTTP Phase 3 product suites:** none.
- **Related:** B5 locations isolation (Prisma/DB path); D-lite roles HTTP; platform-me harness; tenant-transaction unit/integration.

### 3.7 Architecture-gap register drift

`doc/ARCHITECTURE_GAPS_AND_OPEN_DECISIONS.md` still marks GAP-002 / GAP-010 as **NOT IMPLEMENTED**. Runtime wiring for tenant GUC + Prisma **does** exist post–Phase 2. Treat the gap register as **stale documentation**, not a Phase 3 code blocker — update it under a separate doc hygiene task, not by rewriting Phase 2 closure records.

---

## 4. Gaps and dependencies

### 4.1 Genuine Phase 3 blockers / gates

| Gate | Why it matters | Blocks starting customer APIs? |
| --- | --- | --- |
| **PO Phase 3 kickoff authorization** | Process requirement after D-MP-P2-CLOSE | **Yes** (all coding) |
| **Platform authentication fail-closed** (D-C22-S5-01; no S5-D) | Cannot ship production platform operator login for `/platform/organizations*` without a PO path | **No** for customer APIs; **Yes** for full MP-P3-05 live path |
| **D-C22-07 consume-only `user_roles`** | Owner bootstrap / invite / role assignment needs a **narrow** write policy | **Partial** — org settings/locations can start without it; MP-P3-01 cannot complete |
| **GAP-005 web BFF** | Acceptance needs web branding by domain without LocalStorage tokens | **No** for API-first milestones; **Yes** for full MP-P3-ACC |
| **Invitation persistence model** | No invitations table | MP-P3-01 design decision before invite flow |
| **`packages/database/` untracked** | Packaging / promote decision | Soft — runtime already works under flag |

### 4.2 Non-blockers (do not invent work)

- Checklist / inspection / offline / evidence (Phases 4–8).
- Production cutover / pen-test (Phase 10).
- Full Flutter DPoP client.
- Expanding D-lite to every §7.3 verb for Phase 3 exit (Phase 2 limitations remain; Phase 3 must prove isolation on **its** resources).
- Reworking dual DB auth bridge unless product requires unification.

### 4.3 Inherited Phase 2 limitations (still in force)

1. Collection-only roles HTTP proof — **not** a substitute for locations/org HTTP isolation suites.
2. Consume-only `user_roles` until PO unlocks writes.
3. Platform authn fail-closed; SSA mandatory for support.
4. No S5-D / platform SELECT grants unless separately approved.
5. Broader resource authz lands **with** each Phase 3 module (expected).

---

## 5. Proposed MVP scope

### In scope (minimal but complete vs §7.4)

1. **Platform (or authorized bootstrap) org create** → org row + settings defaults + primary domain + initial owner user + owner role assignment.
2. **Customer org profile:** `GET/PATCH` current org (display name, timezone, locale, status read).
3. **Branding + settings:** read/update branding fields / settings JSON under `customer.settings.*`.
4. **Domains:** register/list verified hostnames (verification may be **manual/dev-flag** in MVP; production DNS proof can be thin).
5. **Locations + departments CRUD** (no deep team hierarchy required).
6. **Platform customer list/detail + status** (active/suspend) under platform permissions — **subject to §9 platform-auth decision**.
7. **License assignment stub:** attach/read a license record to an org **or** read-only display from existing schema — **not** Phase 8 device activation / offline / mobile licensing UX.
8. **Minimal UI:** customer-web Settings (org + branding + locations/departments); platform-admin Tenants list/detail — API-first acceptable if UI is thin but exercises acceptance path.
9. **Public or edge branding resolve:** hostname → branding payload **without** granting data access (membership remains authority).

### Explicitly out of MVP

- Team hierarchy depth beyond optional `parent` stub.
- Full user-admin UI / bulk invites / SCIM.
- Role-assignment management UI (unless required for owner bootstrap — keep minimal).
- Full license plan catalog UX, device activation, forced updates (Phase 8).
- Checklists, assignments, inspections, evidence, offline, reporting.
- Production platform hardening / pen-test.
- Unifying auth DB and app DB into one physical database.

---

## 6. Recommended milestone sequence

Independently verifiable milestones. Prefer modular monolith + existing guards/tenant transactions.

| Milestone | Focus | Exit proof |
| --- | --- | --- |
| **P3-M0** | Kickoff lock: PO decisions §9; contracts/Zod alignment; module skeletons | Decision record + no coding beyond scaffolding if authorized |
| **P3-M1** | Customer org current + settings/branding + timezone/locale APIs | Authenticated CRUD/read; RBAC; tenant spoof → 403; A/B isolation on settings |
| **P3-M2** | Locations + departments HTTP CRUD | Two-tenant HTTP suite (list/detail/mutate/ID spoof) on locations **and** departments |
| **P3-M3** | Domains + branding resolve by hostname | Resolve returns branding only; data APIs still require membership auth |
| **P3-M4** | Org create + owner bootstrap (+ invite policy per PO) | Create org → owner can login → configure tenant |
| **P3-M5** | Platform customer list/detail/status (+ license stub) | Platform-permission gated; customer tokens cannot call; path per §9 |
| **P3-M6** | Minimal customer-web + platform-admin surfaces | §7.4 acceptance: domain branding in web app; membership still gates data |

**Suggested implementation order:** M0 → **M1 → M2** (customer path, unblocked) → M3 → M4 (needs invite/write decision) → M5 (needs platform-auth decision) → M6 (needs GAP-005 or interim web strategy).

---

## 7. Security and testing acceptance criteria

### 7.1 Security (every Phase 3 tenant resource)

- DPoP (or approved web BFF session that still results in Nest-validated access) on protected APIs — **no** LocalStorage access-token pattern.
- `organization_id` / tenant only from **verified auth** (trusted-tenant helper) — never from spoofable headers for authorization.
- `PermissionsGuard` (customer) or `PlatformPermissionsGuard` (platform) on every mutating and sensitive read route.
- All tenant writes/reads via `TenantTransactionService` + RLS as `dcmp_app`.
- Platform routes reject customer principals; customer routes reject platform/support misuse except SSA grant rules.
- Audit: record org create, status change, branding/domain changes, license stub assign (platform audit table where appropriate).
- Do not weaken Phase 2 fail-closed platform authn without explicit PO approval.

### 7.2 Tests required per milestone (minimum)

| Milestone | Required tests |
| --- | --- |
| M1 | Unit service; Nest HTTP integration: authz allow/deny; cross-tenant read/update deny; header spoof deny |
| M2 | HTTP A/B isolation for locations **and** departments: list disjointness, detail ID cross-tenant 404/403, mutate deny, create scoped |
| M3 | Hostname resolve returns correct branding; resolve must **not** expose private membership data; wrong host → 404 |
| M4 | Create org + owner login E2E; duplicate slug/code conflict; suspended org login policy |
| M5 | Platform list filtered; customer JWT → 401/403; suspend blocks customer data access as designed |
| M6 | Manual or automated web check: domain → branding; login still required for data |

CI note: Phase 2 auth/DB suites still largely **not** in GitHub Actions — do not claim regression safety until at least one Phase 3 HTTP isolation suite is runnable in CI or documented local gate.

---

## 8. Deferred scope

| Item | Defer to |
| --- | --- |
| Deep team hierarchy / matrix org | Later Phase 3 slice or Phase 4 prep |
| Full role-assignment admin product | After narrow bootstrap unlock; or later |
| S5-D live platform graph allow-path | Separate PO decision |
| Full licensing / devices / releases | Phase 8 (+ stubs only in Phase 3) |
| Checklists → inspections chain | Phases 4–7 |
| Flutter offline / Drift (GAP-004) | Phase 8 |
| Outbox vs BullMQ (GAP-008) | When email invite delivery is required |
| Production cutover / pen-test | Phase 10 |
| Auth+app single-DB unification | Architecture evolution (optional) |

---

## 9. Decisions requiring Product Owner attention

| # | Decision | Recommendation |
| --- | --- | --- |
| **D-P3-01** | Authorize Master Plan Phase 3 kickoff / implementation | Required before coding |
| **D-P3-02** | Platform operator access for M5 | **Option A:** authorize S5-D + platform SELECT for controlled env; **Option B:** SSA-gated platform org APIs for MVP; **Option C:** defer M5 UI/API and prove M1–M4 first. Default recommend **C then A/B** so customer path is not blocked |
| **D-P3-03** | Owner bootstrap vs D-C22-07 | Authorize **narrow** write: create initial owner `user_roles` row + optional invite accept → role assign; keep general role-assignment UI deferred |
| **D-P3-04** | Invitations | **MVP:** create owner user + temp password / reset link **or** add thin `invitations` table; pick one before M4 |
| **D-P3-05** | GAP-005 timing | API milestones first; require BFF (or equivalent) before claiming MP-P3-ACC |
| **D-P3-06** | Teams hierarchy | **Defer** optional teams beyond departments/locations |
| **D-P3-07** | License depth | **Stub only:** assign/read `customer_licenses` row; no device activation |
| **D-P3-08** | `packages/database/` promotion | Promote/track when first Phase 3 module lands, under ADR-033/034 |
| **D-P3-09** | Domain verification strictness | Dev: GAP-006 header + insert hostname; Prod-bound: define verification bar later |

Preserve: no silent S5-D, no production cutover, no Phase 4 scope creep.

---

## 10. Recommended first implementation milestone

### **P3-M1 — Customer organization profile, settings, and branding APIs**

**Why first**

- Uses existing customer DPoP + `PermissionsGuard` + `TenantTransactionService` (no S5-D).
- Does not require invitation writes or platform login.
- Creates the first real Nest `organizations` controllers beyond placeholders.
- Establishes patterns for M2 locations HTTP isolation.
- Directly advances MP-P3-03 and part of initial tenant configuration.

**Deliverables**

- `GET /api/v1/organizations/current`
- `PATCH` (or PUT) current org timezone/locale/display fields as allowed
- `GET` / `PATCH /api/v1/organizations/branding` (and/or settings)
- Permission keys: `customer.settings.read` / `customer.settings.update`
- Zod/OpenAPI alignment; audit of sensitive updates
- Integration tests: allow, deny, cross-tenant isolation, header spoof

**Exit:** Authenticated Org A can read/update own branding/settings; Org B cannot read or mutate Org A; unauthenticated → 401; missing permission → 403.

**Do not include in M1:** platform org create, locations CRUD, web BFF, S5-D, license UX, checklist work.

---

## 11. Safeguards honored by this assessment

- Read-only repository and documentation inspection
- No source, SQL, Prisma, fixture, grant, RLS, or `.env` changes
- No AWS/KMS; no service start/stop; no Git mutations
- Dirty/untracked files (including `packages/database/`) preserved
- Phase 2 closure records **not** modified
- Phase 3 implementation **not** begun

---

## 12. Stop — Product Owner review

Assessment complete. Next required act is a **Product Owner Phase 3 kickoff decision** (and answers to §9), not coding.

**Do not begin Phase 3 implementation from this document alone.**
