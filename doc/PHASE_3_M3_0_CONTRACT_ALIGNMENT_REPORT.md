# P3-M3.0 — Domain Policy Lock & API Contract Alignment Report

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Authority | Product Owner — P3-M3.0 contract alignment only |
| Decision record | `doc/PHASE_3_M3_0_CONTRACT_DECISION_RECORD.md` |
| Readiness | `doc/PHASE_3_M3_READINESS_ASSESSMENT.md` |
| Nest / Prisma / SQL / DNS / cache / frontend | **Not started** |
| Conclusion | **P3-M3.0 CONTRACTS ALIGNED — AWAITING PO REVIEW** |

---

## 1. Approved PO decisions (recorded)

| ID | Summary |
| --- | --- |
| D-P3-M3-01 | Customer admins manage own-org domains; no platform/S5-D |
| D-P3-M3-02 | Explicit dev-only verification; fail closed in production; not DNS proof |
| D-P3-M3-03 | Production = DNS TXT; lifecycle contracted; no DNS execution in M3.0 |
| D-P3-M3-04 | Lowercase canonical FQDN; exact match; reject IPs/ports/paths/ambiguous |
| D-P3-M3-05 | At most one primary; atomic reassignment; revoke clears primary |
| D-P3-M3-06 | Public resolve only if verified + ACTIVE org; else 404 |
| D-P3-M3-07 | Public fields: 5 colors/logo/favicon; exclude supportEmail + private |
| D-P3-M3-08 | Short TTL + invalidation design; no cache implementation |
| D-P3-M3-09 | `customer.domains.manage` → ORG_OWNER + ORG_ADMIN only |
| D-P3-M3-10 | SECURITY DEFINER public lookup **design** only |
| D-P3-M3-11 | BFF / MP-P3-ACC deferred to M6 |

---

## 2. Domain API endpoint contracts

### Authenticated (permission `customer.domains.manage`)

| Method | Path | Success | Key errors |
| --- | --- | --- | --- |
| GET | `/api/v1/domains` | 200 `DomainListResponse` | 401, 403 |
| POST | `/api/v1/domains` | 200 `DomainView` | 400, 401, 403, **409** duplicate hostname |
| POST | `/api/v1/domains/{id}/verification` | 200 `DomainVerificationChallenge` | 400, 401, 403, 404 |
| POST | `/api/v1/domains/{id}/verification/confirm` | 200 `DomainView` | 400 `VERIFICATION_CHALLENGE_INVALID`, 401, 403, 404, 429 |
| PATCH | `/api/v1/domains/{id}/primary` | 200 `DomainView` | 400, 401, 403, 404 |
| DELETE | `/api/v1/domains/{id}` | 200 `DomainView` (revoked) | 401, 403, 404 |

All authenticated routes: tenant from verified auth only; cross-tenant domain id → **404**.

### Public (anonymous)

| Method | Path | Success | Key errors |
| --- | --- | --- | --- |
| GET | `/api/v1/public/branding-by-hostname?hostname=` | 200 `PublicBrandingView` | 400 invalid hostname, **404** unknown/unverified/revoked/inactive org |

Does **not** set `TrustedTenantContext`. Not an authentication shortcut.

**Hostname authority for public resolve:** query parameter `hostname` only. Arbitrary client `X-Forwarded-Host` is **not** trusted infrastructure metadata. Edge proxies that rewrite Host must be explicitly trusted by deployment policy outside this API contract.

---

## 3. Request and response schemas

| Schema | Package / OpenAPI |
| --- | --- |
| `CanonicalHostnameSchema` | Zod |
| `RegisterDomainSchema` | Zod + `DomainRegisterRequest` |
| `DomainViewSchema` / `DomainListResponseSchema` | Zod + OpenAPI |
| `DomainVerificationChallengeSchema` | Zod + OpenAPI |
| `ConfirmDomainVerificationSchema` (empty) | Zod + OpenAPI |
| `SetPrimaryDomainSchema` (`confirm: true`) | Zod + OpenAPI |
| `PublicBrandingByHostnameQuerySchema` | Zod |
| `PublicBrandingViewSchema` | Zod + OpenAPI |

Authenticated M1 branding schemas were **not** modified.

---

## 4. Public branding allowlist (D-P3-M3-07)

Included: `primaryColor`, `secondaryColor`, `accentColor`, `logoUrl`, `faviconUrl` (all nullable strings).

Excluded: `supportEmail`, org id/code, status, membership, roles, permissions, license, settings JSON, custom CSS.

---

## 5. Verification lifecycle

### Domain status

`pending_verification` → `verified` (on successful confirm) → `revoked` (DELETE soft-revoke).

No hard-delete in this contract.

### Challenge (orthogonal)

| Field | Role |
| --- | --- |
| `challengeKind` | `dns_txt` \| `dev_only` |
| `challengeValue` | Presented once on issue/refresh only; server stores **hash** only (C1) |
| `challengeExpiresAt` | Canonical challenge validity timestamp (C2; replaces prior `expiresAt` alias) |
| Confirm | Checks DNS TXT (prod, later) or env-gated dev path; expired → `VERIFICATION_CHALLENGE_INVALID` |

Replay: each issued challenge secret is single-use; re-initiate replaces prior outstanding challenge (prior value invalid). Rate-limit confirm attempts (429 `RATE_LIMITED`).

Dev vs prod: production runtime **must refuse** `dev_only` confirm/initiate.

---

## 6. Hostname normalization policy (D-P3-M3-04)

- Require already-lowercase FQDN matching Zod/OpenAPI pattern.
- IDN only as punycode `xn--` labels.
- Exact equality match against stored canonical hostname.
- No parent/suffix matching; no IP literals; no ports/paths/query/fragment/trailing dot.

---

## 7. Permission mapping (D-P3-M3-09)

| Artifact | M3.0 status |
| --- | --- |
| `PermissionKey.CUSTOMER_DOMAINS_MANAGE` | **Added** (TypeScript catalogue) |
| Role mapping ORG_OWNER / ORG_ADMIN | **Documented**; DB `permissions` / `role_permissions` seed **deferred to M3.1** |
| Employees / platform | Not granted |
| Public resolve | No permission |

---

## 8. FORCE RLS lookup architecture (D-P3-M3-10) — design only

**Problem (FACT):** `organization_domains` is FORCE RLS with `organization_id = app.current_organization_id`. Anonymous resolve does not know the org before lookup.

**Approved design direction (not implemented):**

1. Create a `SECURITY DEFINER` function owned by a locked migrator/definer role (not `dcmp_app` superuser).
2. Fixed `search_path` to `pg_catalog, public` (or equivalent locked path).
3. Input: canonical hostname text.
4. Logic: exact match join `organization_domains` ↔ `organizations` ↔ branding sources; require `verification_status = verified`, not revoked, org `ACTIVE`.
5. Return **only** the five public branding columns (or nulls).
6. `EXECUTE` granted only to a tightly scoped role used by a dedicated Nest public-resolve path (or `dcmp_app` **only** for this function — never broad table bypass).
7. Fail closed → no row → API 404.
8. Application **never** uses the hostname to construct `TrustedTenantContext` for data APIs.

**Forbidden alternatives:** disable FORCE RLS; `GRANT SELECT` on domains/settings to anonymous; superuser app URL; dynamic SQL.

M3.1/M3.2 must implement under separate PO authorization + SQL review.

---

## 9. Error response conventions

| Situation | HTTP | Code |
| --- | --- | --- |
| Invalid hostname / body | 400 | `VALIDATION_ERROR` |
| Missing/cross-tenant domain | 404 | `RESOURCE_NOT_FOUND` |
| Duplicate hostname | 409 | `STATE_CONFLICT` |
| Expired/missing challenge | 400 | `VERIFICATION_CHALLENGE_INVALID` |
| Confirm rate limit | 429 | `RATE_LIMITED` |
| Authn / authz | 401 / 403 | existing |
| Public ineligible host | 404 | `RESOURCE_NOT_FOUND` (no disclosure) |

---

## 10. Cache and invalidation (D-P3-M3-08) — design only

| Event | Action |
| --- | --- |
| Branding PATCH (M1) | Invalidate public branding cache keys for all verified hostnames of org |
| Domain verify / revoke / primary change | Invalidate hostname key |
| TTL | Short configurable (RECOMMENDATION: ≤ 60s default until measured) |

No Redis/cache code in M3.0.

---

## 11. Security threat mitigations (contract-level)

| Threat | Mitigation in contract |
| --- | --- |
| Unknown / unverified host | 404 |
| Suffix / parent confusion | Exact FQDN only |
| Spoofed forwarded-host | Public API uses query `hostname` only |
| Dev verify in prod | Fail closed (D-P3-M3-02) |
| Private data leak | Dedicated `PublicBrandingView` |
| Hostname as tenant authority | Explicitly forbidden |
| Challenge replay | Hashed storage + expiry + single-use |
| Duplicate hosts | UNIQUE + 409 |

---

## 12. MP-P3-02 / MP-P3-ACC traceability

| Requirement | After M3.0 | Still required |
| --- | --- | --- |
| **MP-P3-02** | Contracts + policy locked | Schema extension, Nest domain admin, public resolve + SECURITY DEFINER, live security suite |
| **MP-P3-ACC** | Not advanced to complete | Public resolve + customer-web + **BFF (M6 / D-P3-05)** |

M3.0 does **not** mark either requirement complete.

---

## 13. Exact files changed

| Action | Path |
| --- | --- |
| **Created** | `packages/validation-schemas/src/domain.schema.ts` |
| **Created** | `packages/shared-types/src/domain.ts` |
| **Created** | `doc/PHASE_3_M3_0_CONTRACT_DECISION_RECORD.md` |
| **Created** | `doc/PHASE_3_M3_0_CONTRACT_ALIGNMENT_REPORT.md` |
| **Modified** | `packages/validation-schemas/src/index.ts` |
| **Modified** | `packages/shared-types/src/index.ts` |
| **Modified** | `packages/shared-types/src/permissions.ts` |
| **Modified** | `packages/shared-types/__tests__/permissions.catalogue.unit.spec.ts` |
| **Modified** | `packages/api-contracts/src/routes.ts` |
| **Modified** | `packages/api-contracts/src/status-codes.ts` |
| **Modified** | `docs/DCMP_API_OpenAPI_v1.0.yaml` |

**Not modified:** `packages/database/**`, Prisma, SQL, Nest modules, frontend, `.env`, Git, M1 branding contracts.

---

## 14. Typecheck / validation commands executed

```text
pnpm --filter @dcmp/validation-schemas build
pnpm --filter @dcmp/shared-types build
pnpm --filter @dcmp/api-contracts build
pnpm --filter @dcmp/validation-schemas typecheck
pnpm --filter @dcmp/shared-types typecheck
pnpm --filter @dcmp/api-contracts typecheck
# from apps/backend (tsx available there):
node --import tsx --test ../../packages/shared-types/__tests__/permissions.catalogue.unit.spec.ts
```

| Check | Result |
| --- | --- |
| `@dcmp/validation-schemas` build + typecheck | **PASS** |
| `@dcmp/shared-types` build + typecheck | **PASS** |
| `@dcmp/api-contracts` build + typecheck | **PASS** |
| Permissions catalogue unit (`15` tests, includes 66-key catalogue) | **PASS** |

---

## 15. Remaining implementation dependencies (M3.1+)

1. Schema/migration: verification lifecycle columns; primary uniqueness; soft-revoke fields (PO-authorized SQL).
2. Permission catalogue DB seed + ORG_OWNER/ORG_ADMIN `role_permissions` mapping.
3. Nest domains module (authenticated APIs).
4. SECURITY DEFINER public branding function + Nest public route (no trusted-tenant from hostname).
5. DNS TXT confirm implementation (prod) + env-gated `dev_only`.
6. Cache invalidation wiring (optional later).
7. Live HTTP/Postgres security acceptance (M3.3).
8. Customer-web + BFF for MP-P3-ACC (M6).

### Architecture conflict (explicit)

**Approved lifecycle fields are not present on the current `organization_domains` table.** M3.0 contracts intentionally describe the target logical model. Implementing Nest against today’s columns alone would be incomplete — M3.1 must reconcile schema under separate authorization without silently broadening M3.0.

---

## Restriction confirmation

| Restriction | Honored? |
| --- | --- |
| Contract/docs/types only | **Yes** |
| No Nest / Prisma / SQL / DB ops / SECURITY DEFINER creation | **Yes** |
| No DNS / Redis / frontend / AWS / `.env` / Git mutations | **Yes** |
| `packages/database/` + dirty/untracked preserved | **Yes** |
| M3.1–M3.3 not started | **Yes** |
| M1 branding contracts unchanged | **Yes** |

---

## Conclusion

### P3-M3.0 CONTRACTS ALIGNED — AWAITING PO REVIEW

Policy decisions D-P3-M3-01…11 are recorded; OpenAPI, Zod, shared types, routes, and permission key contracts are aligned. **No M3 Nest implementation is authorized until this alignment is reviewed and accepted.**
