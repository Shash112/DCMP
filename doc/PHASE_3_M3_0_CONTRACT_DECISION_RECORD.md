# P3-M3.0 — Domain Policy Lock & Contract Decision Record

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Authority | Product Owner (P3-M3.0 contract / policy lock) |
| Status | **LOCKED for implementation planning** |
| Nest / Prisma / SQL / DNS / cache implementation | **Not authorized** (await M3.1+) |
| Readiness input | `doc/PHASE_3_M3_READINESS_ASSESSMENT.md` |

---

## Approved Product Owner decisions

### D-P3-M3-01 — Domain registration authority

Customer organization administrators register and manage domains for **their own** organization only.

- No platform operator domain APIs in M3.
- No S5-D or platform authorization changes.

### D-P3-M3-02 — Development verification

Explicit **development-only** verification is permitted (aligned with D-P3-09 / GAP-006).

| Rule | Lock |
| --- | --- |
| Marking | Challenges with `challengeKind=dev_only` and `developmentOnly=true` |
| Production | Must **fail closed** if a development-only path is attempted |
| Representation | Must **not** claim DNS ownership proof |
| Activation | Impossible under production env policy |

### D-P3-M3-03 — Production verification

**DNS TXT** is the approved initial production verification standard.

M3.0 defines lifecycle and contracts only — **no** DNS lookup, challenge execution, or manual platform override.

### D-P3-M3-04 — Hostname format

Strict canonical FQDN policy:

- Lowercase ASCII / punycode A-labels only (Unicode IDN rejected until punycode).
- Exact hostname match; **no** suffix / parent-domain resolution.
- Reject IP literals, ports, paths, query strings, fragments, trailing dots, schemes.
- Ambiguous input is rejected (no permissive “fix-up”).

### D-P3-M3-05 — Primary domain

At most **one** primary domain per organization.

- Primary switch is **atomic** (clear previous primary + set new in one transaction).
- Domain must be `verified` and not `revoked` to become primary.
- On revoke of current primary: primary flag cleared; **no** automatic replacement.
- Soft-revoke only; hard-delete of domain history requires a separate future decision.

### D-P3-M3-06 — Public resolution policy

Public branding resolve succeeds only when:

1. Domain is `verified` under the applicable environment policy.
2. Domain is not `revoked`.
3. Organization is `ACTIVE`.

Otherwise HTTP **404** with no existence disclosure.

### D-P3-M3-07 — Public branding allowlist

**Included:** `primaryColor`, `secondaryColor`, `accentColor`, `logoUrl`, `faviconUrl`.

**Excluded:** `supportEmail`, organization id/code, status/lifecycle, users/membership, roles/permissions, license, arbitrary settings JSON, custom CSS.

Dedicated `PublicBrandingView` — **not** the authenticated M1 branding response.

### D-P3-M3-08 — Cache policy

Design-only: short configurable TTL; invalidate on branding update and on domain verify / revoke / delete / primary change. No cache implementation in M3.0.

### D-P3-M3-09 — Permission model

New customer key: **`customer.domains.manage`**.

| Role | Grant |
| --- | --- |
| `ORG_OWNER` | Yes |
| `ORG_ADMIN` | Yes |
| Employee / other customer roles | No |
| Platform roles | No |

Public branding resolve is anonymous and does **not** use this permission.

Catalogue TypeScript updated in M3.0; **DB seed / role_permissions mapping deferred to M3.1** (no migrations in M3.0).

### D-P3-M3-10 — Public hostname lookup under FORCE RLS

Approved **design** for a narrowly scoped PostgreSQL `SECURITY DEFINER` hostname→public branding lookup function.

Must: exact hostname; return only public branding fields; fixed `search_path`; no dynamic SQL; tightly controlled owner/EXECUTE; unavailable as a general app query helper; preserve FORCE RLS and app authz; fail closed.

Must **not**: disable FORCE RLS; grant broad table access; use superuser app connections; return private fields; set tenant GUC from hostname for data APIs.

**No function/SQL/grants created in M3.0.**

### D-P3-M3-11 — BFF and web acceptance

BFF remains deferred to **P3-M6** (D-P3-05). M3 API work does **not** complete MP-P3-ACC. No customer-web hostname routing in M3.0.

---

## Locked API surface (contract)

### Authenticated (`customer.domains.manage`)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/v1/domains` | List org domains |
| POST | `/api/v1/domains` | Register hostname |
| POST | `/api/v1/domains/{id}/verification` | Issue/refresh challenge |
| POST | `/api/v1/domains/{id}/verification/confirm` | Confirm verification |
| PATCH | `/api/v1/domains/{id}/primary` | Atomic set primary |
| DELETE | `/api/v1/domains/{id}` | Soft-revoke |

### Public (anonymous)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/v1/public/branding-by-hostname?hostname=` | Public branding only |

Authoritative hostname for public resolve: **`hostname` query parameter**. Do not trust arbitrary client `X-Forwarded-Host` as infrastructure truth.

---

## Verification lifecycle (minimal)

| Domain status | Meaning |
| --- | --- |
| `pending_verification` | Registered; not eligible for public resolve |
| `verified` | Eligible (with ACTIVE org) |
| `revoked` | Soft-revoked; not eligible |

Challenge expiration is **separate** from domain status: an outstanding challenge has `challengeExpiresAt`; expiry invalidates the challenge for confirm (`VERIFICATION_CHALLENGE_INVALID`) without automatically revoking the domain.

Challenge kinds: `dns_txt` (production) | `dev_only` (development).

---

## Architecture conflict note (FACT)

Current SQL/Prisma `organization_domains` has only `id`, `organization_id`, `hostname`, `is_primary`, `created_at`. Lifecycle fields and public lookup function are **contract/design dependencies for M3.1+** — not implemented in M3.0.
