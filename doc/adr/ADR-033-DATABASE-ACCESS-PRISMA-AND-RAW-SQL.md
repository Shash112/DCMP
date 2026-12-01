# ADR-033 — Database Access: Prisma Client + Raw SQL for Specialized Operations

| Field                 | Value                                                                                |
| --------------------- | ------------------------------------------------------------------------------------ |
| ADR                   | **ADR-033**                                                                          |
| Title                 | Backend Database Access — Prisma Client with Raw SQL for Specialized Operations      |
| Status                | **Accepted**                                                                         |
| Date                  | 2026-11-23                                                                           |
| Milestone             | Phase 2.2 Milestone A (governance)                                                   |
| Implementation status | **NOT IMPLEMENTED** in NestJS (auth today uses raw `pg`; `@dcmp/database` not wired) |
| Related prior ADRs    | ADR-004 (Prisma multi-file schema structure), ADR-001/025 (RLS), ADR-031, ADR-034    |

---

## 1. Context

NestJS authentication persistence currently uses a dedicated `pg` pool (`PostgresAuthStore` / validation pool patterns). An untracked local package `packages/database/` contains a Prisma multi-file schema (`prisma/schema.prisma` + `prisma/models/*.prisma`) and a generated client under `src/generated/client`, consistent with Phase 2.1 ADR-004 (`prismaSchemaFolder`).

Product-owner decision for Phase 2.2: **Prisma Client is the default typed data-access mechanism** for normal domain repositories, while **raw SQL remains permitted** for specialized PostgreSQL features (RLS context setup, advanced constraints, specialized queries).

This ADR records the target integration of `@dcmp/database` with NestJS. It does **not** wire Prisma into the runtime or modify `packages/database/`.

---

## 2. Decision

1. **Default path:** Domain repositories use **Prisma Client** from `@dcmp/database` (once the package is intentionally adopted in the workspace and Nest module).
2. **Specialized path:** **Raw SQL** (Prisma `$executeRaw` / `$queryRaw`, or a controlled `pg` helper) is allowed for:
   - Transaction-local RLS / GUC setup (`set_config`)
   - Operations poorly expressed in Prisma
   - Advanced PostgreSQL features already defined in staged SQL
3. All tenant-owned access must be **transaction-aware**.
4. **Tenant context (ADR-031)** must be established **in the same transaction** as tenant-owned queries.
5. Connection pooling must not leak tenant context.
6. Repositories must enforce organization ownership in application filters **in addition to** RLS.
7. Avoid duplicated business rules across Prisma and raw SQL paths (prefer shared domain services).
8. Database errors must be mapped to safe API errors without leaking internals.

---

## 3. Detailed architecture

### 3.1 Intended NestJS integration

```text
Auth / request → TenantContext (verified)
  → DomainService
    → Repository
      → prisma.$transaction(async (tx) => {
           await setTenantGuc(tx, orgId)   // raw SQL
           return tx.model.operation(...)  // Prisma
         })
```

- Provide a Nest provider (e.g. `PrismaService` / `DatabaseModule`) exporting the generated client.
- Prefer interactive transactions for any request that sets tenant GUC.
- Platform-admin and audit-writer paths may use separate clients/roles (ADR-008), not the tenant app role with forged context.

### 3.2 When to use Prisma vs raw SQL

| Use Prisma                        | Use raw SQL                                                  |
| --------------------------------- | ------------------------------------------------------------ |
| CRUD on mapped models             | `select set_config('app.current_organization_id', $1, true)` |
| Relations Prisma expresses safely | Complex RLS diagnostics / policy checks                      |
| Typed filters/pagination          | Engine features not in Prisma Client API                     |
| Ordinary domain queries           | One-off maintenance scripts (still reviewed)                 |

### 3.3 Transaction and pooling rules

- Set GUC with transaction locality (`true` / `SET LOCAL` semantics).
- Never set tenant GUC on a connection outside a transaction that is returned to the pool.
- Prove non-leakage with integration tests (ADR-031).

### 3.4 Ownership enforcement

- Every tenant repository method accepts or reads `organizationId` from `TenantContext`.
- Prisma `where` clauses include `organizationId` for tenant-owned models.
- RLS remains the backstop if a clause is omitted.

### 3.5 Error handling

- Translate Prisma / PG errors to stable API error codes.
- Do not return SQLSTATE detail, connection strings, or schema dumps to clients.
- Log internally with request IDs (existing Pino patterns).

### 3.6 Relationship to current auth `pg` usage

- Auth store may continue on raw `pg` during transition if required for proven Phase 2.1 behavior.
- New **domain** modules should not proliferate ad-hoc pools; converge on `@dcmp/database` + shared transaction helpers.
- Long-term: reduce duplicate pool configurations.

### 3.7 Package posture

- `packages/database/` is currently **untracked locally** with generated client artifacts.
- Promotion into git, `.gitignore` rules for generated output, and workspace dependency wiring are **Milestone B+ engineering tasks**, not part of this ADR’s documentation-only milestone.
- Existing Phase 2.1 ADR-004 (multi-file Prisma layout) remains in force.

---

## 4. Alternatives considered

| Option                                  | Outcome                                                                         |
| --------------------------------------- | ------------------------------------------------------------------------------- |
| A. Prisma only (no raw SQL)             | **Rejected** — cannot cleanly set transaction-local RLS GUCs / some PG features |
| B. Raw `pg` only                        | **Rejected** — loses typed domain productivity and schema coupling via Prisma   |
| C. Prisma default + raw SQL specialized | **Accepted**                                                                    |
| D. Multiple ORMs                        | **Rejected** — operational and consistency cost                                 |

---

## 5. Consequences

### Positive

- Typed repositories for Phase 3+ domains.
- Explicit escape hatch for RLS and PG-specific needs.
- Aligns with validated Prisma multi-file schema work.

### Negative / costs

- Team must discipline raw SQL usage.
- Need shared helpers so every repo does not reinvent GUC setup.
- Package promotion and Nest DI wiring still outstanding.

### Non-claims

- NestJS does **not** currently import `@dcmp/database`.
- Prisma runtime integration is **not complete**.

---

## 6. Security implications

- Raw SQL must use parameterized queries only.
- Never interpolate organization IDs or user input into SQL strings.
- Role used by Prisma must be the least-privilege app role, not a superuser.
- Interactive transactions must not hold locks longer than necessary.

---

## 7. Implementation requirements (future)

1. Add `@dcmp/database` workspace dependency to `@dcmp/backend` when packaging is approved.
2. Nest `DatabaseModule` with lifecycle hooks.
3. `withTenantTransaction(orgId, fn)` helper.
4. Repository coding standard: Prisma default; raw SQL reviewed.
5. Error mapping filter/utility.

---

## 8. Testing requirements (future)

- Unit: GUC helper sets and clears correctly inside transactions.
- Integration: Prisma query under RLS returns only tenant rows.
- Negative: missing GUC yields zero rows / fail closed.
- Pool reuse test across requests.

---

## 9. Dependencies

- ADR-031 (tenant isolation).
- ADR-034 (SQL authority; Prisma schema sync).
- Phase 2.1 ADR-004 (multi-file Prisma).
- Milestone B schema runtime adoption.

---

## 10. Migration considerations

- Do not generate a competing Prisma Migrate history that diverges from staged SQL (ADR-034).
- Prisma schema changes follow SQL authority workflow.

---

## 11. Related documents

- `doc/PHASE_2_1_19_PRISMA_COMPATIBILITY_REPORT.md`
- `doc/PHASE_2_1_1_ARCHITECTURAL_DECISION_REGISTER.md` (ADR-004)
- `packages/database/prisma/` (local, untracked — inspect only)
- `doc/PHASE_2_2_READINESS_AND_IMPLEMENTATION_PLAN.md`
