# Phase 2.2 Milestone C2.2-S1 — Fixture Provisioning Execution Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Target | `dcmp_c2_rbac` @ `127.0.0.1:55432` |
| Bootstrap identity | `dcmp_val_super` |
| Tenant RLS probe identity | `dcmp_app` |
| Cleanup | **Not performed** |
| C2.2-S1 application implementation | **None** |
| **Final verdict** | **PASS WITH LIMITATIONS** |

---

## 1. Authorization scope

Product Owner authorized:

- Creation of `provision-c22-s1-user-fixtures.mjs`
- Creation of pure unit tests for safety / idempotency
- Execution of provisioning against **`dcmp_c2_rbac` only**
- Creation of four test users and four `user_roles` assignments
- Read-only verification of fixtures and permission mappings

**Not authorized / not performed:** cleanup mode, baseline mutation, schema/Prisma/RLS changes, Nest S1 implementation, `.env` changes, AWS/KMS, Git operations.

Reference: `doc/PHASE_2_2_MILESTONE_C2_2_S1_FIXTURE_PROVISIONER_SPECIFICATION.md`

---

## 2. Files created

| File | Purpose |
| --- | --- |
| `infrastructure/database-validation/tools/provision-c22-s1-user-fixtures.mjs` | Provisioner (`--mode provision\|verify`) |
| `infrastructure/database-validation/tools/__tests__/provision-c22-s1-user-fixtures.unit.test.mjs` | Pure gate/idempotency unit tests (no DB) |
| `doc/PHASE_2_2_MILESTONE_C2_2_S1_FIXTURE_PROVISIONING_EXECUTION_REPORT.md` | This report |

No application code, Prisma, migrations, grants, RLS, or `apps/backend/.env` modified.

---

## 3. Database identity and target verification

Independent pre-execution probe (not relying on env var names alone):

| Check | Result |
| --- | --- |
| Host / port | `127.0.0.1` / `55432` |
| `current_database()` | **`dcmp_c2_rbac`** |
| `current_user` / `session_user` | `dcmp_val_super` / `dcmp_val_super` |
| Migration ledger count | **19** |
| Pre-provision `users` / `user_roles` | **0** / **0** |
| CLI flags | `--database dcmp_c2_rbac --confirm-database dcmp_c2_rbac` |

Protected databases were not connected.

---

## 4. Transaction result

### Provisioning transaction

| Item | Result |
| --- | --- |
| First `--mode provision` | Inserted four users + four `user_roles` in one `BEGIN…COMMIT` transaction with in-tx permission and baseline asserts |
| Password strategy | `password_hash = NULL` (not login-ready) |
| Denormalized `users.roles` | `ARRAY['inspector']` placeholder only — **not** used for authz |
| Role IDs | Resolved dynamically by `(organization_id, name)` — not hard-coded |
| Post-commit isolation probe (first run) | **Tooling false failure** — see §10 |
| Second `--mode provision` | **Idempotent no-op** (`action=noop`) — exact fixtures already present; no rewrite |
| Cleanup | **Not run** |

### Read-only validation

| Step | Result |
| --- | --- |
| `--mode verify` | **PASS** |
| Independent `psql` row inspection | **PASS** (4 users, `password_hash` NULL, roles=`inspector`) |
| Independent assignment inspection | **PASS** (ORG_ADMIN / EMPLOYEE as expected) |

---

## 5. Four fixture user IDs and role assignments

| Fixture | User UUID | Email | Organization | Role name | Resolved `role_id` |
| --- | --- | --- | --- | --- | --- |
| Org A Admin | `c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001` | `c22-admin-a@example.test` | `c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` | `ORG_ADMIN` | `0d2c7ffe-9a37-4b48-9fb6-1dae06c0cb71` |
| Org A Employee | `c22a0002-aaaa-4aaa-8aaa-aaaaaaaa0002` | `c22-employee-a@example.test` | `c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` | `EMPLOYEE` | `ee4a5161-2e5d-4fc8-b8e9-0d510da148ff` |
| Org B Admin | `c22b0001-bbbb-4bbb-8bbb-bbbbbbbb0001` | `c22-admin-b@example.test` | `c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb` | `ORG_ADMIN` | `2a864cde-4678-4dd6-b538-6a233bc1e665` |
| Org B Employee | `c22b0002-bbbb-4bbb-8bbb-bbbbbbbb0002` | `c22-employee-b@example.test` | `c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb` | `EMPLOYEE` | `81bc2c38-60ed-4e0b-99d5-b0e16ee9a1c8` |

Counts: **4** fixture users, **4** `user_roles` assignments.

---

## 6. Permission resolution results

Authority path used exclusively:

`user_roles → roles → role_permissions → permissions`

| User | `customer.roles.read` | Expected |
| --- | --- | --- |
| Org A Admin | **present** | present |
| Org A Employee | **absent** | absent |
| Org B Admin | **present** | present |
| Org B Employee | **absent** | absent |

`users.roles` was **not** used as an authorization source.

---

## 7. Cross-tenant isolation results (`dcmp_app`)

Same-statement/transaction GUC via `set_config('app.current_organization_id', …, true)` inside a CTE (Nest/`TenantTransactionService` equivalent constraint). Isolation claims use **`dcmp_app` only**, not `dcmp_val_super`.

| Probe | Visible `user_roles` rows |
| --- | --- |
| Org A GUC → Org B Admin assignment | **0** |
| Org B GUC → Org A Admin assignment | **0** |
| Org A GUC → Org A Admin assignment (positive) | **1** |
| Org B GUC → Org B Admin assignment (positive) | **1** |

---

## 8. Baseline preservation results

| Metric | Expected | Actual |
| --- | --- | --- |
| Roles Org A | 7 | **7** |
| Roles Org B | 7 | **7** |
| `role_permissions` Org A | 161 | **161** |
| `role_permissions` Org B | 161 | **161** |
| `platform_role_permissions` | 55 | **55** |
| Migration ledger | 19 | **19** |

No organizations, roles, mappings, permissions, platform rows, grants, or RLS policies were modified.

---

## 9. Test results

### Provisioning transaction results

- Insert of 4 users + 4 assignments: **committed** on first provision run
- In-transaction permission matrix + baseline asserts: **passed** (transaction would have rolled back otherwise)
- Idempotent second provision: **noop success**

### Read-only validation results

| Check | Result |
| --- | --- |
| New provisioner unit tests | **17/17 PASS** |
| `--mode verify` | **PASS** |
| Independent fixture row / assignment SQL | **PASS** |
| Permission matrix | **PASS** |
| `dcmp_app` Org A/B isolation | **PASS** |
| Baseline counts | **PASS** |
| Existing `c21b-mapping-exact-set.unit.test.mjs` | **14/14 PASS** (no DB) |

### Tests not run

| Item | Reason |
| --- | --- |
| Nest / C2.2-S1 application tests | Out of scope — application implementation not authorized |
| Live DB integration suite against other databases | Would risk unrelated DBs; not required |
| Cleanup mode tests | Cleanup not implemented / not authorized |
| Login / password verification against fixtures | Fixtures intentionally not login-ready (`password_hash` NULL) |

---

## 10. Limitations / failed checks

1. **First provision run exit code 1 (tooling only):** After a successful commit of the eight fixture rows, the post-commit `dcmp_app` isolation helper used a multi-statement `BEGIN…ROLLBACK` `psql -Atc` script and incorrectly treated the `ROLLBACK` command tag as the count (`visible rows=ROLLBACK`). **No incorrect data was written.** The probe was corrected to a single-statement CTE + `set_config(..., true)` pattern; idempotent re-provision and `--mode verify` then passed fully.
2. Fixtures are **not login-ready** (`password_hash` NULL) by design for S1 permission-resolution work.
3. Cleanup remains unauthorized and unimplemented in the provisioner CLI.

---

## 11. Confirmations

| Confirmation | Status |
| --- | --- |
| No cleanup / deletion after successful commit | **Confirmed** |
| No C2.2-S1 application implementation (resolver, guards, `/roles`, `/auth/me`) | **Confirmed** |
| No schema / Prisma / migration / grant / RLS changes | **Confirmed** |
| No `apps/backend/.env` changes | **Confirmed** |
| No Git staging / commits / pushes | **Confirmed** |
| Dirty / untracked tree outside this authorization left intact | **Confirmed** (only authorized new files added) |

---

## Final verdict

### **PASS WITH LIMITATIONS**

Fixtures and assignments are present on `dcmp_c2_rbac` with correct permission matrix, baselines preserved, and `dcmp_app` cross-tenant isolation verified. The sole limitation is the first-run isolation probe parsing false failure, which did not corrupt data and was corrected before final verification.

---

## Stop

Provisioning, verification, and reporting complete. Do **not** begin C2.2-S1 application implementation until separately authorized.
