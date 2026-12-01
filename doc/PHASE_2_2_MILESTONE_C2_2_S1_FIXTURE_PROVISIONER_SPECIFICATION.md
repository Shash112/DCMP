# Phase 2.2 Milestone C2.2-S1 — Fixture Provisioner Specification

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Mode | **DOCUMENTATION / DESIGN ONLY** |
| Companion preflight | `doc/PHASE_2_2_MILESTONE_C2_2_S1_FIXTURE_PROVISIONING_PREFLIGHT_REPORT.md` |
| Script created | **No** |
| Database writes | **None** |
| **Final verdict** | **READY FOR FIXTURE PROVISIONER AUTHORIZATION** |

---

## 1. Provisioner architecture

### 1.1 Proposed artifact (not created)

| Item | Value |
| --- | --- |
| Path | `infrastructure/database-validation/tools/provision-c22-s1-user-fixtures.mjs` |
| Runtime | Node.js ESM (same stack as `provision-c21b-org-baselines.mjs` / `provision-c11-fixtures.mjs`) |
| DB client | `psql` via `spawnSync` **or** `pg` Client — either is acceptable if safety gates match |
| Bootstrap identity | **`dcmp_val_super` only** (Option A) |
| Nest / `dcmp_app` | **Forbidden** for bootstrap inserts |
| Host / port defaults | `127.0.0.1` / `55432` (overridable via `DCMP_FULLSCHEMA_PGHOST` / `DCMP_FULLSCHEMA_PGPORT` like C2.1b tools) |

### 1.2 CLI contract

```text
node infrastructure/database-validation/tools/provision-c22-s1-user-fixtures.mjs \
  --database dcmp_c2_rbac \
  --confirm-database dcmp_c2_rbac \
  [--mode provision|verify|cleanup]
```

| Flag / mode | Behavior |
| --- | --- |
| `--database` / `--confirm-database` | Required; must both equal `dcmp_c2_rbac` |
| `--mode provision` | Default: transactional insert + asserts |
| `--mode verify` | Read-only asserts (no writes) |
| `--mode cleanup` | UUID-scoped delete + baseline asserts (separate PO auth recommended) |

Mismatch of confirm flags → **exit 1** before connect.

### 1.3 Approved fixture table

| Fixture | UUID | Email | Organization | Role name |
| --- | --- | --- | --- | --- |
| Org A Admin | `c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001` | `c22-admin-a@example.test` | `c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` | `ORG_ADMIN` |
| Org A Employee | `c22a0002-aaaa-4aaa-8aaa-aaaaaaaa0002` | `c22-employee-a@example.test` | `c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` | `EMPLOYEE` |
| Org B Admin | `c22b0001-bbbb-4bbb-8bbb-bbbbbbbb0001` | `c22-admin-b@example.test` | `c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb` | `ORG_ADMIN` |
| Org B Employee | `c22b0002-bbbb-4bbb-8bbb-bbbbbbbb0002` | `c22-employee-b@example.test` | `c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb` | `EMPLOYEE` |

**Role IDs:** resolve at execution time:

```sql
SELECT id FROM public.roles
WHERE organization_id = $<org>::uuid AND name = $<role_name>;
```

Do **not** hard-code role UUIDs in the provisioner.

### 1.4 Forbidden actions (hard)

- Connect to protected DBs (`dcmp_validation`, `dcmp_full_schema_b2`, `dcmp_full_schema_validation`, `dcmp_b5_tenant_isolation`, `dcmp_c11_password_recovery`, `postgres`, templates).
- Use Nest runtime account `dcmp_app` for bootstrap.
- Modify organizations, roles, `role_permissions`, `permissions`, platform mappings, migrations, grants, RLS.
- Log passwords, password hashes, or complete connection strings.
- Silent overwrite of mismatched existing fixtures.
- `TRUNCATE` or broad `DELETE`.

---

## 2. Exact database safety checks

Run **before** `BEGIN` (identity) and again **inside** the transaction (preconditions).

| # | Check | Fail closed if |
| --- | --- | --- |
| S1 | `current_database() = 'dcmp_c2_rbac'` | Any other name |
| S2 | `current_user = 'dcmp_val_super'` (and preferably `session_user` same) | Other role |
| S3 | CLI `--database` / `--confirm-database` both `dcmp_c2_rbac` | Mismatch |
| S4 | Database not in FORBIDDEN set | Listed |
| S5 | Orgs A/B exist | Missing |
| S6 | Each org has roles named `ORG_ADMIN` and `EMPLOYEE` | Missing |
| S7 | Baseline counts: 7 roles / 161 `role_permissions` per org; platform RP = 55 | Drift |
| S8 | Pre-insert collision: none of the four UUIDs exist **unless** exact expected fixtures (see §6) | Unexpected row |
| S9 | Pre-insert email: no conflicting active `(organization_id, lower(email))` for other IDs | Conflict |
| S10 | Ledger still has 19 stages including S17/S18 | Incomplete |

On any failure: **no writes**; exit non-zero.

---

## 3. Proposed SQL operations

### 3.1 Resolve roles (inside transaction)

```sql
-- Example binding; execute once per fixture row
SELECT id
FROM public.roles
WHERE organization_id = $1::uuid
  AND name = $2;  -- 'ORG_ADMIN' | 'EMPLOYEE'
-- Expect exactly 1 row
```

### 3.2 Insert users

```sql
INSERT INTO public.users (
  id,
  organization_id,
  email,
  display_name,
  password_hash,
  roles,
  deleted_at
) VALUES (
  $1::uuid,
  $2::uuid,
  $3,
  $4,
  $5,                 -- NULL or scrypt$... (see §4)
  ARRAY['inspector']::text[],  -- denormalized placeholder; NOT authz authority
  NULL
);
-- No ON CONFLICT upsert that silently rewrites mismatched rows
```

### 3.3 Insert assignments

```sql
INSERT INTO public.user_roles (
  organization_id,
  user_id,
  role_id
) VALUES (
  $1::uuid,
  $2::uuid,
  $3::uuid   -- resolved role id
);
```

### 3.4 Post-insert verification (same transaction)

```sql
-- Counts
SELECT count(*) FROM public.users
WHERE id IN (/* four fixture UUIDs */);  -- expect 4

SELECT count(*) FROM public.user_roles
WHERE user_id IN (/* four fixture UUIDs */);  -- expect 4

-- Effective permission via authoritative graph (NOT users.roles)
SELECT EXISTS (
  SELECT 1
  FROM public.user_roles ur
  JOIN public.roles r
    ON r.organization_id = ur.organization_id AND r.id = ur.role_id
  JOIN public.role_permissions rp
    ON rp.organization_id = r.organization_id AND rp.role_id = r.id
  JOIN public.permissions p ON p.id = rp.permission_id
  WHERE ur.organization_id = $org::uuid
    AND ur.user_id = $user::uuid
    AND p.key = 'customer.roles.read'
) AS has_roles_read;

-- Baselines unchanged
SELECT count(*) FROM public.roles WHERE organization_id = $org::uuid;              -- 7
SELECT count(*) FROM public.role_permissions WHERE organization_id = $org::uuid; -- 161
SELECT count(*) FROM public.platform_role_permissions;                            -- 55
```

Tenant-boundary checks for Nest/`dcmp_app` tests (separate from bootstrap tx) must set `app.current_organization_id` in the **same** interactive transaction as the read (see §8).

---

## 4. Password handling design

### 4.1 Established format (C1.1 / backend)

From `provision-c11-fixtures.mjs` and `apps/backend/src/modules/auth/crypto/password-hasher.ts`:

```text
scrypt$<saltHex>$<hashHex>
```

Implementation: `randomBytes(16).toString('hex')` salt; `scryptSync(password, salt, 32).toString('hex')` hash.

### 4.2 Requirements

| Rule | Spec |
| --- | --- |
| Hard-code plaintext in committed source | **Forbidden** |
| Log password or hash | **Forbidden** |
| Credentials in git | **Forbidden** |
| If hashing | Read plaintext from process env e.g. `DCMP_C22_FIXTURE_PASSWORD` (local-only, untracked); hash in memory; discard plaintext |

### 4.3 May `password_hash` be NULL for S1?

| Evidence | Conclusion |
| --- | --- |
| Schema | `password_hash` **nullable** (live preflight) |
| Auth store | Maps null → `''`; login/`verifyPassword` will fail without a valid scrypt hash |
| S1 permission resolution | Uses `TrustedTenant` + `TenantTransactionService` + `user_roles` graph; **does not** require HTTP login |
| Test harness | `trustedTenantFromTestHarness` allowed only when `NODE_ENV=test` |

**Design decision for S1 fixtures:** Prefer **`password_hash = NULL`** for the four fixtures when the immediate goal is permission-resolution integration tests only. Document that these users are **not** login-ready.

If a later authorized stage needs DPoP/login against these emails, re-provision or update hashes under a **separate** authorization using C1.1 `hashPassword` and an env-supplied lab password — still without committing secrets.

Do not invent other auth assumptions (SSO, magic links, etc.).

---

## 5. Transaction and rollback design

Single transaction for `--mode provision`:

1. `BEGIN`
2. Assert S5–S10 (orgs, roles, baselines, collisions / exact-match idempotent state)
3. Resolve four role IDs by `(organization_id, name)` — expect one each
4. Decide password strategy (NULL for S1 default; or hash from env if PO requires login-ready fixtures)
5. Insert four users
6. Insert four `user_roles`
7. Assert user count = 4, assignment count = 4
8. Assert `customer.roles.read` present for both admins, absent for both employees (graph query)
9. Assert baseline role/mapping/platform counts unchanged
10. `COMMIT` only if all asserts pass; else `ROLLBACK` and exit non-zero

**No partial commits.** Any exception → rollback.

Bootstrap identity remains `dcmp_val_super` for the whole transaction (FORCE RLS bypass). Nest path validation is a **separate** post-commit read-only probe as `dcmp_app` with GUC (optional verify mode).

---

## 6. Idempotency behavior

| Situation | Required behavior |
| --- | --- |
| First execution (no fixture rows) | Insert + verify + commit |
| Repeated execution — **exact** expected four users (same UUID, org, email, `deleted_at IS NULL`) **and** exact expected four assignments | **Idempotent success / no-op**: verify permissions matrix; do **not** rewrite rows; exit 0 |
| Partial fixtures (1–3 users or missing assignments) | **Fail closed**; instruct cleanup; no insert |
| UUID exists with **different** email/org/`deleted_at` | **Fail closed**; no overwrite |
| Email active under same org for **different** UUID | **Fail closed** |
| Assignment exists for fixture user to **wrong** role | **Fail closed**; no silent reassign |
| Failed transaction | Automatic `ROLLBACK`; DB unchanged |

**Do not** use `ON CONFLICT DO UPDATE` that silently overwrites mismatched emails or role links.

---

## 7. Cleanup SQL

Authorized separately (or `--mode cleanup` under explicit PO auth). **Not executed** by this specification task.

```sql
-- dcmp_c2_rbac ONLY — Option A identity
BEGIN;

DELETE FROM public.user_roles
WHERE user_id IN (
  'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001'::uuid,
  'c22a0002-aaaa-4aaa-8aaa-aaaaaaaa0002'::uuid,
  'c22b0001-bbbb-4bbb-8bbb-bbbbbbbb0001'::uuid,
  'c22b0002-bbbb-4bbb-8bbb-bbbbbbbb0002'::uuid
);

DELETE FROM public.users
WHERE id IN (
  'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001'::uuid,
  'c22a0002-aaaa-4aaa-8aaa-aaaaaaaa0002'::uuid,
  'c22b0001-bbbb-4bbb-8bbb-bbbbbbbb0001'::uuid,
  'c22b0002-bbbb-4bbb-8bbb-bbbbbbbb0002'::uuid
);

-- Assert baselines unchanged (expect 7 / 161 / 7 / 161 / 55)
-- SELECT count(*) FROM public.roles WHERE organization_id = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
-- SELECT count(*) FROM public.role_permissions WHERE organization_id = 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
-- SELECT count(*) FROM public.roles WHERE organization_id = 'c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
-- SELECT count(*) FROM public.role_permissions WHERE organization_id = 'c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
-- SELECT count(*) FROM public.platform_role_permissions;

COMMIT;
```

Order: **`user_roles` then `users`**. Never delete orgs/roles/mappings/permissions/platform rows.

---

## 8. Expected test matrix

| Test | Expected result |
| --- | --- |
| Org A Admin permission resolution | `customer.roles.read` **present** |
| Org A Employee permission resolution | `customer.roles.read` **absent** |
| Org B Admin permission resolution | `customer.roles.read` **present** |
| Org B Employee permission resolution | `customer.roles.read` **absent** |
| Org A GUC querying Org B user graph | **No** cross-tenant role/permission rows |
| Org B GUC querying Org A user graph | **No** cross-tenant role/permission rows |
| Baseline roles after provisioning | **7** per organization |
| Baseline role mappings after provisioning | **161** per organization |
| Platform mappings | **55** unchanged |
| Authority source | `user_roles → roles → role_permissions → permissions` only — **never** `users.roles` |

### Tenant-owned read rule

All `dcmp_app` verification of tenant tables must:

1. `BEGIN`
2. `SELECT set_config('app.current_organization_id', '<org>', true)`
3. Run SELECTs
4. `ROLLBACK` (for read-only probes) or commit only if part of an authorized write path

This matches `TenantTransactionService` and FORCE RLS behavior confirmed in prior preflights.

S1 Nest unit/integration tests should use `trustedTenantFromTestHarness({ organizationId, userId })` under `NODE_ENV=test` until HTTP authn against fixtures is separately authorized.

---

## 9. Files that would be created or modified after authorization

| File | Action when authorized |
| --- | --- |
| `infrastructure/database-validation/tools/provision-c22-s1-user-fixtures.mjs` | **Create** |
| Optional: `infrastructure/database-validation/tools/__tests__/provision-c22-s1-user-fixtures.unit.test.mjs` | Create (pure gate/idempotency unit tests; no DB) |
| `doc/PHASE_2_2_MILESTONE_C2_2_S1_FIXTURE_PROVISIONING_EXECUTION_REPORT.md` | Create after successful run |
| Application / Prisma / SQL migrations / Nest tests for S1 resolver | **Out of scope** until C2.2-S1 implementation authorization |
| `apps/backend/.env` | **Do not modify** in provisioner work |
| `packages/database/` | **Do not modify** |

---

## 10. Explicit authorization requirements

| Authorization | Required before |
| --- | --- |
| **Fixture provisioner implementation** (create `.mjs`) | Creating the script file |
| **DATABASE WRITE — provision** | Running `--mode provision` |
| **DATABASE WRITE — cleanup** | Running `--mode cleanup` or manual cleanup SQL |
| **C2.2-S1 application implementation** | Permission-resolution service / guards / routes |
| Login-ready password hashing for fixtures | If PO rejects NULL `password_hash` and requires lab passwords |

This specification document **does not** grant any of the above.

---

## Final verdict

### **READY FOR FIXTURE PROVISIONER AUTHORIZATION**

Evidence: identities and collisions preflight-cleared; Option A safety pattern established; transaction/idempotency/cleanup rules are fail-closed; password strategy grounded in live schema + S1 test needs; test matrix matches locked `customer.roles.read` / `allOf` pilot intent.

---

## Stop

Specification complete. **Do not** create the provisioner script, execute SQL writes, or begin C2.2-S1 application implementation until separately authorized.
