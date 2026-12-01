# Approved GitHub Publication Manifest

| Field | Value |
| --- | --- |
| Date | 2 December 2026 |
| Authority | PO approval of Waves A–D from `doc/REPOSITORY_PUBLICATION_AUDIT_REPORT.md` |
| Mode | Pre-staging manifest only — **no git add / commit / push** |
| Proposed review branch | `chore/architecture-review-publish-waves-a-d` |
| Base branch | `main` @ `32b6b1a` |

## Summary counts

| Wave | Total files | Already tracked clean | Modified (stage later) | Untracked (stage later) |
| --- | ---: | ---: | ---: | ---: |
| A | 49 | 17 | 2 | 30 |
| B | 12 | 0 | 0 | 12 |
| C | 33 | 15 | 9 | 9 |
| D | 170 | 47 | 3 | 120 |
| **Total** | **264** (+1 this manifest) | | | **185** (+1 manifest) **to stage when authorized** |

> Also stage `doc/APPROVED_GITHUB_PUBLICATION_MANIFEST.md` (this file; created after enumeration).

Tracked-clean files are already on `origin/main` and need no staging for publication of current tip content; they remain listed because they belong to the approved review scope.

## Proposed review branch name

`chore/architecture-review-publish-waves-a-d`

Create from `main` only after PO approves this manifest. **Not created in this task.**

## Exclusion checks (`git check-ignore -v`)

| Path | Result |
| --- | --- |
| `.env` | Ignored (`.gitignore:14`) |
| `apps/backend/.env` | Ignored |
| `packages/database/.env` | Ignored |
| `infrastructure/database-validation/.env.validation` | Ignored |
| `infrastructure/database-validation/.tools/` | Ignored |
| `infrastructure/database-validation/data/` | Ignored |
| `infrastructure/database-validation/evidence/` | Ignored |
| `infrastructure/database-validation/.venv/` | Ignored |
| `packages/database/src/generated/` | Ignored |
| `node_modules/` / `packages/database/node_modules/` | Ignored |
| `postgres_data/` / `redis_data/` | Listed in `.gitignore`; directories absent locally |

No secret values are included in this document.

## Explicit exclusions (not in approved staging set)

| Exclusion | Reason |
| --- | --- |
| All Wave E NestJS / CI / lockfile changes | Deferred by PO |
| `.env*` except `.env.example` | Secrets |
| Validation `.tools/`, `data/`, `evidence/`, `.venv/` | Local binaries / DB data / evidence |
| `packages/database/src/generated/` | Generated Prisma client |
| All `node_modules/` | Dependencies |
| Private keys / certs / dumps | None found in approved set |
| `.tmp_pub_candidates.txt`, `.tmp_pub_classified.csv`, `.tmp_wave_d.txt` | Agent scratch; do not publish |

## Ambiguous / notes

| Item | Assessment |
| --- | --- |
| `infrastructure/.../generated/c21b_mapping_inventory.json` | **Approved Wave A** inventory artifact (not Prisma generated client). Safe. |
| Compose local default passwords | Template/disposable only; already documented in audit. Keep. |
| `.env.example` | Placeholders only; include (Wave A). |
| Proposal SQL copies under `full-schema/proposals/` | Included in Wave A for review history. |
| No ambiguous unsafe files remained after exclusion filters | — |

## Wave A — Docker / DB infrastructure / migrations / tools

| # | Git status | Path |
| ---: | --- | --- |
| 1 | MODIFIED | `.env.example` |
| 2 | MODIFIED | `.gitignore` |
| 3 | TRACKED_CLEAN | `docker-compose.yml` |
| 4 | UNTRACKED | `infrastructure/database-validation/full-schema/bootstrap/00_migration_ledger.sql` |
| 5 | UNTRACKED | `infrastructure/database-validation/full-schema/bootstrap/README.md` |
| 6 | UNTRACKED | `infrastructure/database-validation/full-schema/generated/c21b_mapping_inventory.json` |
| 7 | TRACKED_CLEAN | `infrastructure/database-validation/full-schema/migrations/S00_roles_and_schemas.sql` |
| 8 | TRACKED_CLEAN | `infrastructure/database-validation/full-schema/migrations/S01_stage1_foundation.sql` |
| 9 | TRACKED_CLEAN | `infrastructure/database-validation/full-schema/migrations/S02_stage2_licensing_devices.sql` |
| 10 | TRACKED_CLEAN | `infrastructure/database-validation/full-schema/migrations/S03_stage3_checklists.sql` |
| 11 | TRACKED_CLEAN | `infrastructure/database-validation/full-schema/migrations/S04_stage4_assignments.sql` |
| 12 | TRACKED_CLEAN | `infrastructure/database-validation/full-schema/migrations/S05_stage5_inspections.sql` |
| 13 | TRACKED_CLEAN | `infrastructure/database-validation/full-schema/migrations/S06_stage6_issues_sync.sql` |
| 14 | TRACKED_CLEAN | `infrastructure/database-validation/full-schema/migrations/S07_stage7_notifications_support_audit.sql` |
| 15 | TRACKED_CLEAN | `infrastructure/database-validation/full-schema/migrations/S08_apply_rls.sql` |
| 16 | TRACKED_CLEAN | `infrastructure/database-validation/full-schema/migrations/S09_grants_and_auth_helpers.sql` |
| 17 | TRACKED_CLEAN | `infrastructure/database-validation/full-schema/migrations/S10_catalog_validate.sql` |
| 18 | TRACKED_CLEAN | `infrastructure/database-validation/full-schema/migrations/S11_security_gap_closure.sql` |
| 19 | TRACKED_CLEAN | `infrastructure/database-validation/full-schema/migrations/S12_ssa_definer_policies.sql` |
| 20 | TRACKED_CLEAN | `infrastructure/database-validation/full-schema/migrations/S13_ssa_b64url_pad.sql` |
| 21 | TRACKED_CLEAN | `infrastructure/database-validation/full-schema/migrations/S14_prisma_compat_uniques.sql` |
| 22 | UNTRACKED | `infrastructure/database-validation/full-schema/migrations/S15_password_recovery_tokens.sql` |
| 23 | UNTRACKED | `infrastructure/database-validation/full-schema/migrations/S16_password_recovery_idempotency_grants.sql` |
| 24 | UNTRACKED | `infrastructure/database-validation/full-schema/migrations/S17_rbac_catalogue_seed_and_permissions_select_grant.sql` |
| 25 | UNTRACKED | `infrastructure/database-validation/full-schema/migrations/S18_platform_role_permission_seed.sql` |
| 26 | UNTRACKED | `infrastructure/database-validation/full-schema/migrations/S19_organizations_logo_url_update_grant.sql` |
| 27 | UNTRACKED | `infrastructure/database-validation/full-schema/migrations/S20_organization_domains_lifecycle_and_domains_manage.sql` |
| 28 | UNTRACKED | `infrastructure/database-validation/full-schema/proposals/S16_password_recovery_idempotency_grants.sql` |
| 29 | UNTRACKED | `infrastructure/database-validation/full-schema/proposals/S17_C21A_RUNNER_PATCH.md` |
| 30 | UNTRACKED | `infrastructure/database-validation/full-schema/proposals/S17_rbac_catalogue_seed_and_permissions_select_grant.sql` |
| 31 | UNTRACKED | `infrastructure/database-validation/full-schema/proposals/S18_platform_role_permission_seed.sql` |
| 32 | UNTRACKED | `infrastructure/database-validation/tools/__tests__/c21b-mapping-exact-set.unit.test.mjs` |
| 33 | UNTRACKED | `infrastructure/database-validation/tools/__tests__/provision-c22-s1-user-fixtures.unit.test.mjs` |
| 34 | UNTRACKED | `infrastructure/database-validation/tools/__tests__/provision-d-lite-login-bridge.unit.test.mjs` |
| 35 | UNTRACKED | `infrastructure/database-validation/tools/apply-full-schema-migrations.mjs` |
| 36 | UNTRACKED | `infrastructure/database-validation/tools/c21b-mapping-exact-set.mjs` |
| 37 | UNTRACKED | `infrastructure/database-validation/tools/cleanup-c11-fixtures.mjs` |
| 38 | UNTRACKED | `infrastructure/database-validation/tools/generate-c21b-mapping-inventory.mjs` |
| 39 | UNTRACKED | `infrastructure/database-validation/tools/generate-c21b-s18-sql.mjs` |
| 40 | UNTRACKED | `infrastructure/database-validation/tools/provision-b5-fixtures.mjs` |
| 41 | UNTRACKED | `infrastructure/database-validation/tools/provision-c11-fixtures.mjs` |
| 42 | UNTRACKED | `infrastructure/database-validation/tools/provision-c21b-org-baselines.mjs` |
| 43 | UNTRACKED | `infrastructure/database-validation/tools/provision-c22-s1-user-fixtures.mjs` |
| 44 | UNTRACKED | `infrastructure/database-validation/tools/provision-d-lite-login-bridge.mjs` |
| 45 | UNTRACKED | `infrastructure/database-validation/tools/test-b2-migration-ledger.mjs` |
| 46 | UNTRACKED | `infrastructure/database-validation/tools/verify-c21a-catalogue.mjs` |
| 47 | UNTRACKED | `infrastructure/database-validation/tools/verify-c21b-mappings.mjs` |
| 48 | UNTRACKED | `infrastructure/database-validation/tools/verify-dcmp-app-runtime-role.mjs` |
| 49 | TRACKED_CLEAN | `infrastructure/docker/docker-compose.pg16-validation.yml` |

## Wave B — Prisma database package (source only)

| # | Git status | Path |
| ---: | --- | --- |
| 1 | UNTRACKED | `packages/database/package.json` |
| 2 | UNTRACKED | `packages/database/prisma/models/01_platform.prisma` |
| 3 | UNTRACKED | `packages/database/prisma/models/02_identity.prisma` |
| 4 | UNTRACKED | `packages/database/prisma/models/03_licensing_devices.prisma` |
| 5 | UNTRACKED | `packages/database/prisma/models/04_checklists.prisma` |
| 6 | UNTRACKED | `packages/database/prisma/models/05_assignments_inspections.prisma` |
| 7 | UNTRACKED | `packages/database/prisma/models/06_issues_sync.prisma` |
| 8 | UNTRACKED | `packages/database/prisma/models/07_notifications_support_audit.prisma` |
| 9 | UNTRACKED | `packages/database/prisma/schema.prisma` |
| 10 | UNTRACKED | `packages/database/README.md` |
| 11 | UNTRACKED | `packages/database/src/index.ts` |
| 12 | UNTRACKED | `packages/database/tsconfig.json` |

## Wave C — API contracts / shared types / validation schemas / OpenAPI

| # | Git status | Path |
| ---: | --- | --- |
| 1 | MODIFIED | `docs/DCMP_API_OpenAPI_v1.0.yaml` |
| 2 | TRACKED_CLEAN | `packages/api-contracts/package.json` |
| 3 | TRACKED_CLEAN | `packages/api-contracts/src/headers.ts` |
| 4 | TRACKED_CLEAN | `packages/api-contracts/src/index.ts` |
| 5 | MODIFIED | `packages/api-contracts/src/routes.ts` |
| 6 | MODIFIED | `packages/api-contracts/src/status-codes.ts` |
| 7 | TRACKED_CLEAN | `packages/api-contracts/tsconfig.json` |
| 8 | UNTRACKED | `packages/shared-types/__tests__/permissions.catalogue.unit.spec.cjs` |
| 9 | UNTRACKED | `packages/shared-types/__tests__/permissions.catalogue.unit.spec.ts` |
| 10 | MODIFIED | `packages/shared-types/package.json` |
| 11 | TRACKED_CLEAN | `packages/shared-types/src/api-envelope.ts` |
| 12 | TRACKED_CLEAN | `packages/shared-types/src/auth.ts` |
| 13 | TRACKED_CLEAN | `packages/shared-types/src/checklists.ts` |
| 14 | UNTRACKED | `packages/shared-types/src/domain.ts` |
| 15 | MODIFIED | `packages/shared-types/src/index.ts` |
| 16 | TRACKED_CLEAN | `packages/shared-types/src/inspections.ts` |
| 17 | TRACKED_CLEAN | `packages/shared-types/src/licensing.ts` |
| 18 | UNTRACKED | `packages/shared-types/src/organization-profile.ts` |
| 19 | UNTRACKED | `packages/shared-types/src/org-structure.ts` |
| 20 | MODIFIED | `packages/shared-types/src/permissions.ts` |
| 21 | UNTRACKED | `packages/shared-types/src/roles.ts` |
| 22 | TRACKED_CLEAN | `packages/shared-types/src/tenancy.ts` |
| 23 | TRACKED_CLEAN | `packages/shared-types/tsconfig.json` |
| 24 | TRACKED_CLEAN | `packages/validation-schemas/package.json` |
| 25 | MODIFIED | `packages/validation-schemas/src/auth.schema.ts` |
| 26 | TRACKED_CLEAN | `packages/validation-schemas/src/checklist.schema.ts` |
| 27 | UNTRACKED | `packages/validation-schemas/src/department.schema.ts` |
| 28 | UNTRACKED | `packages/validation-schemas/src/domain.schema.ts` |
| 29 | MODIFIED | `packages/validation-schemas/src/index.ts` |
| 30 | TRACKED_CLEAN | `packages/validation-schemas/src/inspection.schema.ts` |
| 31 | UNTRACKED | `packages/validation-schemas/src/location.schema.ts` |
| 32 | MODIFIED | `packages/validation-schemas/src/organization.schema.ts` |
| 33 | TRACKED_CLEAN | `packages/validation-schemas/tsconfig.json` |

## Wave D — Phase 2/3 documentation, ADRs, review reports

| # | Git status | Path |
| ---: | --- | --- |
| 1 | UNTRACKED | `doc/adr/ADR-031-TENANT-ISOLATION-RLS-AND-APPLICATION-AUTHORIZATION.md` |
| 2 | UNTRACKED | `doc/adr/ADR-032-WEB-AUTHENTICATION-NEXTJS-BFF.md` |
| 3 | UNTRACKED | `doc/adr/ADR-033-DATABASE-ACCESS-PRISMA-AND-RAW-SQL.md` |
| 4 | UNTRACKED | `doc/adr/ADR-034-DATABASE-MIGRATION-AUTHORITY-STAGED-SQL.md` |
| 5 | UNTRACKED | `doc/adr/README.md` |
| 6 | MODIFIED | `doc/ARCHITECTURE_GAPS_AND_OPEN_DECISIONS.md` |
| 7 | UNTRACKED | `doc/DCMP_COMPLETE_PROJECT_PROGRESS_AUDIT.md` |
| 8 | MODIFIED | `doc/PHASE_2_1_1_ARCHITECTURAL_DECISION_REGISTER.md` |
| 9 | TRACKED_CLEAN | `doc/PHASE_2_1_10_FINAL_POSTGRESQL_POLICY_AND_SUPPORT_REPLAY_REVIEW.md` |
| 10 | TRACKED_CLEAN | `doc/PHASE_2_1_11_FINAL_SECURITY_OWNERSHIP_AND_IDEMPOTENCY_REVIEW.md` |
| 11 | TRACKED_CLEAN | `doc/PHASE_2_1_12_FINAL_ARCHITECTURE_CORRECTIONS.md` |
| 12 | TRACKED_CLEAN | `doc/PHASE_2_1_13_POSTGRESQL_16_VALIDATION_REPORT.md` |
| 13 | TRACKED_CLEAN | `doc/PHASE_2_1_14_CONCURRENCY_AND_SECURITY_INTEGRATION_VALIDATION_REPORT.md` |
| 14 | TRACKED_CLEAN | `doc/PHASE_2_1_15_AUTHENTICATION_GATEWAY_AND_DPOP_REPORT.md` |
| 15 | TRACKED_CLEAN | `doc/PHASE_2_1_15_IMPLEMENTATION_ASSESSMENT.md` |
| 16 | TRACKED_CLEAN | `doc/PHASE_2_1_16_ACCESS_TOKEN_SECURITY_ASSESSMENT.md` |
| 17 | TRACKED_CLEAN | `doc/PHASE_2_1_16_POSTGRES_AUTHENTICATION_INTEGRATION_REPORT.md` |
| 18 | TRACKED_CLEAN | `doc/PHASE_2_1_16_POSTGRES_AUTHSTORE_IMPLEMENTATION_ASSESSMENT.md` |
| 19 | TRACKED_CLEAN | `doc/PHASE_2_1_17_ACCESS_TOKEN_ARCHITECTURE_DECISION.md` |
| 20 | TRACKED_CLEAN | `doc/PHASE_2_1_17_ACCESS_TOKEN_SECURITY_IMPLEMENTATION_REPORT.md` |
| 21 | TRACKED_CLEAN | `doc/PHASE_2_1_17_CLIENT_MIGRATION_NOTES.md` |
| 22 | TRACKED_CLEAN | `doc/PHASE_2_1_18_FINAL_SCHEMA_INVENTORY.md` |
| 23 | TRACKED_CLEAN | `doc/PHASE_2_1_18_FULL_SCHEMA_AND_DB_SEC_VALIDATION_REPORT.md` |
| 24 | TRACKED_CLEAN | `doc/PHASE_2_1_18_SCHEMA_INVENTORY_RECONCILIATION.md` |
| 25 | TRACKED_CLEAN | `doc/PHASE_2_1_19_FINAL_VALIDATION_REPORT.md` |
| 26 | TRACKED_CLEAN | `doc/PHASE_2_1_19_FULL_RLS_TEST_COVERAGE.md` |
| 27 | TRACKED_CLEAN | `doc/PHASE_2_1_19_PRISMA_COMPATIBILITY_REPORT.md` |
| 28 | TRACKED_CLEAN | `doc/PHASE_2_1_19_SECURITY_GAP_ANALYSIS.md` |
| 29 | TRACKED_CLEAN | `doc/PHASE_2_1_19_SUPPORT_SESSION_SECURITY_VALIDATION.md` |
| 30 | TRACKED_CLEAN | `doc/PHASE_2_1_2_FINAL_ARCHITECTURAL_REVIEW.md` |
| 31 | TRACKED_CLEAN | `doc/PHASE_2_1_20_FINAL_VALIDATION_REPORT.md` |
| 32 | TRACKED_CLEAN | `doc/PHASE_2_1_20_HTTP_DPOP_VALIDATION_REPORT.md` |
| 33 | TRACKED_CLEAN | `doc/PHASE_2_1_20_REDIS_INTEGRATION_REPORT.md` |
| 34 | TRACKED_CLEAN | `doc/PHASE_2_1_20_REFRESH_CONCURRENCY_REPORT.md` |
| 35 | TRACKED_CLEAN | `doc/PHASE_2_1_20_SSA_GATEWAY_E2E_REPORT.md` |
| 36 | TRACKED_CLEAN | `doc/PHASE_2_1_21_ACCESS_TOKEN_KEY_MANAGEMENT_REPORT.md` |
| 37 | TRACKED_CLEAN | `doc/PHASE_2_1_21_AWS_KMS_ARCHITECTURE.md` |
| 38 | TRACKED_CLEAN | `doc/PHASE_2_1_21_FAILURE_RECOVERY_REPORT.md` |
| 39 | TRACKED_CLEAN | `doc/PHASE_2_1_21_FINAL_VALIDATION_REPORT.md` |
| 40 | TRACKED_CLEAN | `doc/PHASE_2_1_21_REFRESH_ENCRYPTION_KEY_MANAGEMENT_REPORT.md` |
| 41 | TRACKED_CLEAN | `doc/PHASE_2_1_21_SSA_KEY_MANAGEMENT_REPORT.md` |
| 42 | TRACKED_CLEAN | `doc/PHASE_2_1_22_LIVE_KMS_INTEGRATION_REPORT.md` |
| 43 | TRACKED_CLEAN | `doc/PHASE_2_1_23_KMS_ROTATION_AND_PERSISTENCE_REPORT.md` |
| 44 | TRACKED_CLEAN | `doc/PHASE_2_1_23_MULTI_KEY_PROVISIONING_PLAN.md` |
| 45 | TRACKED_CLEAN | `doc/PHASE_2_1_24_LIVE_MULTI_KEY_ROTATION_REPORT.md` |
| 46 | TRACKED_CLEAN | `doc/PHASE_2_1_24_SECURITY_REVIEW.md` |
| 47 | TRACKED_CLEAN | `doc/PHASE_2_1_25_KMS_SECURITY_REMEDIATION_REPORT.md` |
| 48 | TRACKED_CLEAN | `doc/PHASE_2_1_3_FINAL_SECURITY_READINESS_REVIEW.md` |
| 49 | TRACKED_CLEAN | `doc/PHASE_2_1_4_FINAL_SECURITY_BOUNDARY_REVIEW.md` |
| 50 | TRACKED_CLEAN | `doc/PHASE_2_1_5_POSTGRESQL_SECURITY_FINAL_REVIEW.md` |
| 51 | TRACKED_CLEAN | `doc/PHASE_2_1_6_FINAL_IDENTITY_AND_TRANSACTION_SECURITY_REVIEW.md` |
| 52 | TRACKED_CLEAN | `doc/PHASE_2_1_7_FINAL_CRYPTOGRAPHIC_AND_CONCURRENCY_REVIEW.md` |
| 53 | TRACKED_CLEAN | `doc/PHASE_2_1_8_FINAL_SQL_DPOP_AND_REVOCATION_REVIEW.md` |
| 54 | TRACKED_CLEAN | `doc/PHASE_2_1_9_FINAL_RLS_DPOP_AND_AUDIT_SECURITY_REVIEW.md` |
| 55 | TRACKED_CLEAN | `doc/PHASE_2_1_DATABASE_DESIGN_REVIEW.md` |
| 56 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_A_COMPLETION_REPORT.md` |
| 57 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_B_PREFLIGHT_REPORT.md` |
| 58 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_B1_DATABASE_PACKAGE_PROMOTION_REPORT.md` |
| 59 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_B2_MIGRATION_LEDGER_REPORT.md` |
| 60 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_B3_RUNTIME_ROLE_REPORT.md` |
| 61 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_B4_NESTJS_PRISMA_RUNTIME_INTEGRATION_REPORT.md` |
| 62 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_B5_TWO_TENANT_ISOLATION_REPORT.md` |
| 63 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C1_1_POSTGRES_PASSWORD_RECOVERY_VALIDATION_REPORT.md` |
| 64 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C1_1_S16_APPLICATION_AND_VALIDATION_REPORT.md` |
| 65 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C1_1_S16_REVISION_REPORT.md` |
| 66 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C1_1_S16_SECURITY_REVIEW.md` |
| 67 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C1_PASSWORD_RECOVERY_REPORT.md` |
| 68 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_0_DECISIONS_AND_CATALOGUE_ALIGNMENT_REPORT.md` |
| 69 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_1_PREFLIGHT_AND_MIGRATION_PROPOSAL.md` |
| 70 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_1A_EXECUTION_REPORT.md` |
| 71 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_1A_FINAL_SECURITY_REVIEW.md` |
| 72 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_1A_IMPLEMENTATION_PLAN.md` |
| 73 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_1A_POST_EXECUTION_AUDIT_REPORT.md` |
| 74 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_1A_VALIDATION_HARDENING_REPORT.md` |
| 75 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_1B_AUDIT_FINDING_REMEDIATION_REPORT.md` |
| 76 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_1B_B1A_DECISION_RECORD_REPORT.md` |
| 77 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_1B_B1A_DECISION_VERIFICATION_REPORT.md` |
| 78 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_1B_EXECUTION_REPORT.md` |
| 79 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_1B_FINAL_MAPPING_LOCK.md` |
| 80 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_1B_IMPLEMENTATION_EXECUTION_PLAN.md` |
| 81 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_1B_IMPLEMENTATION_PLAN_VERIFICATION_REPORT.md` |
| 82 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_1B_IMPLEMENTATION_PREFLIGHT_REPORT.md` |
| 83 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_1B_INDEPENDENT_AUDIT_REPORT.md` |
| 84 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_1B_POST_EXECUTION_AUDIT_REPORT.md` |
| 85 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_1B_PREFLIGHT_REPORT.md` |
| 86 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_1B_PRODUCT_OWNER_DECISION_REGISTER.md` |
| 87 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_1B_REMEDIATION_AND_REVISED_EXECUTION_PLAN.md` |
| 88 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_1B_ROLE_PERMISSION_MAPPING_PROPOSAL.md` |
| 89 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_IMPLEMENTATION_READINESS_REVIEW.md` |
| 90 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md` |
| 91 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_RBAC_RUNTIME_PREFLIGHT_REPORT.md` |
| 92 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-01_DECISION_RECORD_REPORT.md` |
| 93 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-02_DECISION_RECORD_REPORT.md` |
| 94 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-03_DECISION_RECORD_REPORT.md` |
| 95 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-04_DECISION_RECORD_REPORT.md` |
| 96 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-05_DECISION_RECORD_REPORT.md` |
| 97 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-06_DECISION_RECORD_REPORT.md` |
| 98 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-07_DECISION_RECORD_REPORT.md` |
| 99 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S1_DATABASE_READINESS_PREFLIGHT_REPORT.md` |
| 100 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S1_FIXTURE_PROVISIONER_SPECIFICATION.md` |
| 101 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S1_FIXTURE_PROVISIONING_EXECUTION_REPORT.md` |
| 102 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S1_FIXTURE_PROVISIONING_PREFLIGHT_REPORT.md` |
| 103 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S1_NEST_ENV_CONFIGURATION_REPORT.md` |
| 104 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S1_PERMISSION_KEY_APPROVAL_REPORT.md` |
| 105 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S1_PERMISSION_RESOLUTION_EXECUTION_REPORT.md` |
| 106 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S1_PERMISSION_RESOLUTION_IMPLEMENTATION_PREFLIGHT.md` |
| 107 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S1_PREREQUISITE_EXECUTION_PLAN.md` |
| 108 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S2_PERMISSION_GUARD_EXECUTION_REPORT.md` |
| 109 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S2_PERMISSION_GUARD_IMPLEMENTATION_PREFLIGHT.md` |
| 110 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S2_PRODUCT_OWNER_AUTHORIZATION_DECISION_RECORD.md` |
| 111 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S3_GET_ROLES_EXECUTION_REPORT.md` |
| 112 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S3_GET_ROLES_IMPLEMENTATION_PREFLIGHT_REPORT.md` |
| 113 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S3_PRODUCT_OWNER_DECISION_RECORD.md` |
| 114 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S4_AUTH_ME_EXECUTION_REPORT.md` |
| 115 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S4_AUTH_ME_IMPLEMENTATION_PREFLIGHT_REPORT.md` |
| 116 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S4_PRODUCT_OWNER_DECISION_RECORD.md` |
| 117 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S5_A_EXECUTION_REPORT.md` |
| 118 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S5_B_EXECUTION_REPORT.md` |
| 119 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S5_B_IMPLEMENTATION_PREFLIGHT_REPORT.md` |
| 120 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S5_B_PRODUCT_OWNER_DECISION_RECORD.md` |
| 121 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S5_C_EXECUTION_REPORT.md` |
| 122 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S5_C_IMPLEMENTATION_PREFLIGHT_REPORT.md` |
| 123 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S5_C_PRODUCT_OWNER_DECISION_RECORD.md` |
| 124 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S5_PLATFORM_AUTHORIZATION_PREFLIGHT_REPORT.md` |
| 125 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S5_PRODUCT_OWNER_DECISION_RECORD.md` |
| 126 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_2_S6_SECURITY_AND_CLOSURE_READINESS_REPORT.md` |
| 127 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_PRODUCT_OWNER_DECISIONS.md` |
| 128 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_C2_RBAC_PREFLIGHT_AND_IMPLEMENTATION_PLAN.md` |
| 129 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_D_LITE_EXECUTION_REPORT.md` |
| 130 | UNTRACKED | `doc/PHASE_2_2_MILESTONE_D_LITE_PREFLIGHT_REPORT.md` |
| 131 | UNTRACKED | `doc/PHASE_2_2_READINESS_AND_IMPLEMENTATION_PLAN.md` |
| 132 | UNTRACKED | `doc/PHASE_2_CLOSURE_DECISION_RECORD.md` |
| 133 | UNTRACKED | `doc/PHASE_2_CLOSURE_DOCUMENTATION_RECONCILIATION_REPORT.md` |
| 134 | UNTRACKED | `doc/PHASE_2_CLOSURE_READINESS_AUDIT.md` |
| 135 | UNTRACKED | `doc/PHASE_2_FINAL_CLOSURE_AUDIT_REPORT.md` |
| 136 | UNTRACKED | `doc/PHASE_3_KICKOFF_READINESS_ASSESSMENT.md` |
| 137 | UNTRACKED | `doc/PHASE_3_M1_EXECUTION_REPORT.md` |
| 138 | UNTRACKED | `doc/PHASE_3_M1_FINAL_LIVE_VALIDATION_REPORT.md` |
| 139 | UNTRACKED | `doc/PHASE_3_M1_FINAL_VERIFICATION_REPORT.md` |
| 140 | UNTRACKED | `doc/PHASE_3_M1_LIVE_POSTGRES_VERIFICATION_REPORT.md` |
| 141 | UNTRACKED | `doc/PHASE_3_M1_LOGO_PRIVILEGE_REMEDIATION_PLAN.md` |
| 142 | UNTRACKED | `doc/PHASE_3_M1_ORG_OWNER_CLEANUP_FIX_REPORT.md` |
| 143 | UNTRACKED | `doc/PHASE_3_M1_POSTGRES_ENVIRONMENT_READINESS_GUIDE.md` |
| 144 | UNTRACKED | `doc/PHASE_3_M1_PRODUCT_OWNER_DECISION_RECORD.md` |
| 145 | UNTRACKED | `doc/PHASE_3_M1_READ_ONLY_PO_CODE_AUDIT.md` |
| 146 | UNTRACKED | `doc/PHASE_3_M1_S19_D1_UNIT_TEST_FIX_REPORT.md` |
| 147 | UNTRACKED | `doc/PHASE_3_M1_S19_FINAL_SOURCE_REVIEW.md` |
| 148 | UNTRACKED | `doc/PHASE_3_M1_S19_LIVE_POSTGRES_VALIDATION_REPORT.md` |
| 149 | UNTRACKED | `doc/PHASE_3_M1_S19_SOURCE_REMEDIATION_REPORT.md` |
| 150 | UNTRACKED | `doc/PHASE_3_M2_0_API_CONTRACT_REPORT.md` |
| 151 | UNTRACKED | `doc/PHASE_3_M2_0_CONTRACT_DECISION_RECORD.md` |
| 152 | UNTRACKED | `doc/PHASE_3_M2_0_FINAL_CONTRACT_ALIGNMENT_REPORT.md` |
| 153 | UNTRACKED | `doc/PHASE_3_M2_1_LOCATIONS_IMPLEMENTATION_REPORT.md` |
| 154 | UNTRACKED | `doc/PHASE_3_M2_2_DEPARTMENTS_IMPLEMENTATION_REPORT.md` |
| 155 | UNTRACKED | `doc/PHASE_3_M2_3_COMBINED_ACCEPTANCE_REPORT.md` |
| 156 | UNTRACKED | `doc/PHASE_3_M2_READINESS_ASSESSMENT.md` |
| 157 | UNTRACKED | `doc/PHASE_3_M3_0_CONTRACT_ALIGNMENT_REPORT.md` |
| 158 | UNTRACKED | `doc/PHASE_3_M3_0_CONTRACT_DECISION_RECORD.md` |
| 159 | UNTRACKED | `doc/PHASE_3_M3_1_IMPLEMENTATION_PLAN.md` |
| 160 | UNTRACKED | `doc/PHASE_3_M3_1_PHASE_A_EXECUTION_REPORT.md` |
| 161 | UNTRACKED | `doc/PHASE_3_M3_1_PREPARATION_DECISION_RECORD.md` |
| 162 | UNTRACKED | `doc/PHASE_3_M3_1_PREPARATION_REPORT.md` |
| 163 | UNTRACKED | `doc/PHASE_3_M3_1_S20_VALIDATION_APPLY_REPORT.md` |
| 164 | UNTRACKED | `doc/PHASE_3_M3_READINESS_ASSESSMENT.md` |
| 165 | UNTRACKED | `doc/POST_S20_FINAL_LIVE_VERIFICATION_REPORT.md` |
| 166 | UNTRACKED | `doc/POST_S20_LIVE_VERIFIER_RERUN_REPORT.md` |
| 167 | UNTRACKED | `doc/POST_S20_VERIFIER_BASELINE_CORRECTION_REPORT.md` |
| 168 | UNTRACKED | `doc/POST_S20_VERIFIER_FINAL_REVIEW_REPORT.md` |
| 169 | MODIFIED | `doc/PROJECT_DOCUMENTATION_INDEX.md` |
| 170 | UNTRACKED | `doc/REPOSITORY_PUBLICATION_AUDIT_REPORT.md` |

## Stageable path list (MODIFIED + UNTRACKED only)

When PO authorizes staging, add **only** these paths individually (never `git add -A`):

```text
.env.example
.gitignore
infrastructure/database-validation/full-schema/bootstrap/00_migration_ledger.sql
infrastructure/database-validation/full-schema/bootstrap/README.md
infrastructure/database-validation/full-schema/generated/c21b_mapping_inventory.json
infrastructure/database-validation/full-schema/migrations/S15_password_recovery_tokens.sql
infrastructure/database-validation/full-schema/migrations/S16_password_recovery_idempotency_grants.sql
infrastructure/database-validation/full-schema/migrations/S17_rbac_catalogue_seed_and_permissions_select_grant.sql
infrastructure/database-validation/full-schema/migrations/S18_platform_role_permission_seed.sql
infrastructure/database-validation/full-schema/migrations/S19_organizations_logo_url_update_grant.sql
infrastructure/database-validation/full-schema/migrations/S20_organization_domains_lifecycle_and_domains_manage.sql
infrastructure/database-validation/full-schema/proposals/S16_password_recovery_idempotency_grants.sql
infrastructure/database-validation/full-schema/proposals/S17_C21A_RUNNER_PATCH.md
infrastructure/database-validation/full-schema/proposals/S17_rbac_catalogue_seed_and_permissions_select_grant.sql
infrastructure/database-validation/full-schema/proposals/S18_platform_role_permission_seed.sql
infrastructure/database-validation/tools/__tests__/c21b-mapping-exact-set.unit.test.mjs
infrastructure/database-validation/tools/__tests__/provision-c22-s1-user-fixtures.unit.test.mjs
infrastructure/database-validation/tools/__tests__/provision-d-lite-login-bridge.unit.test.mjs
infrastructure/database-validation/tools/apply-full-schema-migrations.mjs
infrastructure/database-validation/tools/c21b-mapping-exact-set.mjs
infrastructure/database-validation/tools/cleanup-c11-fixtures.mjs
infrastructure/database-validation/tools/generate-c21b-mapping-inventory.mjs
infrastructure/database-validation/tools/generate-c21b-s18-sql.mjs
infrastructure/database-validation/tools/provision-b5-fixtures.mjs
infrastructure/database-validation/tools/provision-c11-fixtures.mjs
infrastructure/database-validation/tools/provision-c21b-org-baselines.mjs
infrastructure/database-validation/tools/provision-c22-s1-user-fixtures.mjs
infrastructure/database-validation/tools/provision-d-lite-login-bridge.mjs
infrastructure/database-validation/tools/test-b2-migration-ledger.mjs
infrastructure/database-validation/tools/verify-c21a-catalogue.mjs
infrastructure/database-validation/tools/verify-c21b-mappings.mjs
infrastructure/database-validation/tools/verify-dcmp-app-runtime-role.mjs
packages/database/package.json
packages/database/prisma/models/01_platform.prisma
packages/database/prisma/models/02_identity.prisma
packages/database/prisma/models/03_licensing_devices.prisma
packages/database/prisma/models/04_checklists.prisma
packages/database/prisma/models/05_assignments_inspections.prisma
packages/database/prisma/models/06_issues_sync.prisma
packages/database/prisma/models/07_notifications_support_audit.prisma
packages/database/prisma/schema.prisma
packages/database/README.md
packages/database/src/index.ts
packages/database/tsconfig.json
docs/DCMP_API_OpenAPI_v1.0.yaml
packages/api-contracts/src/routes.ts
packages/api-contracts/src/status-codes.ts
packages/shared-types/__tests__/permissions.catalogue.unit.spec.cjs
packages/shared-types/__tests__/permissions.catalogue.unit.spec.ts
packages/shared-types/package.json
packages/shared-types/src/domain.ts
packages/shared-types/src/index.ts
packages/shared-types/src/organization-profile.ts
packages/shared-types/src/org-structure.ts
packages/shared-types/src/permissions.ts
packages/shared-types/src/roles.ts
packages/validation-schemas/src/auth.schema.ts
packages/validation-schemas/src/department.schema.ts
packages/validation-schemas/src/domain.schema.ts
packages/validation-schemas/src/index.ts
packages/validation-schemas/src/location.schema.ts
packages/validation-schemas/src/organization.schema.ts
doc/adr/ADR-031-TENANT-ISOLATION-RLS-AND-APPLICATION-AUTHORIZATION.md
doc/adr/ADR-032-WEB-AUTHENTICATION-NEXTJS-BFF.md
doc/adr/ADR-033-DATABASE-ACCESS-PRISMA-AND-RAW-SQL.md
doc/adr/ADR-034-DATABASE-MIGRATION-AUTHORITY-STAGED-SQL.md
doc/adr/README.md
doc/ARCHITECTURE_GAPS_AND_OPEN_DECISIONS.md
doc/DCMP_COMPLETE_PROJECT_PROGRESS_AUDIT.md
doc/PHASE_2_1_1_ARCHITECTURAL_DECISION_REGISTER.md
doc/PHASE_2_2_MILESTONE_A_COMPLETION_REPORT.md
doc/PHASE_2_2_MILESTONE_B_PREFLIGHT_REPORT.md
doc/PHASE_2_2_MILESTONE_B1_DATABASE_PACKAGE_PROMOTION_REPORT.md
doc/PHASE_2_2_MILESTONE_B2_MIGRATION_LEDGER_REPORT.md
doc/PHASE_2_2_MILESTONE_B3_RUNTIME_ROLE_REPORT.md
doc/PHASE_2_2_MILESTONE_B4_NESTJS_PRISMA_RUNTIME_INTEGRATION_REPORT.md
doc/PHASE_2_2_MILESTONE_B5_TWO_TENANT_ISOLATION_REPORT.md
doc/PHASE_2_2_MILESTONE_C1_1_POSTGRES_PASSWORD_RECOVERY_VALIDATION_REPORT.md
doc/PHASE_2_2_MILESTONE_C1_1_S16_APPLICATION_AND_VALIDATION_REPORT.md
doc/PHASE_2_2_MILESTONE_C1_1_S16_REVISION_REPORT.md
doc/PHASE_2_2_MILESTONE_C1_1_S16_SECURITY_REVIEW.md
doc/PHASE_2_2_MILESTONE_C1_PASSWORD_RECOVERY_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_0_DECISIONS_AND_CATALOGUE_ALIGNMENT_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_1_PREFLIGHT_AND_MIGRATION_PROPOSAL.md
doc/PHASE_2_2_MILESTONE_C2_1A_EXECUTION_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_1A_FINAL_SECURITY_REVIEW.md
doc/PHASE_2_2_MILESTONE_C2_1A_IMPLEMENTATION_PLAN.md
doc/PHASE_2_2_MILESTONE_C2_1A_POST_EXECUTION_AUDIT_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_1A_VALIDATION_HARDENING_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_1B_AUDIT_FINDING_REMEDIATION_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_1B_B1A_DECISION_RECORD_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_1B_B1A_DECISION_VERIFICATION_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_1B_EXECUTION_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_1B_FINAL_MAPPING_LOCK.md
doc/PHASE_2_2_MILESTONE_C2_1B_IMPLEMENTATION_EXECUTION_PLAN.md
doc/PHASE_2_2_MILESTONE_C2_1B_IMPLEMENTATION_PLAN_VERIFICATION_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_1B_IMPLEMENTATION_PREFLIGHT_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_1B_INDEPENDENT_AUDIT_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_1B_POST_EXECUTION_AUDIT_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_1B_PREFLIGHT_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_1B_PRODUCT_OWNER_DECISION_REGISTER.md
doc/PHASE_2_2_MILESTONE_C2_1B_REMEDIATION_AND_REVISED_EXECUTION_PLAN.md
doc/PHASE_2_2_MILESTONE_C2_1B_ROLE_PERMISSION_MAPPING_PROPOSAL.md
doc/PHASE_2_2_MILESTONE_C2_2_IMPLEMENTATION_READINESS_REVIEW.md
doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md
doc/PHASE_2_2_MILESTONE_C2_2_RBAC_RUNTIME_PREFLIGHT_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-01_DECISION_RECORD_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-02_DECISION_RECORD_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-03_DECISION_RECORD_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-04_DECISION_RECORD_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-05_DECISION_RECORD_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-06_DECISION_RECORD_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S0_D-C22-07_DECISION_RECORD_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S1_DATABASE_READINESS_PREFLIGHT_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S1_FIXTURE_PROVISIONER_SPECIFICATION.md
doc/PHASE_2_2_MILESTONE_C2_2_S1_FIXTURE_PROVISIONING_EXECUTION_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S1_FIXTURE_PROVISIONING_PREFLIGHT_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S1_NEST_ENV_CONFIGURATION_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S1_PERMISSION_KEY_APPROVAL_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S1_PERMISSION_RESOLUTION_EXECUTION_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S1_PERMISSION_RESOLUTION_IMPLEMENTATION_PREFLIGHT.md
doc/PHASE_2_2_MILESTONE_C2_2_S1_PREREQUISITE_EXECUTION_PLAN.md
doc/PHASE_2_2_MILESTONE_C2_2_S2_PERMISSION_GUARD_EXECUTION_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S2_PERMISSION_GUARD_IMPLEMENTATION_PREFLIGHT.md
doc/PHASE_2_2_MILESTONE_C2_2_S2_PRODUCT_OWNER_AUTHORIZATION_DECISION_RECORD.md
doc/PHASE_2_2_MILESTONE_C2_2_S3_GET_ROLES_EXECUTION_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S3_GET_ROLES_IMPLEMENTATION_PREFLIGHT_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S3_PRODUCT_OWNER_DECISION_RECORD.md
doc/PHASE_2_2_MILESTONE_C2_2_S4_AUTH_ME_EXECUTION_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S4_AUTH_ME_IMPLEMENTATION_PREFLIGHT_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S4_PRODUCT_OWNER_DECISION_RECORD.md
doc/PHASE_2_2_MILESTONE_C2_2_S5_A_EXECUTION_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S5_B_EXECUTION_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S5_B_IMPLEMENTATION_PREFLIGHT_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S5_B_PRODUCT_OWNER_DECISION_RECORD.md
doc/PHASE_2_2_MILESTONE_C2_2_S5_C_EXECUTION_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S5_C_IMPLEMENTATION_PREFLIGHT_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S5_C_PRODUCT_OWNER_DECISION_RECORD.md
doc/PHASE_2_2_MILESTONE_C2_2_S5_PLATFORM_AUTHORIZATION_PREFLIGHT_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_2_S5_PRODUCT_OWNER_DECISION_RECORD.md
doc/PHASE_2_2_MILESTONE_C2_2_S6_SECURITY_AND_CLOSURE_READINESS_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_PRODUCT_OWNER_DECISIONS.md
doc/PHASE_2_2_MILESTONE_C2_RBAC_PREFLIGHT_AND_IMPLEMENTATION_PLAN.md
doc/PHASE_2_2_MILESTONE_D_LITE_EXECUTION_REPORT.md
doc/PHASE_2_2_MILESTONE_D_LITE_PREFLIGHT_REPORT.md
doc/PHASE_2_2_READINESS_AND_IMPLEMENTATION_PLAN.md
doc/PHASE_2_CLOSURE_DECISION_RECORD.md
doc/PHASE_2_CLOSURE_DOCUMENTATION_RECONCILIATION_REPORT.md
doc/PHASE_2_CLOSURE_READINESS_AUDIT.md
doc/PHASE_2_FINAL_CLOSURE_AUDIT_REPORT.md
doc/PHASE_3_KICKOFF_READINESS_ASSESSMENT.md
doc/PHASE_3_M1_EXECUTION_REPORT.md
doc/PHASE_3_M1_FINAL_LIVE_VALIDATION_REPORT.md
doc/PHASE_3_M1_FINAL_VERIFICATION_REPORT.md
doc/PHASE_3_M1_LIVE_POSTGRES_VERIFICATION_REPORT.md
doc/PHASE_3_M1_LOGO_PRIVILEGE_REMEDIATION_PLAN.md
doc/PHASE_3_M1_ORG_OWNER_CLEANUP_FIX_REPORT.md
doc/PHASE_3_M1_POSTGRES_ENVIRONMENT_READINESS_GUIDE.md
doc/PHASE_3_M1_PRODUCT_OWNER_DECISION_RECORD.md
doc/PHASE_3_M1_READ_ONLY_PO_CODE_AUDIT.md
doc/PHASE_3_M1_S19_D1_UNIT_TEST_FIX_REPORT.md
doc/PHASE_3_M1_S19_FINAL_SOURCE_REVIEW.md
doc/PHASE_3_M1_S19_LIVE_POSTGRES_VALIDATION_REPORT.md
doc/PHASE_3_M1_S19_SOURCE_REMEDIATION_REPORT.md
doc/PHASE_3_M2_0_API_CONTRACT_REPORT.md
doc/PHASE_3_M2_0_CONTRACT_DECISION_RECORD.md
doc/PHASE_3_M2_0_FINAL_CONTRACT_ALIGNMENT_REPORT.md
doc/PHASE_3_M2_1_LOCATIONS_IMPLEMENTATION_REPORT.md
doc/PHASE_3_M2_2_DEPARTMENTS_IMPLEMENTATION_REPORT.md
doc/PHASE_3_M2_3_COMBINED_ACCEPTANCE_REPORT.md
doc/PHASE_3_M2_READINESS_ASSESSMENT.md
doc/PHASE_3_M3_0_CONTRACT_ALIGNMENT_REPORT.md
doc/PHASE_3_M3_0_CONTRACT_DECISION_RECORD.md
doc/PHASE_3_M3_1_IMPLEMENTATION_PLAN.md
doc/PHASE_3_M3_1_PHASE_A_EXECUTION_REPORT.md
doc/PHASE_3_M3_1_PREPARATION_DECISION_RECORD.md
doc/PHASE_3_M3_1_PREPARATION_REPORT.md
doc/PHASE_3_M3_1_S20_VALIDATION_APPLY_REPORT.md
doc/PHASE_3_M3_READINESS_ASSESSMENT.md
doc/POST_S20_FINAL_LIVE_VERIFICATION_REPORT.md
doc/POST_S20_LIVE_VERIFIER_RERUN_REPORT.md
doc/POST_S20_VERIFIER_BASELINE_CORRECTION_REPORT.md
doc/POST_S20_VERIFIER_FINAL_REVIEW_REPORT.md
doc/PROJECT_DOCUMENTATION_INDEX.md
doc/REPOSITORY_PUBLICATION_AUDIT_REPORT.md
```

## Confirmation

| Restriction | Honored? |
| --- | --- |
| No `git add` / commit / push / branch change | **Yes** |
| No source/DB mutations for this task | **Yes** |
| Wave E excluded | **Yes** |
| Working tree preserved | **Yes** |

## Stop

**Await final PO approval of this expanded manifest before any Git staging.**
