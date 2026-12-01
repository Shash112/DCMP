# Phase 2.2 Milestone B — B5 Completion Report

**Two-tenant isolation, HTTP auth→tenant wiring, and security exit validation**  
**Date:** 2026-11-23  
**Branch:** `main` @ `32b6b1ae42f8cc16a9ec5e08c4cd50455e3478d9`  
**Result:** **PASS WITH LIMITATIONS**

---

## 1. Executive summary

B5 completed on an **approved isolated** database `dcmp_b5_tenant_isolation` (PostgreSQL 16.10, `127.0.0.1:55432`).

Evidence as **`dcmp_app`** (`current_user` = `session_user` = `dcmp_app`):

- Organization A reads only its locations; cannot see Organization B.
- Organization B reads only its locations; cannot see Organization A.
- Cross-tenant insert denied by RLS policy `app_locations_r` (SQLSTATE `42501`).
- Cross-tenant update/delete affect **0** rows.
- Missing GUC → zero tenant rows (fail closed).
- Spoofed org header/body rejected by `trustedTenantFromVerifiedAuth`.
- Concurrent A/B transactions isolated; rollback clears GUC and does not persist.

Protected databases unchanged: `dcmp_validation` (9), `dcmp_full_schema_b2` (63), `dcmp_full_schema_validation` (64).

`trustedTenantFromTestHarness` hardened: **only** `NODE_ENV=test` (env override removed).

**Limitations:** Full HTTP DPoP + Prisma e2e against B5 DB not executed (auth persistence remains on `dcmp_validation`); `test:auth:postgres` not re-run this session; multi-org membership switcher still not a product API.

No AWS / role-grant / RLS-policy / S00–S14 content / volume / commit changes.

---

## 2. Scope and safety boundaries

| Boundary | Status |
|----------|--------|
| Only `dcmp_b5_tenant_isolation` created/fixtured | Confirmed |
| No drop/recreate of existing DBs | Confirmed |
| No volume deletion | Confirmed |
| No AWS | Confirmed |
| No git commit/push | Confirmed |

---

## 3. Test environment and database identity

| Item | Value |
|------|-------|
| PostgreSQL | 16.10 |
| Host / port | `127.0.0.1` / `55432` |
| Database | `dcmp_b5_tenant_isolation` |
| Schema | S00–S14 via B2 runner; ledger **15** rows |
| Setup identity | `dcmp_val_super` (fixtures only) |
| App identity | `dcmp_app` (all application tests) |

---

## 4. Test database isolation evidence

Before/after public table counts:

| Database | Before | After |
|----------|--------|-------|
| `dcmp_validation` | 9 | 9 |
| `dcmp_full_schema_b2` | 63 | 63 |
| `dcmp_full_schema_validation` | 64 | 64 |
| `dcmp_b5_tenant_isolation` | (created) | 63 tables + ledger 15 |

---

## 5. Fixture creation strategy

Tool: `infrastructure/database-validation/tools/provision-b5-fixtures.mjs`

| Entity | ID | Notes |
|--------|-----|-------|
| Org A | `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` | `B5_ORG_A` |
| Org B | `bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb` | `B5_ORG_B` |
| User A | `a1111111-1111-4111-8111-111111111111` | member of A |
| User B | `b2222222-2222-4222-8222-222222222222` | member of B |
| Location A | `a3333333-3333-4333-8333-333333333333` | tenant-owned |
| Location B | `b4444444-4444-4444-8444-444444444444` | tenant-owned |

Setup role: `dcmp_val_super`. Application queries: `dcmp_app` only.

---

## 6. Authentication context integration

| Component | Status |
|-----------|--------|
| `trustedTenantFromVerifiedAuth` | Implemented + unit-tested |
| Spoof fail-closed (header/body) | **PASS** |
| `@VerifiedAuth` / `@TrustedTenant` | Implemented |
| `test_harness` only if `NODE_ENV=test` | Hardened (no env override) |
| Session org binding (`authorizeProtectedResource`) | Existing auth (inspected) |

DB matrix uses `test_harness` under `NODE_ENV=test` with the same `TenantTransactionService` path production would use after `@TrustedTenant`.

---

## 7–12. Cross-tenant / spoof / missing-context results

Command: `pnpm --filter @dcmp/backend test:database:b5` → **15/15 PASS**

| ID | Test | Result |
|----|------|--------|
| A1 | `dcmp_app` identity | **PASS** |
| A2 | Org A read own / deny B | **PASS** |
| B2 | Org B read own / deny A | **PASS** |
| C1 | Missing GUC → 0 locations | **PASS** |
| C2 | Malformed tenant rejected | **PASS** |
| D1 | Spoofed X-Organization-Id | **PASS** |
| D2 | Body org override | **PASS** |
| E1 | Direct RLS cross-read | **PASS** |
| E2 | Mismatched insert → RLS `42501` | **PASS** |
| E3 | Cross-tenant update count 0 | **PASS** |
| E4 | Cross-tenant delete count 0 | **PASS** |
| E5 | Own insert/read/delete | **PASS** |
| F1 | Concurrent A/B isolation | **PASS** |
| F2 | Post-concurrent GUC empty | **PASS** |
| F3 | Rollback no leak / no persist | **PASS** |

---

## 13. Direct PostgreSQL RLS evidence

- Cross-tenant insert error: policy `app_locations_r`, SQLSTATE `42501`.
- Application filters were **not** required for deny (explicit `where: { organization_id: ORG_B }` still returned 0 under Org A GUC).
- Root Prisma client without GUC returned 0 locations despite 2 rows existing.

---

## 14–15. Concurrent / rollback / pooling

F1–F3 **PASS** (see matrix).

---

## 16. Regression results

| Suite | Result |
|-------|--------|
| `test:database:unit` | **18/18 PASS** |
| `test:database:integration` (B4) | **5/5 PASS** |
| `test:database:b5` | **15/15 PASS** |
| `test:auth:kms-unit` | **21/21 PASS** |
| Backend typecheck | **PASS** |
| `test:auth:postgres` | **NOT RUN** this session |

---

## 17. CI validation

- B5 full matrix requires local/isolated PG with fixtures (`provision-b5-fixtures.mjs`); not added as mandatory CI job without a PG 16 service.
- Documented commands for harness use.
- Unit mapper tests remain covered via `test:database:unit` in CI.

---

## 18. Files created or modified (B5 completion)

### Created / updated

- `infrastructure/database-validation/tools/apply-full-schema-migrations.mjs` — allowlist `dcmp_b5_tenant_isolation`
- `infrastructure/database-validation/tools/provision-b5-fixtures.mjs`
- `apps/backend/src/database/tenant-context/trusted-tenant-from-auth.ts` (hardened)
- `apps/backend/src/common/decorators/verified-auth.decorator.ts`
- `apps/backend/src/database/__tests__/b5-two-tenant.isolation.spec.ts`
- `apps/backend/src/database/__tests__/set-b5-env.ts`
- `apps/backend/src/database/__tests__/trusted-tenant-from-auth.unit.spec.ts`
- `apps/backend/package.json` — `test:database:b5`
- This report

### Not modified

- S00–S14 SQL content, roles/grants/RLS policies, AWS, protected DB data shapes beyond read verification

---

## 19. Remaining limitations

1. HTTP DPoP end-to-end against B5 Prisma DB not run (auth store still `dcmp_validation`).
2. `test:auth:postgres` not re-executed in this session.
3. Multi-org membership switching API not present (single-org session model).
4. Local trust auth ≠ production secrets.
5. Global catalog grants still ungranted (unused by B5 location tests).

---

## 20. Security findings

| Finding | Severity | Notes |
|---------|----------|-------|
| Cross-tenant insert blocked by RLS | Expected **PASS** | `42501` / `app_locations_r` |
| Cross-tenant update/delete silent 0-row | Expected **PASS** | RLS fail-closed |
| No unexpected cross-tenant allow | None observed | |

---

## 21. Phase 2 exit-gate assessment

| Gate | Status |
|------|--------|
| B1–B4 foundation | Prior accepted |
| Isolated two-tenant RLS proof (B5) | **Met** (locations matrix as `dcmp_app`) |
| VerifiedAuth → TrustedTenant | **Met** (mapper + units; decorator ready) |
| Full HTTP auth + Prisma on one DB | **Limitation** |
| Independent PO acceptance of Phase 2 close | **Required** — this report does **not** auto-close Phase 2 |

---

## 22. Final recommendation

**Recommend B5 as PASS WITH LIMITATIONS.**

Product-owner should independently review this evidence before declaring Phase 2 complete. **Do not begin the next milestone without explicit authorization.**

### Reproduce

```text
node infrastructure/database-validation/tools/provision-b5-fixtures.mjs
pnpm --filter @dcmp/backend test:database:b5
```

---

## Confirmations

| Control | Status |
|---------|--------|
| Protected DBs unmodified | Confirmed |
| App tests as `dcmp_app` | Confirmed |
| No AWS / grant / RLS policy / S00–S14 edits | Confirmed |
| No commit/push | Confirmed |
| Prior dirty/untracked preserved | Confirmed |
