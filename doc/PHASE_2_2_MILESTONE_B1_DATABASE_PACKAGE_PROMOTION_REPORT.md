# Phase 2.2 Milestone B — B1 Completion Report

**Database package promotion (`@dcmp/database`)**  
**Date:** 2026-11-23  
**Branch:** `main` @ `32b6b1ae42f8cc16a9ec5e08c4cd50455e3478d9`  
**Scope:** B1 only (no B4 / B5 / Nest integration / DB mutations)  
**Result:** **PASS WITH LIMITATIONS**

---

## 1. Executive summary

`packages/database/` is promoted as a maintainable pnpm workspace package `@dcmp/database@0.1.0` under strategy **P1** (commit schema and package source; **do not** commit generated Prisma Client).

- Workspace already included `packages/*`; package is discoverable via `pnpm --filter @dcmp/database`.
- Multi-file Prisma schema validates; Client generates to `src/generated/client` (63 models).
- Generated output is gitignored; `.env` remains gitignored.
- `build:packages` succeeds with a placeholder `DATABASE_URL` (no DB connection / no mutations).
- CI updated narrowly to supply a placeholder `DATABASE_URL` and run `prisma:validate`.

**Staged SQL remains authoritative (ADR-034).** Prisma schema validation and Client generation do **not** prove live PostgreSQL equivalence (RLS, privileges, partial indexes, etc. are SQL-managed).

No NestJS/Prisma runtime wiring, no role/grant/RLS/migration changes, no AWS, no commit/push.

---

## 2. Initial repository state

```text
Branch: main
HEAD:   32b6b1ae42f8cc16a9ec5e08c4cd50455e3478d9

 M doc/ARCHITECTURE_GAPS_AND_OPEN_DECISIONS.md
 M doc/PHASE_2_1_1_ARCHITECTURAL_DECISION_REGISTER.md
?? doc/DCMP_COMPLETE_PROJECT_PROGRESS_AUDIT.md
?? doc/PHASE_2_2_MILESTONE_A_COMPLETION_REPORT.md
?? doc/PHASE_2_2_MILESTONE_B2_MIGRATION_LEDGER_REPORT.md
?? doc/PHASE_2_2_MILESTONE_B3_RUNTIME_ROLE_REPORT.md
?? doc/PHASE_2_2_MILESTONE_B_PREFLIGHT_REPORT.md
?? doc/PHASE_2_2_READINESS_AND_IMPLEMENTATION_PLAN.md
?? doc/adr/
?? infrastructure/database-validation/full-schema/bootstrap/
?? infrastructure/database-validation/tools/
?? packages/database/
```

`packages/database/` was present and untracked; preserved throughout.

---

## 3. Package inventory

| Path | Role |
|------|------|
| `packages/database/package.json` | Package metadata, scripts, exports |
| `packages/database/prisma/schema.prisma` | Generator + datasource |
| `packages/database/prisma/models/*.prisma` | 7 model files / 63 models |
| `packages/database/src/index.ts` | Convenience re-export documentation surface |
| `packages/database/src/generated/client/` | Generated Client (**gitignored**) |
| `packages/database/src/compat_smoke.{mjs,cjs}` | Optional local smoke (not wired into CI) |
| `packages/database/tsconfig.json` | Typecheck config for `src/index.ts` |
| `packages/database/README.md` | Package usage + ADR-034 note |
| `packages/database/.env` | Local `DATABASE_URL` only (**gitignored**) |
| `packages/database/node_modules/` | Local install (ignored via root `node_modules/`) |

No NestJS dependency. Prisma `^6.16.0` retained (resolved 6.19.3 in lockfile; no major upgrade).

---

## 4. Package architecture

```text
@dcmp/database
├── prisma/                 # Multi-file schema (directory schema mode)
│   ├── schema.prisma       # generator + datasource
│   └── models/             # domain model slices
├── src/
│   ├── index.ts            # re-export notes
│   └── generated/client/   # prisma generate output (ignored)
└── package.json            # exports → generated client
```

**Exports:** `.` and `./client` → `src/generated/client` (types + JS).  
**Build:** `prisma generate` only (deterministic Client recreation).  
**No application repositories / tenant helpers** (deferred to B4).

---

## 5. Prisma schema synchronization assessment

### Entity inventory

Compared Prisma `model` names to S10 63-table catalog:

| Check | Result |
|-------|--------|
| Prisma model count | 63 |
| SQL expected tables | 63 |
| Missing in Prisma | none |
| Extra in Prisma | none |

Includes `refresh_idempotency_records` and `generated_files`.

### Verified alignment (representative)

| Concern | Assessment |
|---------|------------|
| UUID PKs / `gen_random_uuid()` defaults | Present via `@db.Uuid` + `dbgenerated` |
| `timestamptz` | `@db.Timestamptz(6)` |
| JSONB | `Json` |
| BYTEA (refresh ciphertext/iv/tag) | `Bytes` |
| Composite tenant uniques `(organization_id, id)` | Widespread `@@unique` |
| S14 `checklist_version_snapshots (organization_id, checklist_version_id)` | Present |
| S14 `support_access_grants (organization_id, support_access_request_id)` | Present |
| S11 `security_events` columns (`event_source`, `recorded_by`, `actor_id`, `correlation_id`) | Present |
| Composite FKs / relations | Modeled across files |

### Intentionally incomplete in Prisma (not treated as sync failures)

See §6. Column-by-column / index-by-index equivalence to live PostgreSQL was **not** exhaustively proven in B1 (would require DB introspection or a dedicated schema-diff tool). Validation is inventory + critical-path review + `prisma validate` / `generate`.

### Mismatch classification

| Item | Severity | Notes |
|------|----------|-------|
| Partial unique `uq_users_org_email_active` on `(organization_id, lower(email)) WHERE deleted_at IS NULL` | **Low** (SQL-only) | Not representable as standard Prisma `@@unique`; remains SQL-managed |
| CHECK constraints / hex CHECKs on hashes | **Low** (SQL-only) | Documented by Prisma comments |
| RLS / FORCE RLS / policies | **N/A** | SQL-only by design (ADR-031/034) |
| `dcmp_security.*` tables | **N/A** | Outside 63-entity public catalog; not Prisma models |
| Prisma 7 deprecation warning for `package.json#prisma` | **Low** | Stay on Prisma 6; no upgrade in B1 |

No critical/high schema corrections required for promotion. No SQL migration files modified.

---

## 6. SQL-only feature inventory

Must remain SQL-managed (not claimed as Prisma-equivalent):

- Row Level Security and FORCE RLS (S08+)
- Dual-tier permissive/restrictive policies
- Role privileges / grants (S00, S09)
- SECURITY DEFINER functions and `dcmp_security` schema
- Triggers (audit immutability, org lifecycle, refresh idempotency)
- CHECK constraints
- Partial / expression indexes (e.g. active user email)
- Deferred constraint attributes
- Migration ledger (`dcmp_migration`) — B2; not a Prisma model
- Extension setup (`pgcrypto`) beyond Client usage

**Explicit statement:** Staged SQL (`S00`–`S14`) is authoritative. Prisma is a synchronized application access layer, not a full PostgreSQL feature mirror.

---

## 7. Package and workspace integration changes

| Item | Change |
|------|--------|
| `pnpm-workspace.yaml` | No change (`packages/*` already covers `@dcmp/database`) |
| Root `package.json` | No change |
| `pnpm-lock.yaml` | Already listed `packages/database`; **no dependency version change** in B1 |
| Package scripts | `build`, `typecheck`, `generate`, `lint`, prisma scripts |
| Package exports | Point at generated Client |
| README / tsconfig / `src/index.ts` | Added |

Consumers (B4) must declare `"@dcmp/database": "workspace:*"` to resolve the package from app packages. Root does not depend on it directly.

---

## 8. Generated Client handling

| Requirement | Status |
|-------------|--------|
| Output location `src/generated/client` retained | Yes |
| Not committed (gitignore) | Yes — `packages/database/src/generated/` |
| Recreated via `prisma:generate` / `build` | Yes |
| Deterministic with Prisma 6.x + schema | Yes |
| No hand-written code found in generated tree requiring preservation | Confirmed (standard Prisma Client artifacts only) |

---

## 9. `.gitignore` / Prettier ignore changes

**`.gitignore` added:**

```gitignore
packages/database/src/generated/
```

(Existing `packages/database/.env` retained.)

**`.prettierignore` added:**

```gitignore
packages/database/src/generated/
```

No broad ignore patterns that hide schema, SQL, docs, or tests.

---

## 10. Validation commands and results

Environment: placeholder `DATABASE_URL=postgresql://127.0.0.1:55432/dcmp_ci_placeholder` (no live apply; passwords not logged).

| Check | Command / action | Result |
|-------|------------------|--------|
| Workspace discovery | `pnpm ls --filter @dcmp/database` | **PASS** |
| Prisma validate | `pnpm --filter @dcmp/database prisma:validate` | **PASS** |
| Prisma generate | `pnpm --filter @dcmp/database prisma:generate` | **PASS** (63 models in Client) |
| Package typecheck | `pnpm --filter @dcmp/database typecheck` | **PASS** |
| Package build | `pnpm --filter @dcmp/database build` | **PASS** |
| Root package builds | `pnpm run build:packages` | **PASS** (5 packages) |
| Generated ignored | `git check-ignore …/generated/client/index.js` | **PASS** |
| Schema not ignored | `prisma/schema.prisma` | **PASS** (trackable) |
| Source not ignored | `src/index.ts` | **PASS** (trackable) |
| `.env` ignored | `packages/database/.env` | **PASS** |
| Live DB schema equivalence | — | **NOT RUN** (B1 non-goal) |
| Nest/Prisma integration | — | **NOT RUN** (B4) |

Prisma CLI prints a Prisma 7 upgrade tip and `package.json#prisma` deprecation warning — informational only; **no upgrade performed**.

---

## 11. CI readiness assessment

File: `.github/workflows/ci.yml`

Narrow changes:

1. `DATABASE_URL` placeholder env on `build:packages` / typecheck / app build steps (no secrets).
2. Explicit step: `pnpm --filter @dcmp/database prisma:validate`.

Documented CI sequence for the database package:

1. `pnpm install --frozen-lockfile`
2. `pnpm --filter @dcmp/database prisma:generate` (via `build:packages`)
3. `pnpm --filter @dcmp/database prisma:validate`
4. Package/root typecheck (after generate)
5. No DB apply, no AWS credentials, no production env

Full auth/database integration CI remains out of B1.

---

## 12. Known limitations

1. Prisma ↔ live PostgreSQL feature parity is incomplete by design (SQL-only features).
2. Exhaustive column/index/default diff vs S00–S14 was not automated; inventory + critical checks + validate/generate used.
3. `compat_smoke` scripts are local helpers; not part of CI; may reference older DB names — do not treat as B1 acceptance tests.
4. Apps do not yet depend on `@dcmp/database` (B4).
5. Prisma 6 → 7 migration (config file) deferred.
6. Local `.env` may point at a validation database; must never be committed.

---

## 13. Files created or modified

### Created / updated under package

- `packages/database/package.json` (exports, scripts)
- `packages/database/tsconfig.json`
- `packages/database/src/index.ts`
- `packages/database/README.md`

### Repository integration

- `.gitignore` (generated Client path)
- `.prettierignore` (generated Client path)
- `.github/workflows/ci.yml` (placeholder `DATABASE_URL` + validate step)
- `doc/PHASE_2_2_MILESTONE_B1_DATABASE_PACKAGE_PROMOTION_REPORT.md` (this report)

### Preserved (not rewritten)

- All `prisma/models/*.prisma` and `schema.prisma` content (no SQL-driven redesign)
- Prior milestone docs, B2/B3 tools, `packages/database/` prior artifacts
- S00–S14 SQL, migration runner, roles/grants

---

## 14. Final Git status (expected)

```text
 M .gitignore
 M .prettierignore
 M .github/workflows/ci.yml
 M doc/ARCHITECTURE_GAPS_AND_OPEN_DECISIONS.md
 M doc/PHASE_2_1_1_ARCHITECTURAL_DECISION_REGISTER.md
?? doc/DCMP_COMPLETE_PROJECT_PROGRESS_AUDIT.md
?? doc/PHASE_2_2_MILESTONE_A_COMPLETION_REPORT.md
?? doc/PHASE_2_2_MILESTONE_B1_DATABASE_PACKAGE_PROMOTION_REPORT.md
?? doc/PHASE_2_2_MILESTONE_B2_MIGRATION_LEDGER_REPORT.md
?? doc/PHASE_2_2_MILESTONE_B3_RUNTIME_ROLE_REPORT.md
?? doc/PHASE_2_2_MILESTONE_B_PREFLIGHT_REPORT.md
?? doc/PHASE_2_2_READINESS_AND_IMPLEMENTATION_PLAN.md
?? doc/adr/
?? infrastructure/database-validation/full-schema/bootstrap/
?? infrastructure/database-validation/tools/
?? packages/database/
```

HEAD unchanged. **No commit or push.**

---

## 15. B4 readiness assessment

Ready as a package foundation for B4 when authorized:

- [x] `@dcmp/database` workspace package with generate/validate scripts
- [x] Prisma Client generation path established
- [x] Generated artifacts ignored
- [x] ADR-034 authority documented
- [ ] Add `"@dcmp/database": "workspace:*"` to Nest backend (B4)
- [ ] Direct `dcmp_app` `DATABASE_URL` (B3 guidance)
- [ ] Transaction-local tenant GUC + shared Prisma transaction client (B4)
- [ ] Do not use Prisma Migrate against production as schema authority

**Do not start B4 without product-owner approval.**

---

## Confirmations

| Control | Status |
|---------|--------|
| Staged SQL remains authoritative | **Confirmed** |
| No S00–S14 / runner / ledger changes | **Confirmed** |
| No role/grant/RLS/DB mutations | **Confirmed** |
| No NestJS / auth persistence changes | **Confirmed** |
| No AWS | **Confirmed** |
| No Prisma major upgrade | **Confirmed** |
| No commit / push | **Confirmed** |
| Prior untracked work preserved | **Confirmed** |
