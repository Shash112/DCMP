# Phase 2.2 Milestone B — B4 Completion Report

**NestJS + Prisma runtime integration and tenant transaction context**  
**Date:** 2026-11-23  
**Branch:** `main` @ `32b6b1ae42f8cc16a9ec5e08c4cd50455e3478d9`  
**Scope:** B4 only (no B5)  
**Result:** **PASS WITH LIMITATIONS**

---

## 1. Executive summary

B4 integrates `@dcmp/database` into `@dcmp/backend` and adds a Nest `DatabaseModule` with:

- Direct `dcmp_app` Prisma connections (no `SET SESSION AUTHORIZATION` / `SET ROLE` fallback).
- `TenantTransactionService` that sets `app.current_organization_id` via `set_config(..., true)` on the **same** interactive-transaction client used for tenant queries.
- Opt-in loading (`DCMP_PRISMA_RUNTIME=true`) so existing auth `ValidationPgPool` / `PostgresAuthStore` paths remain untouched.
- Unit tests **10/10 PASS**; integration tests against `dcmp_full_schema_b2` **5/5 PASS**.
- Auth crypto unit regression **21/21 PASS**; backend `typecheck` + `nest build` **PASS**.

**Not claimed:** complete cross-tenant data isolation with seeded multi-org rows; production secret management; Nest wiring of `VerifiedAuthContext` into every domain module; global catalog grants.

No role/grant/RLS/migration/AWS changes. No commit/push.

---

## 2. Initial repository state

```text
Branch: main
HEAD:   32b6b1ae42f8cc16a9ec5e08c4cd50455e3478d9
```

Pre-existing dirty/untracked work (A/B1/B2/B3 docs, tooling, `packages/database/`) preserved.

---

## 3. Existing NestJS database architecture

| Path | Role | B4 action |
|------|------|-----------|
| `ValidationPgPool` | Auth validation pool → `dcmp_validation` as `dcmp_val_super`, then `SET SESSION AUTHORIZATION dcmp_app` | **Unchanged** |
| `PostgresAuthStore` | Auth persistence via pool + `withTenantTx` | **Unchanged** |
| `TenantMiddleware` | Untrusted client claim annotation only | **Unchanged** |
| `VerifiedAuthContext` | Trusted org/user after auth | **Interface dependency documented**; not rewritten |

Auth and Prisma runtime are **intentionally separate** connection paths.

---

## 4. `@dcmp/database` integration

- Added `"@dcmp/database": "workspace:*"` to `apps/backend/package.json`.
- Lockfile updated via `pnpm install`.
- No second Prisma schema under `apps/backend`.
- Client generated from package scripts before backend compile.

---

## 5. Prisma module and service design

```text
apps/backend/src/database/
├── database.module.ts          # Global, factory providers
├── prisma.service.ts           # extends PrismaClient; identity assert
├── prisma.types.ts
├── database-url.ts             # dcmp_app-only URL gate
├── tenant-context/
│   ├── tenant-context.types.ts # TrustedTenantContext
│   └── tenant-transaction.service.ts
├── index.ts
└── __tests__/
```

`DatabaseModule` loads only when `DCMP_PRISMA_RUNTIME=true` (see `AppModule`).

---

## 6. Runtime connection configuration

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | Prisma URL; **must** user=`dcmp_app`; refuses `dcmp_validation` / legacy full-schema DB / elevated users |
| `DCMP_PRISMA_RUNTIME` | `true` to register `DatabaseModule` |

`.env.example` updated with placeholders only (no passwords).  
Unsafe default `postgresql://dcmp_user:...@localhost:5432/...` removed from `configuration.ts`.

---

## 7. Direct `dcmp_app` authentication evidence

Integration target: `127.0.0.1:55432` / `dcmp_full_schema_b2` / user `dcmp_app` (local trust auth).

```text
current_user = dcmp_app
session_user = dcmp_app
```

Asserted in `PrismaService.assertRuntimeIdentity()` and integration test.

**Limitation:** local trust auth ≠ production password/Secrets Manager readiness.

---

## 8. Tenant context derivation and trust boundary

`TrustedTenantContext`:

- `source: 'verified_auth' | 'test_harness'`
- UUID `organizationId`
- Rejects untrusted sources (header spoof simulation covered in unit tests)

**Upstream gap (documented, not invented):** production callers must map `VerifiedAuthContext` → `TrustedTenantContext` after membership/authorization. B4 does not implement membership APIs or trust `X-Organization-Id`.

Test harness may use `source: 'test_harness'` only in automated tests.

---

## 9. Transaction-scoped GUC implementation

```typescript
await this.prisma.$transaction(async (tx) => {
  await tx.$executeRaw`
    SELECT set_config('app.current_organization_id', ${organizationId}, true)
  `;
  return fn(tx);
});
```

- GUC and queries share `tx`
- `true` = transaction-local
- No session-level `SET`
- No root-client GUC before `$transaction`

---

## 10. Connection pooling strategy

Prisma interactive transactions pin a connection for the transaction duration. Transaction-local GUCs do not persist after commit/rollback.

Integration evidence:

- After commit → GUC empty on subsequent root-client read
- Org A then Org B sequential txs → each sees only its GUC; after → empty
- Forced rollback → GUC empty afterward

---

## 11. Tenant-aware access pattern

Domain services should:

```typescript
await tenantTx.run(
  { organizationId, source: 'verified_auth', userId },
  async (tx) => tx.users.findMany(),
);
```

Do not query tenant-owned tables on the root `PrismaService` without an explicit, documented exception.

Representative read in integration: `tx.users.count()` inside the tenant callback (empty table OK; no seeding).

---

## 12. Authentication regression assessment

| Suite | Result |
|-------|--------|
| `test:auth:kms-unit` | **21/21 PASS** |
| `PostgresAuthStore` / `ValidationPgPool` source | **Not modified** |
| `DatabaseModule` default | **Off** unless `DCMP_PRISMA_RUNTIME=true` |

Full postgres auth integration suite not re-run in this session (requires validation DB + Redis/KMS fixtures); architecture isolation preserves prior Phase 2.1 path. Recommend PO re-run `test:auth:postgres` when convenient.

---

## 13. Global catalog permission dependencies

Still **not granted** to `dcmp_app` (B3):

- `permissions`
- `license_plans`
- `license_plan_entitlements`
- `application_releases`

B4 does **not** query these tables and does **not** propose/execute grants.

If a future domain service needs them: stop for PO approval with minimum `SELECT` proposal.

---

## 14. Unit test results

```text
pnpm --filter @dcmp/backend test:database:unit
```

| Suite | Pass |
|-------|------|
| database-url | 4 |
| TrustedTenantContext | 3 |
| TenantTransactionService | 3 |
| **Total** | **10/10 PASS** |

---

## 15. Integration test results

```text
pnpm --filter @dcmp/backend test:database:integration
```

| Test | Result |
|------|--------|
| Direct dcmp_app identity | **PASS** |
| GUC on same tx client | **PASS** |
| No GUC after commit | **PASS** |
| No leak across sequential txs | **PASS** |
| GUC cleared after rollback | **PASS** |

**Total: 5/5 PASS**

**NOT RUN / NOT CLAIMED:** multi-org row-level isolation with seeded orgs (no seeding allowed; empty DB).

---

## 16. CI validation

`.github/workflows/ci.yml`:

- Placeholder `DATABASE_URL=postgresql://dcmp_app@127.0.0.1:55432/dcmp_ci_placeholder` for generate/typecheck/build
- New step: `pnpm --filter @dcmp/backend test:database:unit`
- Integration tests **not** required in CI (no validation PG service); documented for local/harness runs

---

## 17. Files created or modified

### Created

- `apps/backend/src/database/**` (module, services, types, tests)
- `doc/PHASE_2_2_MILESTONE_B4_NESTJS_PRISMA_RUNTIME_INTEGRATION_REPORT.md`

### Modified

- `apps/backend/package.json` (workspace dep + scripts)
- `apps/backend/src/app.module.ts` (opt-in DatabaseModule)
- `apps/backend/src/config/configuration.ts` (no elevated default URL)
- `.env.example` (dcmp_app Prisma docs; no secrets)
- `.github/workflows/ci.yml` (unit test step + placeholder URL user)
- `pnpm-lock.yaml` (workspace link)

### Unchanged (explicit)

- S00–S14, migration runner/ledger
- Roles, grants, RLS
- `PostgresAuthStore`, `ValidationPgPool`
- AWS resources

---

## 18. Limitations

1. Cross-tenant **data** isolation with real rows not proven (empty `dcmp_full_schema_b2`).
2. `VerifiedAuthContext` → `TrustedTenantContext` wiring not implemented in HTTP pipeline.
3. Local trust auth for `dcmp_app` ≠ production credentials.
4. Global catalog SELECTs still missing (by design until PO grant approval).
5. Domain modules still placeholders — no full repository layer.
6. Full auth postgres integration suite not re-executed in this B4 run.

---

## 19. Remaining security risks

| Risk | Mitigation / next |
|------|-------------------|
| Developers using root Prisma for tenant tables | Document pattern; B5 behavioral suite |
| Enabling runtime without verified auth mapping | Keep `DCMP_PRISMA_RUNTIME` off until wired |
| Spoofed org headers | Already untrusted; GUC only from TrustedTenantContext |
| Elevated DATABASE_URL misconfig | URL gate refuses elevated users/DBs |

---

## 20. B5 readiness assessment

Ready to start B5 when authorized:

- [x] Prisma + Nest foundation with transaction-local GUC
- [x] Direct dcmp_app evidence
- [ ] Seeded two-tenant fixtures (B5) without mutating protected auth DB
- [ ] Cross-tenant deny/allow behavioral matrix
- [ ] Wire `VerifiedAuthContext` into tenant transactions for HTTP paths

**Do not begin B5 without product-owner approval.**

---

## Classification legend (this milestone)

| Area | Status |
|------|--------|
| Nest `@dcmp/database` consume | **Implemented** |
| PrismaService lifecycle | **Implemented** + **Unit/Integration-tested** |
| Direct dcmp_app auth | **Integration-tested** (local trust) |
| Transaction-local GUC | **Implemented** + **Integration-tested** |
| Pool GUC non-leak | **Integration-tested** |
| Trusted tenant boundary types | **Implemented** + **Unit-tested** |
| HTTP verified-auth wiring | **Not verified** / dependency documented |
| Multi-org RLS row proof | **Not verified** |
| Global catalog grants | **Blocked** (no grants; not required by B4 code) |
| AWS / migrations / roles | **Not changed** |

---

## Confirmations

| Control | Status |
|---------|--------|
| No S00–S14 / runner / ledger changes | Confirmed |
| No role/grant/RLS changes | Confirmed |
| No AWS operations | Confirmed |
| Auth persistence isolated | Confirmed |
| No commit / push | Confirmed |
| Prior untracked work preserved | Confirmed |
