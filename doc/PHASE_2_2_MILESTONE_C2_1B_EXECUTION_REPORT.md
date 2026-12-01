# Phase 2.2 Milestone C2.1b — Execution Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Verdict | **PASS** |
| Authorization | **D-C21B-IMPL** (isolated `dcmp_c2_rbac` only) + **D-C21B-B1-A** Option A |
| Target | `dcmp_c2_rbac` @ `127.0.0.1:55432` |
| PostgreSQL | **16.10** |
| Identity | `dcmp_val_super` |
| Migration | S00–S18 (19 stages) |
| Verifier | `verify-c21b-mappings.mjs` — **14/14 PASS** |

---

## 1. Summary

C2.1b completed on the isolated validation database:

1. Recorded **D-C21B-IMPL** in the decision register.  
2. Generated deterministic inventory (**216** pairs; SHA-256 `7153e029…f92d35`).  
3. Created/applied **S18** seeding **55** platform mappings with mandatory exact-set asserts.  
4. Patched migration runner to S00–S18.  
5. Provisioned two fixture orgs with **7** baseline roles and **161** mappings each via Option A.  
6. Passed exact-set, idempotency, isolation, negative-control (T13), privilege, FORCE RLS, and protected-DB ledger checks.

**Final verdict: PASS**

Not production approval. No C2.2/C2.3. No Git/AWS/KMS. No RLS/BYPASSRLS/privilege expansion.

---

## 2. Files created or modified

| Path | Action |
| --- | --- |
| `doc/PHASE_2_2_MILESTONE_C2_1B_PRODUCT_OWNER_DECISION_REGISTER.md` | D-C21B-IMPL → AUTHORIZED |
| `infrastructure/database-validation/full-schema/generated/c21b_mapping_inventory.json` | Created |
| `infrastructure/database-validation/tools/generate-c21b-mapping-inventory.mjs` | Created |
| `infrastructure/database-validation/tools/generate-c21b-s18-sql.mjs` | Created |
| `infrastructure/database-validation/full-schema/migrations/S18_platform_role_permission_seed.sql` | Created |
| `infrastructure/database-validation/full-schema/proposals/S18_platform_role_permission_seed.sql` | Created (byte-identical promote) |
| `infrastructure/database-validation/tools/apply-full-schema-migrations.mjs` | Append S18; S00–S18 messages |
| `infrastructure/database-validation/tools/provision-c21b-org-baselines.mjs` | Created |
| `infrastructure/database-validation/tools/verify-c21b-mappings.mjs` | Created |
| `doc/PHASE_2_2_MILESTONE_C2_1B_EXECUTION_REPORT.md` | This report |
| `doc/PHASE_2_2_MILESTONE_C2_1B_POST_EXECUTION_AUDIT_REPORT.md` | Companion audit |

Unchanged: S00–S17 SQL bodies, Prisma, Nest, AuthService, protected DBs, D-C21B-01…17 outcomes, D-C21B-B1-A scope.

---

## 3. Inventory

| Metric | Value |
| --- | --- |
| Source | Final mapping lock (parsed Y cells only) |
| Platform pairs | **55** |
| Customer pairs | **161** |
| Overall | **216** |
| `canonical_sha256` | `7153e0296c2ea2264b340e4cadac17fc506db1b981524a1e198daf9a45f92d35` |

---

## 4. S18 apply

| Item | Value |
| --- | --- |
| Filename | `S18_platform_role_permission_seed.sql` |
| File SHA-256 | `e4e950a36708ef62e982475f209f5969d299d74c9f935bc8d5f0aff685796e3f` |
| Ledger SHA-256 | Match |
| Apply duration | 65 ms |
| Post count | **55** |
| Per-role | SA 24 · Ops 14 · Support 11 · Auditor 6 |
| Exact-set | missing=0 extras=0 |
| RLS / grants changed | **No** |
| `dcmp_app` EXECUTE on bootstrap stub | **false** |

---

## 5. Customer provisioning (Option A)

| Item | Value |
| --- | --- |
| User | `dcmp_val_super` |
| Database | `dcmp_c2_rbac` only |
| Org A | `c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` |
| Org B | `c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb` |
| Roles per org | **7** |
| Mappings per org | **161** (exact-set) |
| Customer total | **322** (= 161 × 2) |
| Complete baseline (platform + one org) | **216** |
| Idempotent re-bootstrap | Count unchanged |

---

## 6. Tests

| Suite | Result |
| --- | --- |
| `verify-c21b-mappings.mjs` | **14/14 PASS** |
| Platform exact-set | PASS |
| Org A/B 161 | PASS |
| Isolation (no shared role ids) | PASS (provisioner) |
| Idempotency | PASS (re-bootstrap) |
| T13 migrator INSERT denied | PASS |
| `dcmp_app` SELECT-only permissions | PASS |
| No BYPASSRLS on app/migrator/padmin | PASS |
| FORCE RLS on roles/RP | PASS |
| Protected ledgers b2=15, b5=15, C11=17 | PASS |

---

## 7. Safety / exclusions honored

| Exclusion | Honored |
| --- | --- |
| Production provisioning | Yes |
| RLS / BYPASSRLS / role-attribute changes | Yes |
| Application privilege expansion | Yes |
| Protected DB modifications | Yes (read-only ledger checks only) |
| AWS/KMS | Yes (none) |
| Git operations | Yes (none) |
| C2.2 / C2.3 | Yes (not started) |

---

## 8. Stop

C2.1b isolated implementation **PASS**. Do not start C2.2/C2.3 without separate authorization. Do not treat this as production approval.
