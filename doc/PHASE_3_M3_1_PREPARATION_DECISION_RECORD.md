# P3-M3.1 Preparation — Clarification Decision Record

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Authority | Product Owner accepted P3-M3.0; this record proposes M3.1 prep clarifications |
| Status | **PREPARATION LOCK CANDIDATE** — await PO acceptance before M3.1 implementation |
| Implementation | **Not authorized** |

Authoritative inputs: M3.0 decision record + alignment report; M3 readiness assessment; existing `dcmp_sec_definer` / FORCE RLS patterns (S00, S08, S15).

---

## C1 — Challenge secret exposure

### Decision

| Rule | Lock |
| --- | --- |
| Plaintext `challengeValue` | Returned **only** in `POST .../verification` issue/refresh response (`DomainVerificationChallenge`) |
| Persistence | Store **only** `challenge_secret_hash` (e.g. SHA-256 hex of canonical secret bytes) |
| `DomainView` / list / confirm / primary / revoke responses | **Never** include plaintext or hash |
| Logging | Never log plaintext; audit may record `domainId`, `challengeKind`, expiry, outcome codes only |
| Replacement | New issue/refresh **supersedes** prior outstanding challenge: rotate hash + `challenge_expires_at`, clear `challenge_consumed_at`, prior plaintext becomes useless |
| Single-use confirm | On successful confirm set `challenge_consumed_at`; clear or retain hash but mark consumed |
| Replay | Confirm with consumed/superseded/expired/missing challenge → **400** `VERIFICATION_CHALLENGE_INVALID` |
| Rate limit | Confirm attempts → **429** `RATE_LIMITED` |

### Response schemas (separate)

- **Issuance:** `DomainVerificationChallenge` — includes one-time `challengeValue` + `challengeExpiresAt`.
- **Ordinary domain:** `DomainView` — may include `challengeKind` + `challengeExpiresAt` (metadata only) while a challenge is outstanding; **no** `challengeValue`.

---

## C2 — Canonical expiry naming

### Decision

**Canonical API field name: `challengeExpiresAt`.**

| Surface | Field |
| --- | --- |
| `DomainView` | `challengeExpiresAt: string \| null` |
| `DomainVerificationChallenge` | `challengeExpiresAt: string` (required) |
| DB column | `challenge_expires_at TIMESTAMPTZ NULL` |
| Domain lifecycle | Remains `verificationStatus` / `verification_status` — **not** conflated with challenge expiry |

**Applied in M3.1 prep:** Zod, shared-types, and OpenAPI renamed challenge response `expiresAt` → `challengeExpiresAt` (essential contract consistency correction; reported in prep report).

Challenge expiry does **not** automatically change `verification_status` (expired pending domain stays `pending_verification` until re-issue or revoke).

---

## C3 — Domain lifecycle field naming

### Decision

**API:** `verificationStatus`  
**Database:** `verification_status`  
**Do not** use a bare column/API name `status` for domains (avoids collision with `organizations.status`).

### Enum values (API + DB text/check)

| Value | Meaning |
| --- | --- |
| `pending_verification` | Registered; not publicly resolvable |
| `verified` | Eligible for public resolve when org ACTIVE |
| `revoked` | Soft-revoked; not publicly resolvable |

### Proposed `organization_domains` columns (additive; not present today)

| DB column | Type | Null | Default | Purpose / constraints |
| --- | --- | --- | --- | --- |
| `verification_status` | `TEXT` | NOT NULL | `'pending_verification'` | CHECK ∈ {pending_verification, verified, revoked} |
| `challenge_kind` | `TEXT` | NULL | NULL | `dns_txt` \| `dev_only` while challenge outstanding; NULL when none |
| `challenge_secret_hash` | `TEXT` | NULL | NULL | Hash only; never plaintext |
| `challenge_expires_at` | `TIMESTAMPTZ` | NULL | NULL | Challenge validity; API `challengeExpiresAt` |
| `challenge_consumed_at` | `TIMESTAMPTZ` | NULL | NULL | Set on successful confirm; blocks replay |
| `verified_at` | `TIMESTAMPTZ` | NULL | NULL | Set when entering `verified` |
| `revoked_at` | `TIMESTAMPTZ` | NULL | NULL | Set when entering `revoked` |
| `is_primary` | `BOOLEAN` | NOT NULL | `false` | Existing; add **partial unique** one primary per org |
| `hostname` | `TEXT` | NOT NULL | — | Existing GLOBAL UNIQUE |
| `organization_id` | `UUID` | NOT NULL | — | Existing |

**Primary uniqueness (recommended):**

```sql
CREATE UNIQUE INDEX organization_domains_one_primary_per_org
  ON public.organization_domains (organization_id)
  WHERE is_primary = true AND verification_status <> 'revoked';
```

(Exact predicate to be finalized in implementation authorization; revoked rows must not block a new primary.)

**Existing columns kept:** `id`, `organization_id`, `hostname`, `is_primary`, `created_at`.

---

## C4 — SECURITY DEFINER public hostname lookup

### Decision (design)

Reuse the established **`dcmp_sec_definer`** pattern (S00/S15): `NOLOGIN`, `NOSUPERUSER`, `NOBYPASSRLS`, `NOINHERIT`.

**Do not assume SECURITY DEFINER bypasses FORCE RLS.** With `FORCE ROW LEVEL SECURITY`, the table owner and definer are still subject to RLS unless a policy applies to that role or the role has `BYPASSRLS`.

**Chosen model (matches password-recovery):**

1. Function `dcmp_security.resolve_public_branding_by_hostname(p_hostname text)`  
   - `SECURITY DEFINER`  
   - `OWNER TO dcmp_sec_definer`  
   - `SET search_path = pg_catalog, public, pg_temp`  
   - No dynamic SQL; schema-qualified identifiers only.
2. **Table privileges for `dcmp_sec_definer`:** narrow `SELECT` on `organization_domains`, `organizations`, `organization_settings` (column grants preferred where practical for settings/logo).
3. **FORCE RLS policies:** permissive `FOR SELECT TO dcmp_sec_definer USING (true)` on those tables only — same pattern as S15 `sec_definer_*` policies. This does **not** grant `dcmp_app` broader table access.
4. **EXECUTE:** `REVOKE ALL … FROM PUBLIC`; `GRANT EXECUTE … TO dcmp_app` only.
5. **Function body filters:** exact lowercase hostname match; `verification_status = 'verified'`; `revoked_at IS NULL` / status not revoked; `organizations.status = 'ACTIVE'`; `deleted_at` null if applicable; return **only** five public branding fields (from `logo_url` + `settings->'branding'`).
6. **No rows / ineligible:** return zero rows (Nest maps to HTTP 404). Do not raise org existence details.
7. **Nest:** anonymous route calls function via Prisma/`$queryRaw` as `dcmp_app`; **never** sets `TrustedTenantContext` from hostname.
8. **Migrations:** only `dcmp_migrator` (or bootstrap) may create/replace function; ownership remains `dcmp_sec_definer`; catalog validate asserts `NOBYPASSRLS` on runtime roles (S10).

### Why `dcmp_app` EXECUTE is safe

`dcmp_app` can invoke the function but cannot `SELECT` arbitrary domain rows cross-tenant under existing restrictive GUC policies. The function returns a fixed public shape only. Hostname still cannot authorize data APIs.

### Rejected alternatives

| Alternative | Why rejected |
| --- | --- |
| Disable FORCE RLS | Violates Phase 2 invariants |
| `BYPASSRLS` on `dcmp_app` or definer without need | Expands blast radius; existing definer is explicitly `NOBYPASSRLS` |
| Broad `GRANT SELECT` on domains to anonymous/app | Weakens isolation |
| Superuser application connection | Forbidden |

### Unverified live attributes

Role attributes above are verified from **source migrations** (S00). Live cluster `rolbypassrls` / ownership was **not** queried in this prep task (no DB connection authorized). Implementation must re-verify on target DB before apply.

### PO approval still needed

Accept this C4 design (reuse `dcmp_sec_definer` + selective `USING (true)` policies) vs inventing a new dedicated definer role. **Recommendation:** reuse `dcmp_sec_definer` for consistency with S15.

---

## Unresolved risks requiring PO approval before M3.1 coding

1. **Accept C1–C4** as written (including contract rename C2 already applied to Zod/types/OpenAPI).  
2. **Accept C4** reuse of `dcmp_sec_definer` + SELECT policies `USING (true)` for that role only.  
3. **Migration ID / ledger:** next S-series number for domain lifecycle + function (do not invent without PO/migration process).  
4. **Whether public resolve ships in M3.1 or waits for M3.2** — plan treats schema + authenticated APIs as M3.1 core; public function+route as **separately controlled** dependency (default: M3.2).  
5. **Permission DB seed** for `customer.domains.manage` → ORG_OWNER/ORG_ADMIN (catalogue TS already has the key).

No other silent policy changes.
