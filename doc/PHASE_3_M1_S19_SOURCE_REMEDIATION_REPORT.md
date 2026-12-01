# P3-M1 — S19 Source Remediation Report

| Field | Value |
| --- | --- |
| Date | 27 November 2026 |
| Mode | Source preparation only (PO-authorized) |
| Plan authority | `doc/PHASE_3_M1_LOGO_PRIVILEGE_REMEDIATION_PLAN.md` |
| Database / grants / fixtures / services touched | **None** |
| S09 modified | **No** |
| P3-M2 | **Not started** |

---

## 1. S19 migration contents

**Created:** `infrastructure/database-validation/full-schema/migrations/S19_organizations_logo_url_update_grant.sql`

```sql
-- Phase 3 M1 / S19 — Additive column privilege: dcmp_app UPDATE on organizations.logo_url
--
-- Aligns full-schema grants with ADR-029 / Phase 2.1.12 Correction C customer profile
-- UPDATE set (display_name, logo_url, timezone, locale, updated_at).
-- S09 historically omitted logo_url; this stage corrects that omission without rewriting S09.
--
-- Authority: doc/PHASE_3_M1_LOGO_PRIVILEGE_REMEDIATION_PLAN.md (PO-authorized source prep)
-- Scope: single column GRANT only. No table-level UPDATE. No SELECT/INSERT/DELETE changes.
-- No RLS policy changes. No other roles or tables.
-- Idempotent: repeating GRANT UPDATE (logo_url) is a no-op when already present.
\set ON_ERROR_STOP on

GRANT UPDATE (logo_url) ON public.organizations TO dcmp_app;

\echo NOTICE: S19_organizations_logo_url_update_grant OK
```

| Property | Value |
| --- | --- |
| On-disk SHA-256 | `f4a4d5b9aad421e68f0a4d2aa116416dfa0d55579ad46e3f74fcb6f3dde6b826` |
| Table-level UPDATE | **Not** granted |
| RLS / other roles | Unchanged |
| S09 rewrite | **None** |

---

## 2. Migration runner / verifier changes

| File | Change |
| --- | --- |
| `infrastructure/database-validation/tools/apply-full-schema-migrations.mjs` | Appended `S19_organizations_logo_url_update_grant.sql` to `EXPECTED_STAGES`; header/messages updated from S00–S18 → **S00–S19**; unknown-ledger / success strings updated. SHA-256 reconcile, append-only ledger insert, ordering gap detection **preserved**. |
| `infrastructure/database-validation/tools/verify-c21a-catalogue.mjs` | Extended `EXPECTED_STAGES` with **S18** (was missing vs on-disk) and **S19**; ledger count check → 20 entries (S00–S19); checksum labels updated so S19 is not treated as unexpected. |
| `infrastructure/database-validation/tools/provision-c22-s1-user-fixtures.mjs` | `EXPECTED_LEDGER_COUNT` **19 → 20**; message S00–S19. |
| `infrastructure/database-validation/tools/verify-c21b-mappings.mjs` | Ledger expectation **19 → 20**. |
| `infrastructure/database-validation/tools/verify-dcmp-app-runtime-role.mjs` | Ledger expectation **15 → 20** (S00–S19) so the verifier cannot reject a current full-schema DB after S19 apply. |

**Not changed:** S09 file bytes; any existing ledger rows; checksum algorithm; unknown-stage rejection; apply-transaction wrappers.

Offline inventory check after edits: **20 expected / 20 on disk / missing none / unexpected none**.

---

## 3. PostgreSQL integration test cleanup hardening

**File:** `apps/backend/src/modules/organizations/__tests__/organizations.controller.postgres.integration.spec.ts`

### Defects addressed

| Prior defect | Fix |
| --- | --- |
| Single restore transaction aborted on `logo_url` UPDATE → skipped settings delete + ORG_OWNER revoke | Cleanup split into **independent** `tenants.run` steps |
| `catch { /* best-effort */ }` swallowed failures | Each step records errors; suite **throws** (`Error` / `AggregateError`) after teardown |
| Unconditional `organization_settings.deleteMany` for Org A | Snapshot settings in `before`; restore via upsert-or-delete-only-if-absent |
| Org B seed used `deleteMany` + force `logo_url: null` | Snapshot Org B logo/settings before seed; restore to snapshot (in-test + `after`) |
| Partial restore if one statement failed | Profile, logo, settings, owner role, Org B logo, Org B settings each isolated |

### Behavior preserved

- Temporary `ORG_OWNER` removed **only** when `ownerRoleAssigned` (suite-created).
- All ten case assertions unchanged (no skips / weakenings).
- DPoP guard override unchanged.

### How partial restoration is prevented

1. `runCleanup(label, fn)` catches per step without stopping later steps.
2. `orgA.profile` does **not** include `logo_url` (separate `orgA.logo_url` step).
3. `orgA.settings` / `orgB.settings` restore snapshotted JSON or delete only if the suite found no pre-existing row.
4. `orgBBrandingSeeded` gates Org B restore; snapshot captured before seed.
5. Any cleanup error fails the suite after server/Prisma shutdown.

---

## 4. Files created and modified

| Action | Path |
| --- | --- |
| **Created** | `infrastructure/database-validation/full-schema/migrations/S19_organizations_logo_url_update_grant.sql` |
| **Created** | `doc/PHASE_3_M1_S19_SOURCE_REMEDIATION_REPORT.md` (this file) |
| **Modified** | `infrastructure/database-validation/tools/apply-full-schema-migrations.mjs` |
| **Modified** | `infrastructure/database-validation/tools/verify-c21a-catalogue.mjs` |
| **Modified** | `infrastructure/database-validation/tools/provision-c22-s1-user-fixtures.mjs` |
| **Modified** | `infrastructure/database-validation/tools/verify-c21b-mappings.mjs` |
| **Modified** | `infrastructure/database-validation/tools/verify-dcmp-app-runtime-role.mjs` |
| **Modified** | `apps/backend/src/modules/organizations/__tests__/organizations.controller.postgres.integration.spec.ts` |

---

## 5. Source-level checks executed

| Command | Result |
| --- | --- |
| `node --check` on apply / verify-c21a / provision-c22-s1 / verify-c21b / verify-dcmp-app-runtime-role | **PASS** (`syntax_ok`) |
| Offline stage inventory (20 files, S19 grant shape, S09 without `logo_url`, runner/c21a list S19) | **PASS** |
| `pnpm --filter @dcmp/backend test:p3:m1:unit` | **15/15 PASS** (mocked; no Postgres) |

---

## 6. Tests / operations deliberately not run

| Item | Reason |
| --- | --- |
| `pnpm --filter @dcmp/backend test:p3:m1:postgres` | Live DB suite — **not authorized** this task |
| `apply-full-schema-migrations.mjs` (including dry-run with DB args) | Avoid any migration tooling path that accepts a database target |
| Any `psql` / Prisma connect / GRANT / fixture SQL | Explicitly forbidden |
| Service start/stop | Forbidden |
| Git mutations | Forbidden |

No unexecuted test is claimed as passed.

---

## 7. Confirmation — no live DB / service operations

| Restriction | Honored? |
| --- | --- |
| No PostgreSQL connections or queries | **Yes** |
| S19 not applied | **Yes** |
| No GRANT/REVOKE execution | **Yes** |
| No migration/ledger mutation | **Yes** |
| No fixture restoration / DB writes | **Yes** |
| No S09 modification or SHA repair | **Yes** |
| No schema / RLS / permission catalogue changes | **Yes** |
| No `.env` / AWS / KMS | **Yes** |
| No service start/stop/reconfigure | **Yes** |
| No Git add/commit/push/reset/clean/stash | **Yes** |
| Dirty/untracked files preserved | **Yes** |
| No P3-M2 | **Yes** |

---

## 8. Remaining items needing separate PO authorization

1. Apply S19 to `dcmp_c2_rbac` via allowlisted runner (or equivalent authorized GRANT matching S19).
2. Read-only verify: S09 ledger row/checksum; `dcmp_app` `logo_url` UPDATE privilege; Org A/B fixture fields; Admin A roles.
3. Restore live fixtures to verified baseline (values **must** be confirmed live — do not assume historical report values remain current).
4. Re-run `pnpm --filter @dcmp/backend test:p3:m1:postgres`.
5. Post-suite residual fixture confirmation + P3-M1 acceptance update.

---

## 9. Stop

Source remediation complete. **Awaiting Product Owner review** before any database apply, fixture restore, or live suite execution.
