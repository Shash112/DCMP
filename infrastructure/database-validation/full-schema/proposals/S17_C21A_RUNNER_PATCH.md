# Proposed runner patch for C2.1a (NOT APPLIED)

**Target file:** `infrastructure/database-validation/tools/apply-full-schema-migrations.mjs`  
**Status:** Documentation only — do **not** edit the runner until product-owner apply authorization.

## Intent

1. Recognize `S17_rbac_catalogue_seed_and_permissions_select_grant.sql` as the next expected stage.
2. Allowlist isolated database `dcmp_c2_rbac`.
3. Update operator messages from S00–S16 to S00–S17.
4. Preserve dual `--database` / `--confirm-database` confirmation and all existing refusals (`dcmp_validation`, non-allowlisted names).

## Unified diff (proposed)

```diff
--- a/infrastructure/database-validation/tools/apply-full-schema-migrations.mjs
+++ b/infrastructure/database-validation/tools/apply-full-schema-migrations.mjs
@@ -1,9 +1,9 @@
 #!/usr/bin/env node
 /**
- * DCMP Phase 2.2 — Full-schema staged SQL apply runner (S00–S16)
+ * DCMP Phase 2.2 — Full-schema staged SQL apply runner (S00–S17)
  *
  * Authority: infrastructure/database-validation/full-schema/migrations/
- * Ledger:   dcmp_migration.schema_migrations (bootstrap, not part of S00–S16)
+ * Ledger:   dcmp_migration.schema_migrations (bootstrap, not part of S00–S17)
  *
  * Usage:
  *   node apply-full-schema-migrations.mjs --database dcmp_full_schema_b2 --confirm-database dcmp_full_schema_b2
@@ -54,6 +54,7 @@ const EXPECTED_STAGES = [
   'S14_prisma_compat_uniques.sql',
   'S15_password_recovery_tokens.sql',
   'S16_password_recovery_idempotency_grants.sql',
+  'S17_rbac_catalogue_seed_and_permissions_select_grant.sql',
 ];
 
 const ALLOWED_DATABASES = new Set([
@@ -64,6 +65,7 @@ const ALLOWED_DATABASES = new Set([
   'dcmp_b2_mig_test_fail',
   'dcmp_b5_tenant_isolation',
   'dcmp_c11_password_recovery',
+  'dcmp_c2_rbac',
 ]);
 
 const FORBIDDEN_DATABASES = new Set(['dcmp_validation', 'postgres', 'template0', 'template1']);
@@ -415,7 +417,7 @@ function reconcilePreexisting(psql, cfg, ledgerRows, stages) {
     const expected = byName.get(row.filename);
     if (!expected) {
-      fail(`Unknown ledger entry (not in S00–S16 set): ${row.filename}`);
+      fail(`Unknown ledger entry (not in S00–S17 set): ${row.filename}`);
     }
     if (expected.checksum !== row.checksum) {
       fail(
@@ -472,7 +474,7 @@ function main() {
   const pending = stages.filter((s) => !applied.has(s.filename));
 
   if (pending.length === 0) {
-    console.log('Database is current: all S00–S16 checksums verified; no SQL applied.');
+    console.log('Database is current: all S00–S17 checksums verified; no SQL applied.');
     return;
   }
 
@@ -497,7 +499,7 @@ function main() {
   }
   reconcilePreexisting(psql, cfg, ledgerRows, stages);
   hardenLedgerGrants(psql, cfg);
-  console.log('SUCCESS: S00–S16 applied/verified with matching checksums.');
+  console.log('SUCCESS: S00–S17 applied/verified with matching checksums.');
 }
```

## Apply order (when authorized)

1. Promote proposal SQL → `migrations/S17_rbac_catalogue_seed_and_permissions_select_grant.sql` (byte-identical copy).
2. Apply this runner patch.
3. Create/apply against `dcmp_c2_rbac` only with dual confirmation.

## Non-goals

- Do not remove or reorder S00–S16.
- Do not allowlist protected databases beyond the existing set + `dcmp_c2_rbac`.
- Do not weaken `--confirm-database` equality checks.
