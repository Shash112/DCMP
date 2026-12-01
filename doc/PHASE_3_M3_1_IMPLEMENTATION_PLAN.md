# P3-M3.1 — Implementation Plan (Preparation Only)

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Status | **PLAN ONLY** — implementation not authorized |
| Depends on | PO acceptance of `PHASE_3_M3_1_PREPARATION_DECISION_RECORD.md` (C1–C4) |
| Out of default M3.1 coding | Public Nest route + live ACC web (M3.2 / M6) unless PO expands scope |

---

## 0. Explicit implementation boundaries

**In scope when separately authorized as M3.1:**

- Additive SQL migration(s): domain lifecycle + challenge columns, primary partial unique index, permission catalogue seed + ORG_OWNER/ORG_ADMIN mapping.
- Prisma model alignment for `organization_domains` (under `packages/database/` promotion rules).
- Nest **authenticated** domains module (CRUD/lifecycle per M3.0 contracts).
- Unit + mocked HTTP + live PostgreSQL HTTP tests for authenticated domain APIs.
- Optional **prep SQL** for `dcmp_security.resolve_public_branding_by_hostname` if PO authorizes function in same migration wave — otherwise defer function + anonymous route to **M3.2**.

**Out of scope for M3.1 unless PO expands:**

- Customer-web hostname routing / BFF (D-P3-M3-11 / D-P3-05 → M6).
- DNS TXT network lookup production path may be stubbed behind interface with fail-closed prod behavior until verified DNS client is approved.
- Redis/cache implementation (design only D-P3-M3-08).
- Manual platform domain override.
- Hard-delete of domain history.
- Teams APIs; S5-D; locations/departments redesign.

---

## 1. Dependency-ordered work breakdown

### Phase A — Database / schema (blocking)

| Step | Work | Notes |
| --- | --- | --- |
| A1 | Draft migration `S2x_organization_domains_lifecycle.sql` (number TBD by ledger) | Additive columns per C3; CHECK constraints; indexes |
| A2 | Partial unique index for one primary per org | Predicate excludes revoked |
| A3 | Seed `permissions` row `customer.domains.manage` | Description for catalogue |
| A4 | Map permission to `ORG_OWNER` and `ORG_ADMIN` via existing role_permissions pattern | Not employees/platform |
| A5 | (Optional / M3.2) SECURITY DEFINER function + `dcmp_sec_definer` SELECT grants/policies | Per C4; EXECUTE to `dcmp_app` |
| A6 | Prisma model update + generate client | Preserve dirty tree discipline; no silent DB volume wipe |
| A7 | Rollback script notes | DROP columns only if empty/unused; never DROP hostname unique |

**Migration sequence recommendation:** A1–A4 first → Nest authenticated APIs → A5 with public route as M3.2 unless PO bundles.

### Phase B — Authenticated NestJS domain APIs

Expected new module (mirror locations/departments):

| Path | Role |
| --- | --- |
| `apps/backend/src/modules/domains/domains.module.ts` | Prisma-runtime gated |
| `domains.controller.ts` | Routes from `API_ROUTES.ORGANIZATIONS.DOMAIN*` |
| `domains.service.ts` | Zod + `TenantTransactionService` + audit |
| `domains.errors.ts` | 404 / 409 / `VERIFICATION_CHALLENGE_INVALID` |
| `dto/` | Swagger DTOs |
| `__tests__/` | unit, http.unit, postgres.integration |

| Endpoint | Behavior summary |
| --- | --- |
| `GET /domains` | List org domains; `DomainView[]` envelope `{ items }` |
| `POST /domains` | Register canonical hostname; status `pending_verification`; optional `setAsPrimary` only if already verified **or** defer primary until verified (recommend: **primary only when verified** — align with D-P3-M3-05) |
| `POST /domains/{id}/verification` | Issue/refresh challenge; return `DomainVerificationChallenge` with plaintext once; store hash |
| `POST /domains/{id}/verification/confirm` | Validate hash path; DNS/dev policy; set verified; consume challenge |
| `PATCH /domains/{id}/primary` | Atomic clear+set; require verified |
| `DELETE /domains/{id}` | Soft-revoke; clear primary if needed |

**Security stack:** `DpopBoundAuthGuard` + `PermissionsGuard` + `@RequirePermissions(customer.domains.manage)` + `trustedTenantFromVerifiedAuth` + `TenantTransactionService`.

**Audit categories (propose):** `DOMAIN_REGISTER`, `DOMAIN_VERIFICATION_ISSUE`, `DOMAIN_VERIFIED`, `DOMAIN_PRIMARY_SET`, `DOMAIN_REVOKE` — add to `AuthAuditCategory` during implementation.

**setAsPrimary on register:** Prefer **reject or ignore until verified** to avoid public resolve of unverified primary; document in implementation kickoff. **Unresolved micro-decision for PO:** allow pending primary flag vs verified-only primary (recommendation: verified-only).

### Phase C — Security and acceptance testing

| Layer | Evidence class | Examples |
| --- | --- | --- |
| Unit | Mocked TX | Zod hostname; hash storage; challenge replace; consume/replay; primary atomic mock |
| Mocked Nest HTTP | No PG | 401/403; employee deny; spoof claim; validation 400 |
| Live PostgreSQL HTTP | `dcmp_c2_rbac` as `dcmp_app` | A/B isolation; duplicate hostname 409; cross-tenant id 404; ORG_OWNER/ADMIN allow; employee deny; revoke; primary switch; challenge expiry/replay; **dev_only fail closed when env=production** |
| Live SQL privilege checks | Direct as roles | `dcmp_app` cannot SELECT other-tenant domains; function EXECUTE returns public fields only (when A5 present) |

Do **not** label mocked suites as live RLS proof.

### Phase D — Public resolver dependency (default M3.2)

| Component | Depends on |
| --- | --- |
| Lifecycle columns + verified domains | Phase A |
| `resolve_public_branding_by_hostname` | C4 + A5 |
| Nest `GET /public/branding-by-hostname` | Function + `@Public`/unguarded pattern + Zod query |
| Cache invalidation | M1 branding PATCH hooks + domain mutations (design D-P3-M3-08) |

Public resolve must never set trusted tenant context.

---

## 2. Files/modules expected to change (when authorized)

| Area | Expected paths |
| --- | --- |
| SQL | `infrastructure/database-validation/full-schema/migrations/S2x_*.sql` (+ proposals/) |
| Prisma | `packages/database/prisma/models/01_platform.prisma` |
| Nest | `apps/backend/src/modules/domains/**`, `app.module.ts`, `auth-audit.service.ts`, `package.json` scripts |
| Contracts | Already largely done in M3.0; only drift fixes |
| Docs | M3.1 execution report after coding |

---

## 3. Permission and role mapping

| Key | Roles |
| --- | --- |
| `customer.domains.manage` | `ORG_OWNER`, `ORG_ADMIN` |

Already in TypeScript catalogue (M3.0). DB seed + `role_permissions` in Phase A3–A4.

---

## 4. Rollback considerations

- Prefer additive migrations; rollback = stop using Nest module + optional column drop only if never written in prod.
- Do not drop `hostname` UNIQUE.
- Function rollback: `DROP FUNCTION` + drop sec_definer policies/grants introduced for branding.
- Permission seed: delete mapping rows; avoid deleting shared `permissions` row if referenced.

---

## 5. Testing strategy summary

| Suite | Command pattern (planned) |
| --- | --- |
| Unit + mocked HTTP | `test:p3:m31:unit` |
| Live PG HTTP | `test:p3:m31:postgres` via `set-c22-rbac-env.ts` |
| Public resolve (M3.2) | Separate `test:p3:m32:*` |

Evidence categories must remain separated in the future execution report.

---

## 6. Sequence diagram (dependency)

```text
PO accepts C1–C4
    → A1–A4 schema + permission seed
    → Prisma generate
    → Nest authenticated domains + tests
    → [PO] authorize A5 + public route (M3.2 default)
    → M3.3 combined security acceptance
    → M6 BFF/web for MP-P3-ACC
```
