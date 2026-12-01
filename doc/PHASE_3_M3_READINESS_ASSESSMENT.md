# P3-M3 — Domains & Branding Resolution Readiness Assessment

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Authority | Product Owner — **readiness assessment only** |
| Prior closed | P3-M2.0, P3-M2.1, P3-M2.2, P3-M2.3 |
| Mode | Repository inspection / architecture analysis / planning |
| Implementation | **Not authorized** |
| Verdict | **READY WITH CONDITIONS** |

---

## 1. Executive readiness verdict

### READY WITH CONDITIONS

DCMP has a usable **database foundation** (`organization_domains` + RLS grants), a completed **authenticated branding allowlist** (P3-M1), and a **fail-closed tenant-auth model** that already prevents hostname/header spoofing from authorizing tenant data. Hostname-based **product APIs**, **public branding resolve**, **verification lifecycle**, and **customer-web host routing** do **not** exist yet.

M3 implementation can proceed after Product Owner locks the decision set in §10 — especially production verification (D-P3-09), public branding allowlist, domain-management authority/permission, and the **database access pattern for hostname lookup under FORCE RLS**.

Schema presence alone does **not** complete MP-P3-02 or MP-P3-ACC.

**Legend used below:** **FACT** = inspected in repository; **RECOMMENDATION** = planning advice (not approved); **ASSUMPTION** = inference where evidence is incomplete.

---

## 2. Exact files and components inspected

### Documents / decisions

- `docs/DCMP_AI_Implementation_Master_Plan_v1.0.docx` (present; MP-P3-02 / MP-P3-ACC requirements traced via kickoff matrix)
- `doc/PHASE_3_KICKOFF_READINESS_ASSESSMENT.md`
- `doc/PHASE_3_M2_READINESS_ASSESSMENT.md`
- `doc/PHASE_3_M1_PRODUCT_OWNER_DECISION_RECORD.md`
- `doc/PHASE_3_M1_FINAL_LIVE_VALIDATION_REPORT.md` (referenced as closed M1 evidence)
- `doc/ARCHITECTURE_GAPS_AND_OPEN_DECISIONS.md` (GAP-005 / GAP-006)
- `doc/adr/ADR-031-TENANT-ISOLATION-RLS-AND-APPLICATION-AUTHORIZATION.md`
- `doc/adr/ADR-032-WEB-AUTHENTICATION-NEXTJS-BFF.md`

### Database / Prisma / SQL

- `packages/database/prisma/models/01_platform.prisma` (`organization_domains`, `organizations`, `organization_settings`)
- `infrastructure/database-validation/full-schema/migrations/S01_stage1_foundation.sql`
- `S08_apply_rls.sql`, `S09_grants_and_auth_helpers.sql`, `S10_catalog_validate.sql`, `S11_security_gap_closure.sql`
- `S19_organizations_logo_url_update_grant.sql`
- `infrastructure/database-validation/tests/phase-2.1.19/seed_tenant_pairs.sql`

### Application / security

- `apps/backend/src/common/middleware/tenant.middleware.ts`
- `apps/backend/src/database/tenant-context/trusted-tenant-from-auth.ts`
- `apps/backend/src/database/tenant-context/tenant-context.types.ts`
- `apps/backend/src/common/decorators/public.decorator.ts`
- `apps/backend/src/modules/organizations/organizations.controller.ts` / `.service.ts`
- `apps/backend/src/modules/auth/auth.controller.ts` / `dpop-bound-auth.guard.ts` (forwarded-host usage)
- `apps/backend/src/app.module.ts` (no domains module)

### Contracts / types

- `docs/DCMP_API_OpenAPI_v1.0.yaml`
- `packages/api-contracts/src/routes.ts`, `headers.ts`, `status-codes.ts`
- `packages/validation-schemas/src/organization.schema.ts`
- `packages/shared-types/src/organization-profile.ts`, `permissions.ts`

### Customer-web

- `apps/customer-web/src/lib/api-client.ts` (static `X-Tenant-Slug: default`)
- Scaffold pages under `apps/customer-web` (no hostname/branding resolve implementation found)

---

## 3. Current database and Prisma capabilities

### Present (FACT)

| Capability | Evidence |
| --- | --- |
| Table `organization_domains` | S01 + Prisma: `id`, `organization_id`, `hostname` (**UNIQUE**), `is_primary`, `created_at` |
| Composite unique `(organization_id, id)` | S01 / Prisma |
| FK to `organizations` | Yes |
| FORCE RLS as tenant-owned for `dcmp_app` | S08 dual-tier: restrictive `organization_id = GUC` |
| CRUD grants to `dcmp_app` | S09 |
| Seed hostnames in isolation DB scripts | `seed_tenant_pairs.sql` (`org-a.example.test` / `org-b.example.test`) |
| Branding storage | `organizations.logo_url` + `organization_settings.settings` JSON (`branding` key via M1) |
| Org lifecycle fields | `organizations.status`, `suspended_*`, `deleted_at` (usable for resolve policy once defined) |

### Missing (FACT)

| Capability | Notes |
| --- | --- |
| Verification columns | No `verification_status`, `verified_at`, challenge token, DNS/HTTP proof fields |
| Domain soft-delete / revocation | No `deleted_at` / status enum on domains |
| One-primary-per-org DB constraint | `is_primary` exists; **no** unique partial index enforcing single primary |
| Public hostname lookup path under RLS | `dcmp_app` cannot `SELECT` a domain by hostname without already knowing `organization_id` (chicken-and-egg for anonymous resolve) |
| Dedicated domain permission keys | Catalogue has `customer.settings.*` only — **no** `customer.domains.*` |

**Critical architecture note (FACT + RECOMMENDATION):** Public resolve cannot naively use `TenantTransactionService` with a pre-set org GUC, because the org is unknown until hostname is resolved. M3.0 must design a **narrow** lookup mechanism (e.g. `SECURITY DEFINER` function returning only public branding fields, or a tightly scoped policy/role) without weakening tenant data RLS. This is a **condition** before M3.2 implementation, not a silent schema change authorization.

---

## 4. Current GAP-006 behavior

### What exists (FACT)

| Behavior | Reality |
| --- | --- |
| Documented convention | GAP-006: subdomain parse + `X-Tenant-Slug` for **development** (`ARCHITECTURE_GAPS…`) |
| Middleware annotation | `TenantMiddleware` copies Host subdomain / `X-Tenant-Slug` / `X-Organization-Id` into **untrusted** `req.tenantClaim` only |
| Authorization | `trustedTenantFromVerifiedAuth` uses **verified auth only**; conflicting org claim → fail closed |
| Automatic hostname insert into `organization_domains` | **Not implemented** in Nest (seed SQL only) |
| Runtime feature flag enabling hostname→tenant **auth** | **Does not exist** |

### Production accidental-enable risk (FACT / ASSUMPTION)

- **FACT:** There is no coded “dev fallback” that authorizes tenant data from Host / `X-Tenant-Slug`.
- **ASSUMPTION / residual risk:** Documentation and customer-web comments can overstate subdomain routing; future M3 public resolve must not be confused with data-access authority.
- **RECOMMENDATION:** Explicitly forbid using public resolve output (or Host headers) to set `TrustedTenantContext` for any data API.

`x-forwarded-host` is recorded for DPoP binding / diagnostics and must not become tenant authority (existing auth pattern).

---

## 5. Current branding implementation (M1)

### Authenticated APIs (FACT)

| Endpoint | Authz | Fields |
| --- | --- | --- |
| `GET/PATCH /api/v1/organizations/current` | DPoP + `customer.settings.read/update` | Profile: id, orgCode, displayName, timezone, locale, status |
| `GET/PATCH /api/v1/organizations/branding` | DPoP + settings perms | `primaryColor`, `secondaryColor`, `accentColor`, `logoUrl`, `faviconUrl`, `supportEmail` |

Strict Zod allowlist rejects `customCss` and unknown keys. Domains / hostname resolve were **explicitly not authorized** in M1 PO record.

### Public-safe vs private (RECOMMENDATION pending PO lock)

| Candidate | Suggested classification |
| --- | --- |
| Colors, logoUrl, faviconUrl | Likely **public-safe** branding content |
| supportEmail | Borderline — confirm with PO (support contact vs private) |
| org id, orgCode, status, membership, roles, permissions, license | **Private** — must not appear on public resolve |
| Arbitrary settings JSON / customCss | **Private / forbidden** |

M1 branding GET remains authenticated; M3 must add a **separate** public surface — do not “open” M1 routes.

---

## 6. Hostname resolution architecture recommendation

**RECOMMENDATION** (not approved):

```text
Client Host / known public hostname
        │
        ▼
[Public] GET /api/v1/public/branding-by-hostname?hostname=…   (or path-style)
        │  - no DPoP / no membership
        │  - normalize + validate hostname
        │  - lookup via narrow SECURITY DEFINER / scoped reader
        │  - require verified+active domain policy (per PO)
        │  - check org not suspended/deleted (per PO)
        │  - return PUBLIC branding allowlist only
        ▼
Customer-web (later M6 + BFF) uses branding for chrome only
        │
Authenticated data APIs (unchanged)
        │  - DPoP / BFF session → verified auth
        │  - trustedTenantFromVerifiedAuth
        │  - PermissionsGuard + TenantTransactionService + RLS
        ▼
Tenant data  ← hostname NEVER supplies organization_id authority
```

**Authenticated domain admin APIs (RECOMMENDATION):**

- `GET/POST /api/v1/domains` (list/register)
- optional `PATCH` primary / `DELETE` or deactivate
- Verification trigger endpoint(s) per D-P3-09
- Permission: either reuse `customer.settings.update` **or** new `customer.domains.manage` (PO decision)

Keep production DNS ownership verification and customer-web BFF acceptance **out of early M3 coding** until separately authorized.

---

## 7. Security / threat analysis

| # | Threat | Existing protection (FACT) | Missing | Recommended behavior | Decision needed? |
| --- | --- | --- | --- | --- | --- |
| 1 | Unknown hostname | N/A (no public resolve) | Public 404 contract | Return **404** with no org disclosure | Can follow kickoff M3 exit |
| 2 | Unverified hostname | No verification column | Status model | Do not serve branding until verified (**or** explicit PO allow for dev-only) | **Yes** (D-P3-09 + status policy) |
| 3 | Duplicate hostname registration | DB `hostname UNIQUE` | Admin UX / conflict code | **409** on conflict | Technical follow-on |
| 4 | Hostname belonging to another org | Unique hostname + RLS after org known | Cross-tenant claim UX | Register fails closed; resolve never returns foreign private data | Technical |
| 5 | Malformed hostname / normalization | None in product API | Canonicalization rules | Lowercase, reject IP literals / trailing dots / unicode confusables per PO allowlist | **Yes** (format rules) |
| 6 | Subdomain / suffix confusion | None | Suffix allowlist / eTLD+1 policy | Reject parent-domain takeover patterns; pin exact hostname match only | **Yes** (policy) |
| 7 | Spoofed forwarded-host | Trusted tenant ignores headers; DPoP binding uses forward carefully | Public resolve must not trust `X-Forwarded-Host` alone behind untrusted proxies | Prefer explicit `hostname` query/body for public resolve **or** trusted edge-set Host only | **Yes** (edge trust model) |
| 8 | Conflicting Host vs forwarded-host | Auth path records headers; spoof org id → 403 on data APIs | Resolve input selection rules | Single authoritative hostname input; ignore conflicting client claims | Technical + edge |
| 9 | Dev fallback in production | No hostname-auth fallback coded | Doc/process drift; future mis-wiring | Fail closed if `NODE_ENV=production` and unverified/dev-only domains used | **Yes** (env gate policy) |
| 10 | Suspended / inactive org | Org `status` / suspended fields exist | Resolve policy undefined | Prefer **404** (no disclosure) for public branding when org not ACTIVE | **Yes** |
| 11 | Domain reassignment / stale maps | Unique hostname helps | No soft-delete/history; cache invalidation | Atomic reassign; invalidate caches; no dual live owners | **Yes** (reassignment) |
| 12 | Branding leak of private data | M1 allowlist is tight when used | Public endpoint not built; older `tenancy.ts` type still mentions `customCss` | Strict public DTO = M1 branding fields minus any PO-excluded fields; never return membership | **Yes** (public allowlist) |

Do not implement fixes under this authorization.

---

## 8. Existing versus missing capabilities

| Area | Existing | Missing |
| --- | --- | --- |
| Schema foundation | `organization_domains` table/model/RLS grants | Verification lifecycle columns; primary uniqueness constraint; public lookup path |
| Authz model | Verified-auth tenant authority; header spoof fail-closed | Domain admin permission decision; public route enablement |
| Branding | M1 authenticated GET/PATCH allowlist | Public branding-by-hostname API |
| Contracts | OpenAPI org branding; Zod branding schemas | Domains OpenAPI/Zod/routes; public resolve contract |
| Nest modules | Organizations / Locations / Departments | Domains module; public branding controller |
| `@Public` decorator | Metadata helper exists | No APP_GUARD / live public classification |
| Customer-web | Scaffold + static tenant slug header | Host routing; branding fetch; BFF (GAP-005) |
| Tests | M1/M2 patterns reusable | Hostname resolve security suite (kickoff §7.2 M3) |

---

## 9. Proposed milestone breakdown

Assessed against repository evidence; **recommended** breakdown (adjustable by PO):

| Milestone | Focus | Exit proof | Depends on |
| --- | --- | --- | --- |
| **M3.0** | Domain API contracts, verification **policy lock**, hostname-resolution contract, **RLS/public-lookup design** (design-only / contract-only) | Decision record + OpenAPI/Zod aligned; no Nest product APIs unless separately authorized | PO decisions §10 |
| **M3.1** | Customer domain registration/listing + **development** verification workflow (D-P3-09) | Authenticated CRUD/list; uniqueness 409; spoof 403; A/B isolation | M3.0 + any approved schema for verification/dev |
| **M3.2** | Public hostname→branding resolve endpoint | Returns public allowlist only; unknown/unverified/suspended → 404; no membership/roles/license | M3.0 lookup design + M3.1 domains |
| **M3.3** | Live PostgreSQL + HTTP security acceptance | Kickoff M3 tests: correct branding; no private leak; wrong host 404; header/Host abuse cases | M3.1 + M3.2 |

**Keep separate (not inside M3.1–M3.3 coding without new PO auth):**

- Production DNS TXT / HTTP-01 / manual ownership verification bar (finalize under D-P3-09).
- Customer-web BFF + ACC web proof (**D-P3-05** → later **P3-M6**).
- Teams hierarchy (**D-P3-06** remains deferred).

Alternative: combine M3.1+M3.2 if contracts are locked and schema delta is tiny — **not recommended** until public-lookup RLS design is approved, because it mixes authenticated admin writes with anonymous reads.

---

## 10. Product Owner decisions required

### 10.1 Already locked (FACT — treat as constraints)

| ID | Decision | Status |
| --- | --- | --- |
| **D-P3-05** | APIs first; BFF (or equivalent) required before claiming full **MP-P3-ACC** web acceptance | Locked at kickoff |
| **D-P3-06** | Optional teams hierarchy deferred | Locked |
| **D-P3-09** | Dev: GAP-006-style hostname insertion permitted under existing **development** policy; **production verification bar defined separately** — do not treat dev insert as ownership proof | Locked direction; production bar still open |
| Phase 2 security | Verified auth + RLS + fail-closed spoof | Must preserve |
| M1 | Domains / hostname resolve **not** part of M1 | Closed |

### 10.2 Technical choices that can follow established architecture (RECOMMENDATION)

- Reuse M1 Nest patterns (`DpopBoundAuthGuard`, `PermissionsGuard`, `trustedTenantFromVerifiedAuth`, `TenantTransactionService`) for **authenticated** domain admin APIs.
- Public resolve is a **new** route class (cannot copy tenant GUC blindly).
- Conflict on duplicate hostname → **409** `STATE_CONFLICT`.
- Unknown / disallowed host → **404** without disclosure.
- Do not weaken Phase 2 authn/authz/RLS; no S5-D / platform authorization changes without separate PO approval.

### 10.3 New PO decisions required before implementation

| # | Decision | Recommended default (not approved) | Why |
| --- | --- | --- | --- |
| **D-P3-M3-01** | Domain registration authority | Customer org admin (settings/domains manage), not only platform | Matches customer self-serve branding path |
| **D-P3-M3-02** | Dev verification under D-P3-09 | Allow insert + mark `verified` via explicit **dev-only** path gated by env; never auto-verify in production | Matches locked D-P3-09 without claiming ownership |
| **D-P3-M3-03** | Production verification standard | DNS TXT (preferred) **or** HTTP well-known challenge; manual platform override as break-glass | Defensible ownership; defer exact challenge format to M3.0 design |
| **D-P3-M3-04** | Hostname format / normalization | Lowercase FQDN; reject IPs, ports, paths, leading `www` ambiguity policy, Unicode/punycode rules | Prevents normalization attacks |
| **D-P3-M3-05** | Primary-domain uniqueness / reassignment | At most one `is_primary` per org; reassignment atomic; old primary cleared | Schema currently lacks enforcement |
| **D-P3-M3-06** | Unverified / suspended / inactive org on public resolve | Serve branding **only** for verified domain + ACTIVE org; else 404 | Avoid leaking existence of suspended tenants where possible |
| **D-P3-M3-07** | Public branding allowlist | Same six M1 fields **minus** any PO-excluded (recommend confirm `supportEmail`) | Prevent private leakage |
| **D-P3-M3-08** | Cache / invalidation | Short TTL + invalidate on branding/domain change (implementation later) | Stale host maps |
| **D-P3-M3-09** | Permission key | New `customer.domains.manage` **or** reuse `customer.settings.update` for domain admin | Catalogue has no domains key today |
| **D-P3-M3-10** | Public hostname lookup under FORCE RLS | Approve design: `SECURITY DEFINER` branding resolve function **or** equivalent narrowly scoped mechanism | Required for M3.2 correctness without weakening RLS |
| **D-P3-M3-11** | Customer-web BFF timing | Remain **M6 / D-P3-05** — not required to start M3.0–M3.3 API work | ACC web proof stays deferred |

Recommendations above are **not** approved decisions.

---

## 11. MP-P3-02 and MP-P3-ACC traceability

| Requirement | Intent | Current evidence | Completeness |
| --- | --- | --- | --- |
| **MP-P3-02** — Domain mapping and hostname-to-tenant routing | Verified subdomain/domain mapping + hostname routing | Table/Prisma/RLS foundation; seed hostnames; **no** Nest mapping/resolve APIs; **no** customer-web host routing; verification lifecycle absent | **FOUNDATION ONLY — NOT COMPLETE** |
| **MP-P3-ACC** — Web branding by verified domain; membership remains data-access authority | Web shows branding by domain; data still membership-gated | M1 authenticated branding exists; public resolve missing; BFF (GAP-005) not implemented; D-P3-05 requires BFF before claiming ACC | **NOT COMPLETE** (API path can advance in M3; web ACC remains M6-dependent) |

Do **not** mark either complete based on schema presence alone.

---

## 12. Risks and dependencies

| Risk / dependency | Impact | Mitigation direction |
| --- | --- | --- |
| FORCE RLS blocks anonymous hostname SELECT | Blocks naive M3.2 | PO-approved narrow lookup design in M3.0 |
| Production verification undefined | Cannot claim “verified domain” in prod | Lock D-P3-M3-03 before prod-bound claims |
| `@Public` unused / no APP_GUARD | Easy to mis-wire public routes | Explicit public resolve pattern + tests |
| No domains permission in catalogue | Authz mapping ambiguity | Lock D-P3-M3-09; seed if new key approved |
| GAP-006 docs vs code | Teams may assume host auth works | Keep hostname display-only until M3 contracts |
| GAP-005 BFF absent | Blocks MP-P3-ACC web claim | Keep M6 separate (D-P3-05) |
| `packages/database/` still dirty/untracked package | Process risk for schema changes | Any M3 schema work needs explicit PO + preservation rules |
| Pre-existing backend typecheck noise (M1 orgs test) | CI hygiene | Out of M3 readiness scope |

---

## 13. Restrictions / preservation confirmation

| Restriction | Honored? |
| --- | --- |
| Read-only assessment — no application/source changes | **Yes** (deliverable doc only) |
| No Prisma/SQL/migrations/DB mutations/fixtures/grants/RLS edits | **Yes** |
| No OpenAPI/Zod/frontend/Flutter/AWS/KMS/services/`.env` changes | **Yes** |
| No Git add/commit/push/reset/clean/stash | **Yes** |
| No start/stop services | **Yes** |
| `packages/database/` preserved | **Yes** |
| Existing dirty/untracked files preserved | **Yes** |
| M3.0–M3.3 implementation **not** started | **Yes** |

---

## Conclusion

### READY WITH CONDITIONS

P3-M3 is ready to enter **contract/policy design (M3.0)** after PO locks §10 decisions — especially verification, public allowlist, permission key, and the FORCE RLS hostname-lookup approach. Implementation of Nest domain APIs or public resolve is **not** authorized by this assessment.

**Stopped for Product Owner review.** Await explicit P3-M3 implementation authorization before any coding, schema, or contract mutations.
