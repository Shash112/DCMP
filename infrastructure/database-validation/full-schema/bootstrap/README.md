# Migration ledger bootstrap (Phase 2.2 B2)

## Why this is separate from S00–S14

Historical stages `S00`–`S14` under `../migrations/` are the authoritative full-schema
DDL sequence and must not be rewritten. The migration ledger must exist **before** the
first stage can be recorded. Therefore ledger creation is a distinct bootstrap step:

1. Connect to an explicitly selected, allowlisted disposable database.
2. Apply `00_migration_ledger.sql` (idempotent when structure matches).
3. Abort if `dcmp_migration.schema_migrations` exists with unexpected columns.
4. Only then apply pending S00–S14 stages via `tools/apply-full-schema-migrations.mjs`.

Bootstrap does **not** create application roles, tenant schemas, or RLS policies.
It does **not** depend on S00.

Schema `dcmp_migration` is not tenant-owned and must not inherit tenant RLS.

## Ownership

- Created by the cluster bootstrap role used for local validation (`dcmp_val_super`).
- `PUBLIC` has no privileges on the schema/table.
- After S00 creates `dcmp_migrator` / `dcmp_app`, the apply runner hardens grants:
  - `dcmp_app`: no access
  - `dcmp_migrator`: `USAGE` + `SELECT, INSERT` on the ledger
