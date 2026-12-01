# ADR-031 — Tenant Isolation: PostgreSQL RLS + Application Authorization

| Field                 | Value                                                                              |
| --------------------- | ---------------------------------------------------------------------------------- |
| ADR                   | **ADR-031**                                                                        |
| Title                 | Tenant Isolation — PostgreSQL Row-Level Security and Application Authorization     |
| Status                | **Accepted**                                                                       |
| Date                  | 2026-11-23                                                                         |
| Milestone             | Phase 2.2 Milestone A (governance)                                                 |
| Implementation status | **NOT IMPLEMENTED** in NestJS runtime (target architecture only)                   |
| Supersedes gap        | GAP-002 (application-only MVP recommendation)                                      |
| Related prior ADRs    | ADR-001, ADR-002, ADR-008, ADR-012, ADR-025, ADR-029 (Phase 2.1 database register) |

---

## 1. Context

DCMP is a multi-tenant SaaS platform on a shared PostgreSQL 16 schema. Phase 2.1 validated dual-tier RLS policies, composite tenant foreign keys, and least-privilege roles in a disposable harness. NestJS domain modules (beyond auth) do not yet establish transaction-local tenant context or enforce organization-scoped repositories.

`doc/ARCHITECTURE_GAPS_AND_OPEN_DECISIONS.md` GAP-002 previously recommended application-level isolation for MVP with RLS deferred. The AI Implementation Master Plan Phase 2 requires RLS SQL migrations and a non-owner runtime role. The product owner has approved **both layers**: application authorization **and** PostgreSQL RLS.

This ADR records the **approved target architecture**. It does **not** claim NestJS already integrates RLS session settings for product APIs.

---

## 2. Decision

**Adopt defense-in-depth tenant isolation:**

1. **Application authorization (primary control plane):** Authenticated membership, permissions, and organization ownership must be validated in NestJS before any tenant-owned mutation or privileged read.
2. **PostgreSQL RLS (mandatory safety net):** Every tenant-owned table enforces organization boundaries via dual-tier permissive/restrictive policies (ADR-001, ADR-025), using transaction-local tenant context.
3. **Trusted tenant context only:** Organization identity for data access comes from server-side authentication context (verified session / access token claims + membership lookup), never from client-supplied organization IDs or tenant headers as an authorization source.
4. **Fail closed:** Missing, invalid, or mismatched tenant context must deny access at application and database layers.

---

## 3. Detailed architecture

### 3.1 Ownership boundary

- Every tenant-owned resource includes a non-null `organization_id` (or is a tenant-root `organizations` row addressed by `id`).
- Composite unique keys and composite FKs (ADR-002) prevent cross-tenant relational corruption.

### 3.2 Application layer responsibilities

- Resolve the caller from DPoP-bound access credentials (or future BFF-brokered equivalent).
- Load membership and permission grants for the active organization.
- Reject requests that attempt to act on another organization’s resources even if IDs are guessed.
- Set database tenant context **only after** authentication and membership checks succeed.
- Platform and support paths use separate roles/policies (ADR-008, ADR-009, ADR-018); they are not “tenant bypass” GUCs on `dcmp_app`.

### 3.3 Database layer responsibilities

- Runtime role `dcmp_app` (or successor) operates under FORCE RLS where specified.
- Transaction-local: `set_config('app.current_organization_id', <uuid>, true)` (third argument `true` = local to transaction).
- Policies compare `organization_id` (or org root `id`) to that setting (ADR-001).
- Dual-tier composition (ADR-025): permissive allowlists + restrictive deny-by-default semantics.

### 3.4 How the layers complement each other

| Concern                            | Application authorization | PostgreSQL RLS                          |
| ---------------------------------- | ------------------------- | --------------------------------------- |
| Who is the user?                   | Yes (authn)               | No                                      |
| May this role perform this action? | Yes (RBAC)                | Limited (role grants)                   |
| Is this row in the caller’s org?   | Yes (repository filters)  | Yes (policy)                            |
| Developer forgot a `where` clause  | May leak                  | Blocks                                  |
| Compromised SQL / ad-hoc query     | May leak                  | Blocks                                  |
| Spoofed `X-Organization-Id`        | Must ignore               | Irrelevant if GUC never set from header |

Application authorization remains required for **capability** control (permissions). RLS remains required for **data partition** integrity.

### 3.5 Connection pooling

- Tenant GUC must be transaction-local so pooled connections cannot retain prior tenant state.
- Prefer transaction pooling modes compatible with `SET LOCAL` / `set_config(..., true)`.
- Integration tests must prove GUC does not leak across sequential requests on the same physical connection.

### 3.6 Background jobs

- Workers must establish the correct organization context inside the same transaction as tenant-owned queries.
- Jobs without a tenant (platform-wide) must use an explicitly authorized platform role/path, not an empty tenant GUC against tenant-owned tables.

### 3.7 Platform administration

- Platform lifecycle and cross-tenant operational controls use dedicated roles (e.g. `dcmp_platform_admin`) and command-scoped privileges (ADR-012, ADR-029).
- Support access uses SSA / grant-bound paths (ADR-018, ADR-026), not ambient admin GUCs.

### 3.8 Cross-tenant access

- Must fail closed at API (403/404 per security design) and at DB (`0 rows` or permission errors under RLS — never silent cross-tenant success).

---

## 4. Alternatives considered

| Option                                                       | Outcome                                                            |
| ------------------------------------------------------------ | ------------------------------------------------------------------ |
| A. Application-only isolation (GAP-002 prior recommendation) | **Rejected** — insufficient against developer error and direct SQL |
| B. RLS-only without app RBAC                                 | **Rejected** — RLS does not encode fine-grained permissions        |
| C. Separate database per tenant                              | **Rejected** — contradicts approved shared-schema SaaS design      |
| D. RLS + application authorization                           | **Accepted**                                                       |

---

## 5. Consequences

### Positive

- Aligns with Master Plan Phase 2 and Phase 2.1 validated SQL.
- Defense in depth for tenant data.
- Clear failure mode for spoofed client tenant headers.

### Negative / costs

- Requires Prisma/raw transaction helpers to set GUC consistently (ADR-033).
- Pooling and PgBouncer configuration must be correct.
- Slightly higher implementation complexity than app-only filters.

### Non-claims

- RLS is **validated in SQL harnesses**, not yet **wired into NestJS product repositories**. Implementation belongs to Milestone B+.

---

## 6. Security implications

- Client headers (`X-Organization-Id`, `X-Tenant-Slug`) may aid **routing/display** in development only; they **must never authorize**.
- Empty tenant GUC must not yield unrestricted reads.
- Platform/support elevation must be explicit, audited, and time-bounded.

---

## 7. Implementation requirements (future)

1. `TenantContext` derived from verified auth, not headers.
2. Repository helpers that open a transaction, set GUC, then query.
3. RBAC guards on all tenant mutate/read endpoints.
4. Platform-admin module uses platform role connections, not `dcmp_app` with forged GUC.
5. Background job framework documents tenant-binding rules.

---

## 8. Testing requirements (future)

- Two-tenant API isolation suite (Master Plan Phase 2 exit).
- Pool reuse GUC non-leakage tests.
- Negative tests: spoofed org header, missing membership, cross-tenant IDOR.
- RLS policy tests for new tenant-owned tables when stages apply.

---

## 9. Dependencies

- ADR-033 (Prisma + raw SQL transaction/GUC helpers).
- ADR-034 (staged SQL remains authority for RLS DDL).
- Existing Phase 2.1 ADR-001/025 policies.
- Phase 2.2 Milestone B schema runtime adoption.

---

## 10. Migration considerations

- Do not weaken Stage 1–7 RLS policies when adopting Prisma.
- New tenant-owned tables must ship with RLS in the same migration stage (ADR-013/001).

---

## 11. Related documents

- `doc/ARCHITECTURE_GAPS_AND_OPEN_DECISIONS.md` (GAP-002)
- `doc/PHASE_2_1_1_ARCHITECTURAL_DECISION_REGISTER.md`
- `docs/DCMP_Security_and_Tenant_Isolation_Design_v1.0.docx`
- `docs/DCMP_AI_Implementation_Master_Plan_v1.0.docx` §7.3
- `doc/PHASE_2_2_READINESS_AND_IMPLEMENTATION_PLAN.md`
