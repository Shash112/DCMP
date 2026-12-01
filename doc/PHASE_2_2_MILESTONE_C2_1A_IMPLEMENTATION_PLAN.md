# Phase 2.2 Milestone C2.1a — Implementation Plan

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Scope | **C2.1a only** — catalogue seed + SELECT grant foundation |
| Status | **PREPARED — awaiting separate PO apply authorization** |
| Prerequisite | C2.0 PASS; C2.1 preflight READY WITH LIMITATIONS |
| Target DB (design) | `dcmp_c2_rbac` @ `127.0.0.1:55432` (PostgreSQL 16) |
| Recommendation after prep | Ready for separate authorization to execute |

---

## 1. Objective

Deliver the database foundation for RBAC without resolving role→permission mapping ambiguity (deferred to C2.1b):

1. Seed **41** `customer.*` keys into `public.permissions`.
2. Seed **24** `platform.*` keys into `public.platform_permissions`.
3. Seed **4** platform baseline role **names** (no mappings).
4. `GRANT SELECT ON public.permissions TO dcmp_app` only.

---

## 2. Exact files proposed for modification (on execute)

| Path | Action on execute | Prepared now? |
| --- | --- | --- |
| `full-schema/proposals/S17_rbac_catalogue_seed_and_permissions_select_grant.sql` | Already drafted | **Yes** |
| `full-schema/migrations/S17_rbac_catalogue_seed_and_permissions_select_grant.sql` | Byte-identical promote from proposal | **No** (not until auth) |
| `tools/apply-full-schema-migrations.mjs` | Apply documented patch | **No** (diff only) |
| `tools/verify-c21a-catalogue.mjs` | Run after apply | **Yes** (script prepared) |
| `full-schema/proposals/S17_C21A_RUNNER_PATCH.md` | Reference for runner edit | **Yes** |

### Intentionally unchanged

- S00–S16 migration files
- Prisma / NestJS / AuthService / `shared-types` (catalogue already aligned in C2.0)
- Protected databases
- Role-permission mappings / org bootstrap helper
- Git history (no commit)

---

## 3. Proposed SQL

**Path:** `infrastructure/database-validation/full-schema/proposals/S17_rbac_catalogue_seed_and_permissions_select_grant.sql`

Contents (summary):

- Idempotent `INSERT … ON CONFLICT (key) DO UPDATE` for 41 customer keys → `permissions`
- Idempotent insert for 24 platform keys → `platform_permissions`
- Idempotent insert for 4 roles → `platform_roles` (`PLATFORM_SUPER_ADMIN`, `PLATFORM_OPS_ADMIN`, `PLATFORM_SUPPORT`, `PLATFORM_AUDITOR`)
- `GRANT SELECT ON public.permissions TO dcmp_app`
- No `platform_*` grants to `dcmp_app`
- No INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER to `dcmp_app` on `permissions`
- No `platform_role_permissions` / customer `roles` / bootstrap function

Descriptions taken from Matrix §7; role display names from Appendix A.

---

## 4. Runner changes

Documented in:

`infrastructure/database-validation/full-schema/proposals/S17_C21A_RUNNER_PATCH.md`

Required edits to `apply-full-schema-migrations.mjs`:

1. Append `S17_rbac_catalogue_seed_and_permissions_select_grant.sql` to `EXPECTED_STAGES`.
2. Add `dcmp_c2_rbac` to `ALLOWED_DATABASES`.
3. Replace operator strings `S00–S16` → `S00–S17` (header + success/current/unknown-ledger messages).
4. Preserve dual `--confirm-database` and forbidden/allowlist refusals.

**Do not apply this patch until PO authorize execution.**

---

## 5. Database creation and migration commands (execute only when authorized)

```text
# From infrastructure/database-validation/tools (after promote + runner patch)

node apply-full-schema-migrations.mjs ^
  --database dcmp_c2_rbac ^
  --confirm-database dcmp_c2_rbac ^
  --create-database ^
  --host 127.0.0.1 ^
  --port 55432
```

Expected:

- PostgreSQL 16.x gate passes
- Database created if missing (never dropped)
- S00–S17 applied; ledger **18** rows; checksums match

Promote step before apply:

```text
copy /Y full-schema\proposals\S17_rbac_catalogue_seed_and_permissions_select_grant.sql ^
         full-schema\migrations\S17_rbac_catalogue_seed_and_permissions_select_grant.sql
```

(or equivalent byte-identical copy on the operator’s OS)

---

## 6. Validation commands (execute only when authorized)

```text
node verify-c21a-catalogue.mjs ^
  --database dcmp_c2_rbac ^
  --confirm-database dcmp_c2_rbac ^
  --host 127.0.0.1 ^
  --port 55432
```

Probes covered by the script:

| Check | Expect |
| --- | --- |
| Customer permission count / exact set | 41 / Matrix §7 customer keys |
| Platform permission count / exact set | 24 / Matrix §7 platform keys |
| Platform role names | 4 Appendix A codes |
| No duplicate keys | 0 |
| Namespaces | `customer.*` / `platform.*` only |
| `platform_role_permissions` empty | 0 rows (C2.1a) |
| `dcmp_app` SELECT on `permissions` | true + live SELECT count 41 |
| `dcmp_app` INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER | false / INSERT fails |
| `dcmp_app` SELECT on `platform_*` | fails |
| `dcmp_app` NOSUPERUSER, NOBYPASSRLS, non-owner | confirmed |
| FORCE RLS on `roles` / `role_permissions` / `user_roles` | true,true |
| Ledger S00–S17 checksums | 18 rows; all match files |

Optional manual idempotency check (authorized window only): re-run S17 SQL in a transaction as migrator and confirm counts unchanged — or rely on `ON CONFLICT` design + single ledger apply.

---

## 7. Rollback / recovery

| Failure mode | Recovery |
| --- | --- |
| S17 SQL fails mid-apply | Runner stops; prior stages remain; fix proposal; if ledger partial, recreate **only** disposable `dcmp_c2_rbac` (never drop protected DBs) |
| Wrong checksum after edit | Do not rewrite applied stage casually; new DB or new stage |
| Accidental allowlist of wrong DB | Refuse; dual confirm required |
| Need to undo SELECT grant | `REVOKE SELECT ON public.permissions FROM dcmp_app;` on disposable DB only, under separate auth |

No automatic rollback of successful ledger rows without PO-directed disposable DB reset.

---

## 8. Security checks

| Control | C2.1a posture |
| --- | --- |
| Least privilege | SELECT-only on `permissions` for `dcmp_app` |
| Platform boundary | Platform keys in `platform_permissions`; no app grants on `platform_*` |
| Escalation via FK | Customer `role_permissions` cannot reference platform keys (different table) |
| Mapping over-privilege | Avoided — **no** role↔permission attachments in C2.1a |
| SECURITY DEFINER | Not used |
| RLS | Unchanged; tenant role tables remain FORCE RLS |
| Seed integrity | Idempotent upserts; deterministic key lists |

### Remaining concerns (acceptable for C2.1a; track for later)

1. **Role→permission mappings still unresolved** (C2.1b / PO sign-off of preflight §6).
2. **Org bootstrap helper not created** — customer system roles still absent until later stage.
3. **`public.permissions` has no RLS** — global readable catalogue after SELECT grant (by design); do not put secrets there.
4. **Optional CHECK (`key ~ '^customer\\.'`)** not included in C2.1a SQL — consider in C2.1b hardening if PO wants DB-enforced namespace.
5. Verify script’s INSERT failure probe attempts a write as `dcmp_app` that must fail; if a future grant is wrongly added, the check fails closed.

---

## 9. Explicit exclusions and required approvals

### Exclusions (not part of C2.1a)

- Creating/applying anything without PO execute authorization
- C2.1b mappings / bootstrap helper
- C2.2+ Nest guards / resolver / role APIs
- Prisma changes
- Protected DB applies
- AWS/KMS/SES
- Git commit/push

### Required before execute

Product-owner authorization that explicitly allows **all** of:

1. Promote S17 proposal → `migrations/`
2. Apply runner patch (EXPECTED_STAGES + allowlist `dcmp_c2_rbac` + S00–S17 messages)
3. Create `dcmp_c2_rbac` on `127.0.0.1:55432`
4. Apply S00–S17 to `dcmp_c2_rbac` only
5. Run `verify-c21a-catalogue.mjs`
6. Produce a C2.1a application/validation report

---

## 10. Preparation completion evidence

### Git before prep

- Branch: `main`
- HEAD: `32b6b1ae42f8cc16a9ec5e08c4cd50455e3478d9`
- Existing dirty/untracked tree preserved

### Artifacts created in this preparation (no apply)

1. `infrastructure/database-validation/full-schema/proposals/S17_rbac_catalogue_seed_and_permissions_select_grant.sql`
2. `infrastructure/database-validation/full-schema/proposals/S17_C21A_RUNNER_PATCH.md`
3. `infrastructure/database-validation/tools/verify-c21a-catalogue.mjs`
4. `doc/PHASE_2_2_MILESTONE_C2_1A_IMPLEMENTATION_PLAN.md` (this file)

### Unchanged

- `tools/apply-full-schema-migrations.mjs` (still S00–S16; no `dcmp_c2_rbac`)
- `full-schema/migrations/` (no S17 file)
- All databases
- Application runtime code

### Confirmation

- No database created or modified
- No PostgreSQL/Redis start/stop performed for this task
- No migrations applied; no grants changed on any live DB
- No Git stage/commit/push/reset/clean/stash

**Stop.** Await separate product-owner authorization before executing C2.1a.
