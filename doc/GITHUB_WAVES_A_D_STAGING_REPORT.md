# GitHub Waves A–D Staging Report

| Field | Value |
| --- | --- |
| Date | 2 December 2026 |
| Branch | `chore/architecture-review-publish-waves-a-d` |
| Base / HEAD | `32b6b1ae42f8cc16a9ec5e08c4cd50455e3478d9` (main tip; unchanged) |
| Remote | `origin` → `https://github.com/Shash112/DCMP.git` |
| Staged file count | **186** (exact match to authorization) |
| Commit / push / PR | **Not performed** |

## Pre-flight

| Check | Result |
| --- | --- |
| Started on `main` | Yes |
| HEAD `32b6b1a…` | Yes |
| Branch did not pre-exist | Yes — created fresh |
| Index empty before staging | Yes |
| All 186 approved paths exist | Yes |
| Forbidden/ignored paths in set | None |

## Per-wave staged counts

| Wave | Staged |
| --- | ---: |
| A | 32 |
| B | 12 |
| C | 18 |
| D | 124 |
| **Total** | **186** |

## Validation vs manifest

| Check | Result |
| --- | --- |
| Extra staged vs approved list | **0** |
| Missing from stage vs approved list | **0** |
| Wave E leaked into index | **0** |
| Secrets / `.env` / `.tools` / data / evidence / `.venv` / generated client / node_modules / `.tmp_*` staged | **0** |
| `packages/database/` source (approved) staged | **Yes** (12 files) |

## `git diff --cached --check`

Exit code: **2** (whitespace warnings only; no path-set failure).

Notable warnings: trailing whitespace in a few markdown docs (`REPOSITORY_PUBLICATION_AUDIT_REPORT.md`, `adr/README.md`, `S17_C21A_RUNNER_PATCH.md`); new blank line at EOF in `packages/database/prisma/schema.prisma`. No automatic source fixes applied.

## Staged diff statistics

```text
 .env.example                                       |   22 +-
 .gitignore                                         |    3 +
 doc/APPROVED_GITHUB_PUBLICATION_MANIFEST.md        |  558 ++++++++++
 doc/ARCHITECTURE_GAPS_AND_OPEN_DECISIONS.md        |   68 +-
 doc/DCMP_COMPLETE_PROJECT_PROGRESS_AUDIT.md        |  345 ++++++
 doc/PHASE_2_1_1_ARCHITECTURAL_DECISION_REGISTER.md |   16 +
 doc/PHASE_2_2_MILESTONE_A_COMPLETION_REPORT.md     |  131 +++
 ...LESTONE_B1_DATABASE_PACKAGE_PROMOTION_REPORT.md |  334 ++++++
 ...ASE_2_2_MILESTONE_B2_MIGRATION_LEDGER_REPORT.md |  263 +++++
 doc/PHASE_2_2_MILESTONE_B3_RUNTIME_ROLE_REPORT.md  |  455 ++++++++
 ..._B4_NESTJS_PRISMA_RUNTIME_INTEGRATION_REPORT.md |  326 ++++++
 ...2_2_MILESTONE_B5_TWO_TENANT_ISOLATION_REPORT.md |  237 +++++
 doc/PHASE_2_2_MILESTONE_B_PREFLIGHT_REPORT.md      |  515 +++++++++
 ...POSTGRES_PASSWORD_RECOVERY_VALIDATION_REPORT.md |  205 ++++
 ...E_C1_1_S16_APPLICATION_AND_VALIDATION_REPORT.md |  171 +++
 ...PHASE_2_2_MILESTONE_C1_1_S16_REVISION_REPORT.md |  131 +++
 ...PHASE_2_2_MILESTONE_C1_1_S16_SECURITY_REVIEW.md |  226 ++++
 ...SE_2_2_MILESTONE_C1_PASSWORD_RECOVERY_REPORT.md |  284 +++++
 ...2_0_DECISIONS_AND_CATALOGUE_ALIGNMENT_REPORT.md |  188 ++++
 doc/PHASE_2_2_MILESTONE_C2_1A_EXECUTION_REPORT.md  |  200 ++++
 ...SE_2_2_MILESTONE_C2_1A_FINAL_SECURITY_REVIEW.md |  233 +++++
 ...HASE_2_2_MILESTONE_C2_1A_IMPLEMENTATION_PLAN.md |  230 ++++
 ..._MILESTONE_C2_1A_POST_EXECUTION_AUDIT_REPORT.md |  192 ++++
 ..._MILESTONE_C2_1A_VALIDATION_HARDENING_REPORT.md |  123 +++
 ...STONE_C2_1B_AUDIT_FINDING_REMEDIATION_REPORT.md |  151 +++
 ...2_MILESTONE_C2_1B_B1A_DECISION_RECORD_REPORT.md |  118 +++
 ...STONE_C2_1B_B1A_DECISION_VERIFICATION_REPORT.md |  150 +++
 doc/PHASE_2_2_MILESTONE_C2_1B_EXECUTION_REPORT.md  |  130 +++
 ...PHASE_2_2_MILESTONE_C2_1B_FINAL_MAPPING_LOCK.md |  244 +++++
 ...ILESTONE_C2_1B_IMPLEMENTATION_EXECUTION_PLAN.md |  534 ++++++++++
 ...2_1B_IMPLEMENTATION_PLAN_VERIFICATION_REPORT.md |  298 ++++++
 ...ESTONE_C2_1B_IMPLEMENTATION_PREFLIGHT_REPORT.md |  279 +++++
 ...2_2_MILESTONE_C2_1B_INDEPENDENT_AUDIT_REPORT.md |  274 +++++
 ..._MILESTONE_C2_1B_POST_EXECUTION_AUDIT_REPORT.md |  121 +++
 doc/PHASE_2_2_MILESTONE_C2_1B_PREFLIGHT_REPORT.md  |  198 ++++
 ...ESTONE_C2_1B_PRODUCT_OWNER_DECISION_REGISTER.md |  452 ++++++++
 ...C2_1B_REMEDIATION_AND_REVISED_EXECUTION_PLAN.md |  431 ++++++++
 ...STONE_C2_1B_ROLE_PERMISSION_MAPPING_PROPOSAL.md |  477 +++++++++
 ...ESTONE_C2_1_PREFLIGHT_AND_MIGRATION_PROPOSAL.md |  414 ++++++++
 ...LESTONE_C2_2_IMPLEMENTATION_READINESS_REVIEW.md |  510 +++++++++
 ...LESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md |  530 ++++++++++
 ...MILESTONE_C2_2_RBAC_RUNTIME_PREFLIGHT_REPORT.md |  329 ++++++
 ...TONE_C2_2_S0_D-C22-01_DECISION_RECORD_REPORT.md |   81 ++
 ...TONE_C2_2_S0_D-C22-02_DECISION_RECORD_REPORT.md |   94 ++
 ...TONE_C2_2_S0_D-C22-03_DECISION_RECORD_REPORT.md |  113 ++
 ...TONE_C2_2_S0_D-C22-04_DECISION_RECORD_REPORT.md |  141 +++
 ...TONE_C2_2_S0_D-C22-05_DECISION_RECORD_REPORT.md |  148 +++
 ...TONE_C2_2_S0_D-C22-06_DECISION_RECORD_REPORT.md |  138 +++
 ...TONE_C2_2_S0_D-C22-07_DECISION_RECORD_REPORT.md |  140 +++
 ..._C2_2_S1_DATABASE_READINESS_PREFLIGHT_REPORT.md |  321 ++++++
 ...NE_C2_2_S1_FIXTURE_PROVISIONER_SPECIFICATION.md |  359 +++++++
 ...2_2_S1_FIXTURE_PROVISIONING_EXECUTION_REPORT.md |  204 ++++
 ...2_2_S1_FIXTURE_PROVISIONING_PREFLIGHT_REPORT.md |  218 ++++
 ...ESTONE_C2_2_S1_NEST_ENV_CONFIGURATION_REPORT.md |  168 +++
 ...STONE_C2_2_S1_PERMISSION_KEY_APPROVAL_REPORT.md |   86 ++
 ..._2_S1_PERMISSION_RESOLUTION_EXECUTION_REPORT.md |  214 ++++
 ...RMISSION_RESOLUTION_IMPLEMENTATION_PREFLIGHT.md |  499 +++++++++
 ...ILESTONE_C2_2_S1_PREREQUISITE_EXECUTION_PLAN.md |  420 ++++++++
 ...NE_C2_2_S2_PERMISSION_GUARD_EXECUTION_REPORT.md |  140 +++
 ...S2_PERMISSION_GUARD_IMPLEMENTATION_PREFLIGHT.md |  462 ++++++++
 ..._PRODUCT_OWNER_AUTHORIZATION_DECISION_RECORD.md |  142 +++
 ...MILESTONE_C2_2_S3_GET_ROLES_EXECUTION_REPORT.md |  208 ++++
 ...S3_GET_ROLES_IMPLEMENTATION_PREFLIGHT_REPORT.md |  310 ++++++
 ...ESTONE_C2_2_S3_PRODUCT_OWNER_DECISION_RECORD.md |  129 +++
 ...2_MILESTONE_C2_2_S4_AUTH_ME_EXECUTION_REPORT.md |  192 ++++
 ...2_S4_AUTH_ME_IMPLEMENTATION_PREFLIGHT_REPORT.md |  297 ++++++
 ...ESTONE_C2_2_S4_PRODUCT_OWNER_DECISION_RECORD.md |   79 ++
 ...ASE_2_2_MILESTONE_C2_2_S5_A_EXECUTION_REPORT.md |  182 ++++
 ...ASE_2_2_MILESTONE_C2_2_S5_B_EXECUTION_REPORT.md |  205 ++++
 ...NE_C2_2_S5_B_IMPLEMENTATION_PREFLIGHT_REPORT.md |  356 +++++++
 ...TONE_C2_2_S5_B_PRODUCT_OWNER_DECISION_RECORD.md |   94 ++
 ...ASE_2_2_MILESTONE_C2_2_S5_C_EXECUTION_REPORT.md |  196 ++++
 ...NE_C2_2_S5_C_IMPLEMENTATION_PREFLIGHT_REPORT.md |  364 +++++++
 ...TONE_C2_2_S5_C_PRODUCT_OWNER_DECISION_RECORD.md |  164 +++
 ...2_S5_PLATFORM_AUTHORIZATION_PREFLIGHT_REPORT.md |  337 ++++++
 ...ESTONE_C2_2_S5_PRODUCT_OWNER_DECISION_RECORD.md |  102 ++
 ...2_2_S6_SECURITY_AND_CLOSURE_READINESS_REPORT.md |  285 +++++
 ...ASE_2_2_MILESTONE_C2_PRODUCT_OWNER_DECISIONS.md |  103 ++
 ...NE_C2_RBAC_PREFLIGHT_AND_IMPLEMENTATION_PLAN.md |  595 +++++++++++
 doc/PHASE_2_2_MILESTONE_D_LITE_EXECUTION_REPORT.md |  266 +++++
 doc/PHASE_2_2_MILESTONE_D_LITE_PREFLIGHT_REPORT.md |  304 ++++++
 doc/PHASE_2_2_READINESS_AND_IMPLEMENTATION_PLAN.md |  287 +++++
 doc/PHASE_2_CLOSURE_DECISION_RECORD.md             |   64 ++
 ..._CLOSURE_DOCUMENTATION_RECONCILIATION_REPORT.md |  100 ++
 doc/PHASE_2_CLOSURE_READINESS_AUDIT.md             |  323 ++++++
 doc/PHASE_2_FINAL_CLOSURE_AUDIT_REPORT.md          |  284 +++++
 doc/PHASE_3_KICKOFF_READINESS_ASSESSMENT.md        |  313 ++++++
 doc/PHASE_3_M1_EXECUTION_REPORT.md                 |  190 ++++
 doc/PHASE_3_M1_FINAL_LIVE_VALIDATION_REPORT.md     |  206 ++++
 doc/PHASE_3_M1_FINAL_VERIFICATION_REPORT.md        |  152 +++
 ...PHASE_3_M1_LIVE_POSTGRES_VERIFICATION_REPORT.md |  250 +++++
 doc/PHASE_3_M1_LOGO_PRIVILEGE_REMEDIATION_PLAN.md  |  266 +++++
 doc/PHASE_3_M1_ORG_OWNER_CLEANUP_FIX_REPORT.md     |   91 ++
 ...SE_3_M1_POSTGRES_ENVIRONMENT_READINESS_GUIDE.md |  252 +++++
 doc/PHASE_3_M1_PRODUCT_OWNER_DECISION_RECORD.md    |   67 ++
 doc/PHASE_3_M1_READ_ONLY_PO_CODE_AUDIT.md          |  278 +++++
 doc/PHASE_3_M1_S19_D1_UNIT_TEST_FIX_REPORT.md      |   84 ++
 doc/PHASE_3_M1_S19_FINAL_SOURCE_REVIEW.md          |  172 +++
 ...ASE_3_M1_S19_LIVE_POSTGRES_VALIDATION_REPORT.md |  255 +++++
 doc/PHASE_3_M1_S19_SOURCE_REMEDIATION_REPORT.md    |  161 +++
 doc/PHASE_3_M2_0_API_CONTRACT_REPORT.md            |  226 ++++
 doc/PHASE_3_M2_0_CONTRACT_DECISION_RECORD.md       |   60 ++
 ...PHASE_3_M2_0_FINAL_CONTRACT_ALIGNMENT_REPORT.md |  112 ++
 ...PHASE_3_M2_1_LOCATIONS_IMPLEMENTATION_REPORT.md |  166 +++
 ...ASE_3_M2_2_DEPARTMENTS_IMPLEMENTATION_REPORT.md |  188 ++++
 doc/PHASE_3_M2_3_COMBINED_ACCEPTANCE_REPORT.md     |  190 ++++
 doc/PHASE_3_M2_READINESS_ASSESSMENT.md             |  300 ++++++
 doc/PHASE_3_M3_0_CONTRACT_ALIGNMENT_REPORT.md      |  276 +++++
 doc/PHASE_3_M3_0_CONTRACT_DECISION_RECORD.md       |  149 +++
 doc/PHASE_3_M3_1_IMPLEMENTATION_PLAN.md            |  154 +++
 doc/PHASE_3_M3_1_PHASE_A_EXECUTION_REPORT.md       |  202 ++++
 doc/PHASE_3_M3_1_PREPARATION_DECISION_RECORD.md    |  154 +++
 doc/PHASE_3_M3_1_PREPARATION_REPORT.md             |  163 +++
 doc/PHASE_3_M3_1_S20_VALIDATION_APPLY_REPORT.md    |  294 ++++++
 doc/PHASE_3_M3_READINESS_ASSESSMENT.md             |  329 ++++++
 doc/POST_S20_FINAL_LIVE_VERIFICATION_REPORT.md     |  110 ++
 doc/POST_S20_LIVE_VERIFIER_RERUN_REPORT.md         |  101 ++
 ...POST_S20_VERIFIER_BASELINE_CORRECTION_REPORT.md |  120 +++
 doc/POST_S20_VERIFIER_FINAL_REVIEW_REPORT.md       |  153 +++
 doc/PROJECT_DOCUMENTATION_INDEX.md                 |   34 +-
 doc/REPOSITORY_PUBLICATION_AUDIT_REPORT.md         |  280 +++++
 ...-ISOLATION-RLS-AND-APPLICATION-AUTHORIZATION.md |  174 +++
 doc/adr/ADR-032-WEB-AUTHENTICATION-NEXTJS-BFF.md   |  172 +++
 .../ADR-033-DATABASE-ACCESS-PRISMA-AND-RAW-SQL.md  |  181 ++++
 ...-034-DATABASE-MIGRATION-AUTHORITY-STAGED-SQL.md |  170 +++
 doc/adr/README.md                                  |   34 +
 docs/DCMP_API_OpenAPI_v1.0.yaml                    |  982 ++++++++++++++++-
 .../full-schema/bootstrap/00_migration_ledger.sql  |   84 ++
 .../full-schema/bootstrap/README.md                |   25 +
 .../generated/c21b_mapping_inventory.json          | 1105 ++++++++++++++++++++
 .../migrations/S15_password_recovery_tokens.sql    |  202 ++++
 .../S16_password_recovery_idempotency_grants.sql   |   28 +
 ...catalogue_seed_and_permissions_select_grant.sql |  123 +++
 .../S18_platform_role_permission_seed.sql          |  266 +++++
 .../S19_organizations_logo_url_update_grant.sql    |   15 +
 ...zation_domains_lifecycle_and_domains_manage.sql |  166 +++
 .../S16_password_recovery_idempotency_grants.sql   |   28 +
 .../full-schema/proposals/S17_C21A_RUNNER_PATCH.md |   82 ++
 ...catalogue_seed_and_permissions_select_grant.sql |  123 +++
 .../S18_platform_role_permission_seed.sql          |  266 +++++
 .../__tests__/c21b-mapping-exact-set.unit.test.mjs |  172 +++
 .../provision-c22-s1-user-fixtures.unit.test.mjs   |  327 ++++++
 .../provision-d-lite-login-bridge.unit.test.mjs    |  188 ++++
 .../tools/apply-full-schema-migrations.mjs         |  512 +++++++++
 .../tools/c21b-mapping-exact-set.mjs               |  176 ++++
 .../tools/cleanup-c11-fixtures.mjs                 |   86 ++
 .../tools/generate-c21b-mapping-inventory.mjs      |  133 +++
 .../tools/generate-c21b-s18-sql.mjs                |  146 +++
 .../tools/provision-b5-fixtures.mjs                |  103 ++
 .../tools/provision-c11-fixtures.mjs               |  105 ++
 .../tools/provision-c21b-org-baselines.mjs         |  229 ++++
 .../tools/provision-c22-s1-user-fixtures.mjs       |  955 +++++++++++++++++
 .../tools/provision-d-lite-login-bridge.mjs        |  606 +++++++++++
 .../tools/test-b2-migration-ledger.mjs             |  361 +++++++
 .../tools/verify-c21a-catalogue.mjs                |  639 +++++++++++
 .../tools/verify-c21b-mappings.mjs                 |  237 +++++
 .../tools/verify-dcmp-app-runtime-role.mjs         |  378 +++++++
 packages/api-contracts/src/routes.ts               |   13 +
 packages/api-contracts/src/status-codes.ts         |    4 +
 packages/database/README.md                        |   38 +
 packages/database/package.json                     |   44 +
 packages/database/prisma/models/01_platform.prisma |  174 +++
 packages/database/prisma/models/02_identity.prisma |  257 +++++
 .../prisma/models/03_licensing_devices.prisma      |   64 ++
 .../database/prisma/models/04_checklists.prisma    |  135 +++
 .../models/05_assignments_inspections.prisma       |  147 +++
 .../database/prisma/models/06_issues_sync.prisma   |   85 ++
 .../models/07_notifications_support_audit.prisma   |  212 ++++
 packages/database/prisma/schema.prisma             |   13 +
 packages/database/src/index.ts                     |   11 +
 packages/database/tsconfig.json                    |    9 +
 .../__tests__/permissions.catalogue.unit.spec.cjs  |  255 +++++
 .../__tests__/permissions.catalogue.unit.spec.ts   |  257 +++++
 packages/shared-types/package.json                 |    3 +-
 packages/shared-types/src/domain.ts                |   70 ++
 packages/shared-types/src/index.ts                 |    4 +
 packages/shared-types/src/org-structure.ts         |   38 +
 packages/shared-types/src/organization-profile.ts  |   23 +
 packages/shared-types/src/permissions.ts           |  291 +++++-
 packages/shared-types/src/roles.ts                 |    9 +
 packages/validation-schemas/src/auth.schema.ts     |   11 +-
 .../validation-schemas/src/department.schema.ts    |   57 +
 packages/validation-schemas/src/domain.schema.ts   |  148 +++
 packages/validation-schemas/src/index.ts           |    3 +
 packages/validation-schemas/src/location.schema.ts |   80 ++
 .../validation-schemas/src/organization.schema.ts  |   59 +-
 186 files changed, 39457 insertions(+), 144 deletions(-)
```

Summary line: **186 files changed, 39457 insertions(+), 144 deletions(-)**.

## Staged file list (`git diff --cached --name-only`)

```text
.env.example
.gitignore
doc/APPROVED_GITHUB_PUBLICATION_MANIFEST.md
doc/ARCHITECTURE_GAPS_AND_OPEN_DECISIONS.md
doc/DCMP_COMPLETE_PROJECT_PROGRESS_AUDIT.md
doc/PHASE_2_1_1_ARCHITECTURAL_DECISION_REGISTER.md
doc/PHASE_2_2_MILESTONE_A_COMPLETION_REPORT.md
doc/PHASE_2_2_MILESTONE_B1_DATABASE_PACKAGE_PROMOTION_REPORT.md
doc/PHASE_2_2_MILESTONE_B2_MIGRATION_LEDGER_REPORT.md
doc/PHASE_2_2_MILESTONE_B3_RUNTIME_ROLE_REPORT.md
doc/PHASE_2_2_MILESTONE_B4_NESTJS_PRISMA_RUNTIME_INTEGRATION_REPORT.md
doc/PHASE_2_2_MILESTONE_B5_TWO_TENANT_ISOLATION_REPORT.md
doc/PHASE_2_2_MILESTONE_B_PREFLIGHT_REPORT.md
doc/PHASE_2_2_MILESTONE_C1_1_POSTGRES_PASSWORD_RECOVERY_VALIDATION_REPORT.md
doc/PHASE_2_2_MILESTONE_C1_1_S16_APPLICATION_AND_VALIDATION_REPORT.md
doc/PHASE_2_2_MILESTONE_C1_1_S16_REVISION_REPORT.md
doc/PHASE_2_2_MILESTONE_C1_1_S16_SECURITY_REVIEW.md
doc/PHASE_2_2_MILESTONE_C1_PASSWORD_RECOVERY_REPORT.md
doc/PHASE_2_2_MILESTONE_C2_0_DECISIONS_AND_CATALOGUE_ALIGNMENT_REPORT.md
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
doc/PHASE_2_2_MILESTONE_C2_1_PREFLIGHT_AND_MIGRATION_PROPOSAL.md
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
doc/adr/ADR-031-TENANT-ISOLATION-RLS-AND-APPLICATION-AUTHORIZATION.md
doc/adr/ADR-032-WEB-AUTHENTICATION-NEXTJS-BFF.md
doc/adr/ADR-033-DATABASE-ACCESS-PRISMA-AND-RAW-SQL.md
doc/adr/ADR-034-DATABASE-MIGRATION-AUTHORITY-STAGED-SQL.md
doc/adr/README.md
docs/DCMP_API_OpenAPI_v1.0.yaml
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
packages/api-contracts/src/routes.ts
packages/api-contracts/src/status-codes.ts
packages/database/README.md
packages/database/package.json
packages/database/prisma/models/01_platform.prisma
packages/database/prisma/models/02_identity.prisma
packages/database/prisma/models/03_licensing_devices.prisma
packages/database/prisma/models/04_checklists.prisma
packages/database/prisma/models/05_assignments_inspections.prisma
packages/database/prisma/models/06_issues_sync.prisma
packages/database/prisma/models/07_notifications_support_audit.prisma
packages/database/prisma/schema.prisma
packages/database/src/index.ts
packages/database/tsconfig.json
packages/shared-types/__tests__/permissions.catalogue.unit.spec.cjs
packages/shared-types/__tests__/permissions.catalogue.unit.spec.ts
packages/shared-types/package.json
packages/shared-types/src/domain.ts
packages/shared-types/src/index.ts
packages/shared-types/src/org-structure.ts
packages/shared-types/src/organization-profile.ts
packages/shared-types/src/permissions.ts
packages/shared-types/src/roles.ts
packages/validation-schemas/src/auth.schema.ts
packages/validation-schemas/src/department.schema.ts
packages/validation-schemas/src/domain.schema.ts
packages/validation-schemas/src/index.ts
packages/validation-schemas/src/location.schema.ts
packages/validation-schemas/src/organization.schema.ts
```

## Remaining unstaged changes (preserved)

| Category | Count (approx.) | Notes |
| --- | ---: | --- |
| Unstaged modified tracked | 28 | Includes Wave E Nest/CI/`pnpm-lock.yaml`/`.prettierignore` |
| Untracked | 51 | Nest Wave E modules + agent `.tmp_*` scratch files |

Working-tree content was **not** discarded, reset, cleaned, or stashed. Staged paths show clean worktree side for those files (`staged_and_worktree=0`).

## Exclusion verification

Ignored local-only paths remain unstaged: env files, `.tools/`, `data/`, `evidence/`, `.venv/`, Prisma `src/generated/`, `node_modules/`. Wave E application implementation remains unstaged by design.

## Confirmation

| Restriction | Honored? |
| --- | --- |
| No commit / push / PR | **Yes** |
| No source / manifest / `.gitignore` edits | **Yes** |
| No reset / clean / stash / amend / rebase | **Yes** |
| Path-based `git add --` only | **Yes** |
| Unstaged work preserved | **Yes** |

## Stop

**Staging complete. Await Product Owner review before commit or push.**

Note: this report file itself is **not** staged (created after staging). PO may authorize adding it in a follow-up.
