# Phase 2.2 Milestone C2.1b — Implementation Preflight Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Mode | **READ-ONLY** preflight |
| Authoritative plan | `doc/PHASE_2_2_MILESTONE_C2_1B_REMEDIATION_AND_REVISED_EXECUTION_PLAN.md` |
| Authoritative mapping | `doc/PHASE_2_2_MILESTONE_C2_1B_FINAL_MAPPING_LOCK.md` |
| Target | `dcmp_c2_rbac` @ `127.0.0.1:55432` |
| Final recommendation | **NOT READY** for separate **D-C21B-IMPL** authorization |

---

## 0. Non-implementation confirmation

- No SQL migrations, scripts, inventory files, runner/verifier, Prisma, Nest, or shared-types changes.
- No mapping inserts; no RLS/grant/BYPASSRLS changes.
- No protected-database access; no AWS/KMS; no Git writes.
- Original plan, verification report, remediation plan, and lock documents were not overwritten.
- Live inspection used **SELECT / catalog reads only** via bundled `psql` as `dcmp_val_super`.

---

## A. Authorization

| Check | Expected | Evidence | Result |
| --- | --- | --- | --- |
| Mapping decisions D-C21B-01…17 | Locked | Decision register status COMPLETE; 17 locked | **PASS** |
| **D-C21B-B1-A** (Option A isolated-only) | Explicitly approved **and recorded** | Remediation plan still lists B1-A as **Awaiting PO**; decision register has **no** D-C21B-B1-A entry; no other doc records approval | **FAIL** |
| **D-C21B-IMPL** | Not assumed / not granted | No IMPL approval document; remediation states IMPL awaiting PO; this preflight does not grant it | **PASS** (correctly not granted) |

### A.1 Interpretation

The task title assumes B1-A approval has occurred. Repository evidence does **not** show a recorded Product Owner lock for **D-C21B-B1-A**.

Until B1-A is written into the decision register (or an equivalent dated PO approval artifact) with the Option A scope limits (isolated `dcmp_c2_rbac` only; `dcmp_val_super` provisioning; no production/Nest; no BYPASSRLS/RLS edits), **implementation authorization must not proceed**.

---

## B. Database identity and target (read-only)

### B.1 Target and version

| Check | Result |
| --- | --- |
| Database `dcmp_c2_rbac` exists | **PASS** |
| PostgreSQL version | **16.10** (Visual C++ build 1944, 64-bit) |
| Protected DBs accessed | **None** |

### B.2 Role attributes (live)

| Role | `rolsuper` | `rolbypassrls` | `rolcanlogin` | `rolinherit` |
| --- | --- | --- | --- | --- |
| `dcmp_val_super` | **true** | **true** | true | true |
| `dcmp_migrator` | false | false | true | false |
| `dcmp_app` | false | false | true | false |
| `dcmp_platform_admin` | false | false | true | false |

**Confirms Option A premise:** only `dcmp_val_super` among these is a superuser / RLS-bypass capable identity. `dcmp_migrator` cannot INVOKER-bootstrap under FORCE RLS.

### B.3 FORCE RLS and policies

| Relation | `relrowsecurity` | `relforcerowsecurity` |
| --- | --- | --- |
| `roles` | true | **true** |
| `role_permissions` | true | **true** |
| `platform_role_permissions` | false | false |
| `permissions` / `platform_permissions` / `platform_roles` | false | false |

**Policies on `roles` / `role_permissions` (live):**

| Table | Policy | Role | Command |
| --- | --- | --- | --- |
| `roles` | `app_roles_p` / `app_roles_r` | `dcmp_app` | ALL (`*`) |
| `roles` | `padmin_roles_p` / `padmin_roles_r` | `dcmp_platform_admin` | **SELECT only (`r`)** |
| `role_permissions` | `app_role_permissions_p` / `_r` | `dcmp_app` | ALL |
| `role_permissions` | `padmin_role_permissions_p` / `_r` | `dcmp_platform_admin` | **SELECT only** |

Notes:

- App restrictive policy uses `organization_id = app.current_organization_id`.
- Platform-admin SELECT policies originate from S11 gap-closure loop (not INSERT).
- **No** policies for `dcmp_migrator` on these tables → B1 remains valid; Option A still required for inserts without RLS changes.

Table owners: `roles`, `role_permissions`, `platform_role_permissions` → **`dcmp_migrator`**.

### B.4 Privileges (sample)

| Privilege | Result |
| --- | --- |
| `dcmp_app` SELECT on `permissions` | **true** |
| `dcmp_app` INSERT/UPDATE/DELETE on `permissions` | **false** |
| `dcmp_app` INSERT on `platform_role_permissions` | **false** |
| `dcmp_app` SELECT on `platform_permissions` | **false** |
| `dcmp_app` INSERT on `organizations` | **false** |
| `dcmp_platform_admin` INSERT on `organizations` | **true** |
| `dcmp_migrator` INSERT on `roles` / `role_permissions` (table priv) | **true** (still blocked by FORCE RLS without policy) |

### B.5 Ledger S00–S17 and checksums

| Check | Result |
| --- | --- |
| Ledger row count | **18** |
| Stages | S00…S17 present |
| File SHA-256 vs ledger | **All 18 match** (verified against `full-schema/migrations/*.sql`) |
| S17 SHA-256 | `a460616e168f411ef4c17e4e622418435dbcb1051a7782e73f724a8df994d982` |

### B.6 Pre-execution mapping baseline

| Object | Expected pre-C2.1b | Live | Result |
| --- | --- | --- | --- |
| `permissions` (`customer.*` only) | 41 / 0 other | **41 / 0** | **PASS** |
| `platform_permissions` (`platform.*` only) | 24 / 0 other | **24 / 0** | **PASS** |
| `platform_roles` | 4 Appendix A | **4** (AUDITOR, OPS_ADMIN, SUPER_ADMIN, SUPPORT) | **PASS** |
| `platform_role_permissions` | 0 | **0** | **PASS** |
| `roles` | 0 | **0** | **PASS** |
| `role_permissions` | 0 | **0** | **PASS** |

Technical baseline for S18 + Option A provisioning: **PASS**.

---

## C. Inventory preparation (design validation)

### C.1 Process (deterministic; not implemented this task)

1. Parse final lock §5 (4 platform roles × 24 keys) and §6 (7 customer roles × 41 keys).  
2. Emit only **Y** cells as `{namespace, role, permission_key}`.  
3. Stable-sort by `(namespace, role, permission_key)`.  
4. Fail if platform ≠ 55, customer ≠ 161, total ≠ 216, or any P cell / wrong namespace.  
5. SHA-256 the canonical newline-joined lines for integrity.  
6. Diff inventory ↔ lock before any SQL generation.

**Forbidden:** hand-typing pairs; editing the lock; inventing keys.

### C.2 Independent dry-run recount (this preflight)

| Metric | Result |
| --- | --- |
| Platform pairs | **55** |
| Customer pairs | **161** |
| Total | **216** |
| P cells | **0** |
| Canonical SHA-256 (UTF-8, sorted `namespace|role|key` lines) | `7153e0296c2ea2264b340e4cadac17fc506db1b981524a1e198daf9a45f92d35` |

Inventory generation design is **validated**; no inventory artifact was written to disk (read-only restriction).

---

## D. S18 preparation review (proposed changes only — not applied)

### D.1 SQL (to create only after D-C21B-IMPL)

Proposed path pattern (names illustrative):

- `full-schema/proposals/S18_platform_role_permission_seed.sql` → promote to `migrations/` on apply auth

**Must include:**

1. Pre-asserts: 4 platform roles, 24 platform permissions, all inventory keys present.  
2. `INSERT … SELECT` of **55** pairs from inventory-derived VALUES.  
3. `ON CONFLICT (role_id, permission_id) DO NOTHING`.  
4. **Mandatory** post-assert: count = 55 **and** exact set equality vs inventory.  
5. Optional: `SECURITY INVOKER` bootstrap function DDL **without** EXECUTE to `dcmp_app`.

**Must not include:**

- RLS / FORCE RLS / BYPASSRLS changes  
- New grants to `dcmp_app` on catalogues or `platform_*`  
- Customer `roles` / `role_permissions` data rows  
- Edits to S00–S17 bodies  

### D.2 Runner changes (after IMPL only)

| Change | Detail |
| --- | --- |
| `EXPECTED_STAGES` | Append S18 filename after S17 (ledger becomes 19) |
| Allowlist | Keep `dcmp_c2_rbac`; do not add protected DBs |
| Messages | Update S00–S18 references where S00–S17 is hardcoded |

Current runner still ends at S17 — correct for pre-IMPL state.

### D.3 Platform seed RLS note

`platform_role_permissions` has **no** RLS — S18 platform inserts as runner/`dcmp_val_super` do not require tenant GUC.

---

## E. Customer provisioning preparation (Option A)

### E.1 Invocation model (approved design; pending B1-A record)

| Step | Actor | Transaction |
| --- | --- | --- |
| Create fixture org | `dcmp_val_super` only | Own txn |
| Insert 7 baseline roles + 161 mappings | `dcmp_val_super` only | **Single txn** per org |
| Exact-set verify | Same session / verifier | Fail → abort |
| Cleanup fixtures | `dcmp_val_super` | Delete fixture org cascade; keep catalogues + platform 55 + ledger |
| Negative control | Attempt as `dcmp_migrator` | Must **fail** (T13) |

### E.2 Credentials / runtime isolation

| Rule | Status |
| --- | --- |
| Nest / Prisma runtime must use `dcmp_app` only | Affirmed by `.env.example` guidance; do not place `dcmp_val_super` in app env for C2.1b |
| Provisioning tool uses local validation PGUSER default | Same pattern as C1.1 `provision-c11-fixtures.mjs` |
| No password logging | Follow runner: do not print `PGPASSWORD` |
| Production / Nest bootstrap | **Out of scope** |

### E.3 Exact-set + idempotency (mandatory)

- Per org: set(`role`,`key`) ≡ lock customer Yes (161); no extras/missing/duplicates.  
- Platform remains 55 global.  
- One complete baseline = **216**. Multi-org customer = **161 × N**.  
- Re-run inserts/bootstrap → no row growth.

---

## F. Safety confirmation (this preflight)

| Constraint | Observed |
| --- | --- |
| No BYPASSRLS changes | **None performed** |
| No new RLS policies | **None performed** |
| No application privilege expansion | **None performed**; live `dcmp_app` catalogue posture unchanged |
| No protected DB modifications | **No protected DB access** |
| No AWS/KMS | **None** |
| No Git writes | **None** |

---

## Unresolved issues

| ID | Issue | Blocks IMPL? |
| --- | --- | --- |
| **U1** | **D-C21B-B1-A not recorded** as approved in decision register / approval artifact | **Yes** |
| U2 | Inventory artifact not yet materialized on disk (design-validated only) | No (create under IMPL) |
| U3 | S18 SQL / runner patch / provisioning tool not authored | No (correct until IMPL) |
| U4 | Production / Option B runtime bootstrap undefined | No (explicitly out of scope) |

---

## Final recommendation

**NOT READY** for separate Product Owner **D-C21B-IMPL** authorization.

| Gate | Status |
| --- | --- |
| Technical baseline (`dcmp_c2_rbac`, S00–S17, catalogues, zero mappings) | **READY** |
| Option A identity evidence (`dcmp_val_super` superuser; FORCE RLS; migrator blocked) | **READY** |
| Inventory determinism (55/161/216) | **READY** (process validated) |
| S18 / provisioning design clarity | **READY** (remediation plan) |
| **D-C21B-B1-A recorded approval** | **NOT READY** |
| D-C21B-IMPL | Correctly **not granted**; must not be assumed |

### Minimum to reach READY for IMPL authorization

1. Record **D-C21B-B1-A** as LOCKED (Option A, isolated `dcmp_c2_rbac` only, `dcmp_val_super` provisioning, no production/Nest, no BYPASSRLS/RLS policy changes).  
2. Re-confirm D-C21B-IMPL remains a **separate** subsequent authorization.  
3. Optionally re-run this preflight authorization section after the record exists.

---

## Execution summary

| Item | Result |
| --- | --- |
| Files created | `doc/PHASE_2_2_MILESTONE_C2_1B_IMPLEMENTATION_PREFLIGHT_REPORT.md` |
| Files modified | None |
| Database writes | None |
| Database reads | Read-only on `dcmp_c2_rbac` only |
| AWS/KMS / Git | None |
| Recommendation | **NOT READY** (missing recorded D-C21B-B1-A) |

---

## Stop

Do not implement S18, inventory files, provisioning tools, or mapping inserts until **D-C21B-B1-A** is recorded and a separate **D-C21B-IMPL** authorization is issued.
