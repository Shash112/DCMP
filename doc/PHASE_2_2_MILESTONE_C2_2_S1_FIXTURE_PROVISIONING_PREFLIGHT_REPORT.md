# Phase 2.2 Milestone C2.2-S1 — Fixture Provisioning Preflight Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Mode | **READ-ONLY** |
| Target | `dcmp_c2_rbac` @ `127.0.0.1:55432` |
| Inspector identity | `dcmp_val_super` (read-only queries only) |
| Writes / fixtures / implementation | **None** |
| **Final verdict** | **READY FOR FIXTURE PROVISIONING AUTHORIZATION** |

---

## 1. Database identity and safety checks

| Check | Result |
| --- | --- |
| `current_database()` | **`dcmp_c2_rbac`** |
| `current_user` / `session_user` | `dcmp_val_super` / `dcmp_val_super` |
| Superuser (validation admin) | `true` — used only for inspection |
| Exact allowlisted target | **PASS** |
| Protected DBs | **Not connected** |
| Migration ledger count | **19** (S00–S18 expected set) |
| Key ledger files present | `S00_roles_and_schemas.sql`, `S17_…`, `S18_…` |
| Org A baseline | roles=**7**, `role_permissions`=**161** |
| Org B baseline | roles=**7**, `role_permissions`=**161** |
| Current `users` / `user_roles` totals | **0** / **0** |

**STOP condition:** not triggered — target matched exactly.

---

## 2. Fixture collision results

Proposed fixtures (from prerequisite plan):

| Fixture | UUID | Email | Org |
| --- | --- | --- | --- |
| Org A Admin | `c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001` | `c22-admin-a@example.test` | `c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` |
| Org A Employee | `c22a0002-aaaa-4aaa-8aaa-aaaaaaaa0002` | `c22-employee-a@example.test` | `c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` |
| Org B Admin | `c22b0001-bbbb-4bbb-8bbb-bbbbbbbb0001` | `c22-admin-b@example.test` | `c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb` |
| Org B Employee | `c22b0002-bbbb-4bbb-8bbb-bbbbbbbb0002` | `c22-employee-b@example.test` | `c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb` |

| Collision check | Result |
| --- | --- |
| UUID collisions in `users` | **0** |
| Email collisions (any org, `lower(email)`) | **0** |
| Active per-org email collisions (`uq_users_org_email_active`) | **0** for all four |
| `user_roles` rows for fixture UUIDs | **0** |
| Alternative IDs recommended | **Not required** |

No conflicting records found. No replacements chosen or inserted.

---

## 3. Org A/B role and mapping verification

| Org | UUID | Exists | `ORG_ADMIN` | `EMPLOYEE` | `ORG_ADMIN` → `customer.roles.read` | `EMPLOYEE` → `customer.roles.read` |
| --- | --- | --- | --- | --- | --- | --- |
| A | `c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` | Yes | Yes | Yes | **Y** | **N** |
| B | `c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb` | Yes | Yes | Yes | **Y** | **N** |

Live role IDs (for assignment; do not hard-code into committed production code without re-resolve):

| Fixture role | Org | Live `roles.id` |
| --- | --- | --- |
| ORG_ADMIN | A | `0d2c7ffe-9a37-4b48-9fb6-1dae06c0cb71` |
| EMPLOYEE | A | `ee4a5161-2e5d-4fc8-b8e9-0d510da148ff` |
| ORG_ADMIN | B | `2a864cde-4678-4dd6-b538-6a233bc1e665` |
| EMPLOYEE | B | `81bc2c38-60ed-4e0b-99d5-b0e16ee9a1c8` |

**PASS** — mappings unchanged relative to locked C2.1b / pilot expectations. No mapping modifications performed.

---

## 4. Schema and constraint verification

### `users`

| Column | Nullable | Notes |
| --- | --- | --- |
| `id` | NO | default `gen_random_uuid()`; fixtures should supply explicit UUIDs |
| `organization_id` | NO | FK → `organizations.id` |
| `email` | NO | |
| `display_name` | NO | |
| `password_hash` | YES | format for authn: `scrypt$<saltHex>$<hashHex>` |
| `roles` | NO | default `ARRAY['inspector']` — **denormalized; not authz authority** |
| `deleted_at` | YES | soft-delete; unique email index excludes deleted |
| `created_at` | NO | default `clock_timestamp()` |

Indexes / uniqueness:

- PK on `id`
- UNIQUE `(organization_id, id)`
- UNIQUE active `(organization_id, lower(email))` WHERE `deleted_at IS NULL`

### `user_roles`

| Column | Nullable | Notes |
| --- | --- | --- |
| `id` | NO | default `gen_random_uuid()` |
| `organization_id` | NO | composite FK with `user_id` → `users(organization_id, id)` |
| `user_id` | NO | |
| `role_id` | NO | composite FK with `organization_id` → `roles(organization_id, id)` |
| `created_at` | NO | default `clock_timestamp()` |

Indexes / uniqueness:

- PK on `id`
- UNIQUE `(organization_id, user_id, role_id)`

### Insert feasibility without baseline mutation

Proposed inserts touch **only** new `users` and `user_roles` rows. They do **not** require changes to organizations, roles, role_permissions, permissions, or platform mappings.

**PASS** — live schema supports the planned fixtures.

---

## 5. Proposed fixture insert strategy

**Status:** Proposed only. **Not executed.** Requires Product Owner **DATABASE WRITE** authorization (Option A).

| Step | Action |
| --- | --- |
| 1 | Connect as `dcmp_val_super` to **`dcmp_c2_rbac` only** with dual confirmation |
| 2 | `BEGIN` |
| 3 | Assert orgs A/B still exist; assert no UUID/email collisions |
| 4 | Resolve `ORG_ADMIN` / `EMPLOYEE` role IDs **by name + organization_id** (do not rely solely on cached IDs) |
| 5 | `INSERT` four `users` with explicit UUIDs, emails, display names, `password_hash` via `scrypt$…`, `roles = ARRAY['inspector']`, `deleted_at = NULL` |
| 6 | `INSERT` four `user_roles` linking each user to the correct org-scoped role |
| 7 | Assert counts and permission expectations (admin has `customer.roles.read`, employee does not) via join query |
| 8 | `COMMIT` on success; `ROLLBACK` on any assert failure |

Idempotency options when authorized: `ON CONFLICT (id) DO UPDATE` for users (limited columns) and `ON CONFLICT (organization_id, user_id, role_id) DO NOTHING` for `user_roles`.

Password material must never be logged. Prefer a dedicated provisioner script (not yet created) modeled on C1.1 + C2.1b allowlist gates.

---

## 6. Exact cleanup SQL (not executed)

Execution order: **delete `user_roles` first**, then **`users`**, inside a transaction. Targets **only** the four fixture UUIDs.

```sql
-- C2.2-S1 fixture cleanup — dcmp_c2_rbac ONLY
-- DO NOT EXECUTE until authorized. Never run against protected DBs.
BEGIN;

-- 1) Remove assignments for fixture users only
DELETE FROM public.user_roles
WHERE user_id IN (
  'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001'::uuid,
  'c22a0002-aaaa-4aaa-8aaa-aaaaaaaa0002'::uuid,
  'c22b0001-bbbb-4bbb-8bbb-bbbbbbbb0001'::uuid,
  'c22b0002-bbbb-4bbb-8bbb-bbbbbbbb0002'::uuid
);

-- 2) Remove fixture users only
DELETE FROM public.users
WHERE id IN (
  'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001'::uuid,
  'c22a0002-aaaa-4aaa-8aaa-aaaaaaaa0002'::uuid,
  'c22b0001-bbbb-4bbb-8bbb-bbbbbbbb0001'::uuid,
  'c22b0002-bbbb-4bbb-8bbb-bbbbbbbb0002'::uuid
);

-- Optional asserts before commit:
-- SELECT count(*) FROM public.users WHERE id IN (...);  -- expect 0
-- SELECT count(*) FROM public.user_roles WHERE user_id IN (...);  -- expect 0
-- SELECT count(*) FROM public.roles WHERE organization_id IN (...); -- unchanged 7+7
-- SELECT count(*) FROM public.role_permissions WHERE organization_id IN (...); -- unchanged 161+161

COMMIT;
-- On failure: ROLLBACK;
```

**Forbidden in cleanup:** `TRUNCATE`; `DELETE FROM users/roles/role_permissions` without UUID predicates; deleting organizations; touching platform mappings; any RLS/grant/migration changes.

---

## 7. Risks and rollback plan

| Risk | Mitigation |
| --- | --- |
| Wrong database | Dual `--confirm-database dcmp_c2_rbac`; refuse protected names |
| FORCE RLS if inserted as `dcmp_app` without GUC | Use Option A (`dcmp_val_super`) for provisioning as authorized |
| Stale hard-coded role UUIDs | Resolve roles by `(organization_id, name)` at insert time |
| Authz accidentally trusts `users.roles` | Tests must use `user_roles` graph only |
| Over-cleanup | UUID-scoped DELETE only; assert baseline counts after cleanup |

Rollback of a failed provision: `ROLLBACK` before commit. After commit: run §6 cleanup SQL under separate authorization if needed. Baselines remain untouched.

---

## 8. Outstanding authorization requirements

| Item | Status |
| --- | --- |
| Pilot key `customer.roles.read` | APPROVED / LOCKED |
| Nest env → `dcmp_c2_rbac` as `dcmp_app` | Configured (PASS WITH LIMITATIONS) |
| **Authorize fixture provisioning (Option A writes)** | **OPEN — required next** |
| Authorize fixture provisioner script creation | OPEN (if not ad-hoc SQL) |
| Authorize C2.2-S1 implementation | OPEN — separate |

---

## Final verdict

### **READY FOR FIXTURE PROVISIONING AUTHORIZATION**

Evidence: correct isolated DB; ledger and Org A/B baselines intact; zero collisions on proposed UUIDs/emails; `ORG_ADMIN`/`EMPLOYEE` and `customer.roles.read` matrix correct; schema/FKs support inserts without baseline mutation; cleanup is precise and reversible.

---

## Stop

Fixture provisioning preflight complete. **No fixtures created. No C2.2-S1 implementation started.** Await Product Owner authorization before any DATABASE WRITE.
