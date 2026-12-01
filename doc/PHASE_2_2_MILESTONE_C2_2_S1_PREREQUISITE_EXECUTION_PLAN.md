# Phase 2.2 Milestone C2.2-S1 — Prerequisite Execution Plan

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Mode | **READ-ONLY** planning |
| Pilot permission key | **`customer.roles.read`** — APPROVED / LOCKED (D-C22-05 follow-on) |
| Implementation | **Not authorized / not started** |
| **Plan verdict** | **READY FOR PREREQUISITE EXECUTION AUTHORIZATION** |

Action labels used below:

- **READ-ONLY**
- **LOCAL FILE CHANGE — AUTHORIZATION REQUIRED**
- **DATABASE WRITE — AUTHORIZATION REQUIRED**
- **IMPLEMENTATION — SEPARATE AUTHORIZATION REQUIRED**

---

## 1. Executive summary

C2.2-S0 is complete and `customer.roles.read` is approved for the pilot. The remaining gates before C2.2-S1 coding are environmental:

1. Nest Prisma runtime must use allowlisted **`dcmp_c2_rbac`** as **`dcmp_app`**.
2. **`DCMP_PRISMA_RUNTIME=true`** must be present in `process.env` **before** `AppModule` is imported (see §3 — timing caveat).
3. Org A/B **users** + **`user_roles`** fixtures must be provisioned (orgs/roles/mappings already exist).
4. C2.2-S1 application code still needs **separate** Product Owner authorization.

This plan specifies how to satisfy (1)–(3) safely, reusing C2.1b / C1.1 / B5 patterns. **No configuration, fixture, or implementation work is executed by this document.**

---

## 2. Current-state findings

### 2.1 Nest Prisma gate and env loading

| Item | Finding | Label |
| --- | --- | --- |
| Gate | `apps/backend/src/app.module.ts` sets `const prismaRuntimeEnabled = process.env.DCMP_PRISMA_RUNTIME === 'true'` at **module file load time**, then spreads `DatabaseModule` only when true | READ-ONLY |
| Timing caveat | That constant is evaluated **before** `ConfigModule.forRoot()` runs. A `.env` loaded only by ConfigModule is **too late** for the gate. Prefer shell export, `nest start --env-file …`, or a preload script that sets `process.env` before importing AppModule | READ-ONLY |
| ConfigModule | `ConfigModule.forRoot({ isGlobal: true, load: [configuration] })` — default env file is `process.cwd()/.env`; no custom `envFilePath` | READ-ONLY |
| Precedence | Runtime `process.env` wins over `.env` file values (Nest Config default) | READ-ONLY |
| `configuration.ts` | Mirrors `DATABASE_URL` and `DCMP_PRISMA_RUNTIME` into `AppConfig.database` | READ-ONLY |
| `PrismaService` | Reads **`process.env.DATABASE_URL` directly** (not ConfigService); calls `assertDirectDcmpAppDatabaseUrl`; asserts `current_user`/`session_user` = `dcmp_app` | READ-ONLY |

### 2.2 URL safety (`assertDirectDcmpAppDatabaseUrl`)

| Rule | Behavior |
| --- | --- |
| Required user | `dcmp_app` only |
| Forbidden users | `dcmp_val_super`, `dcmp_migrator`, `dcmp_platform_admin`, `dcmp_audit_writer`, `dcmp_cleanup`, `dcmp_sec_definer`, `postgres`, `dcmp_user` |
| Forbidden DBs (hard-coded) | `dcmp_validation`, `dcmp_full_schema_validation` |
| `dcmp_c2_rbac` | **Not** refused — acceptable Nest Prisma target when user is `dcmp_app` |
| Logging | `databaseUrlLogSummary` never includes password |

### 2.3 TenantTransactionService

| Behavior | Implication for S1 |
| --- | --- |
| Interactive `$transaction` + `set_config('app.current_organization_id', org, true)` | Required for FORCE RLS on `roles` / `role_permissions` / `user_roles` |
| Live preflight confirmed | Autocommit GUC is ineffective; same-tx GUC sees Org A’s 7 roles / 161 mappings |

### 2.4 Environment files present today

| Location | Status | Nest relevance |
| --- | --- | --- |
| Repo root `.env` | Absent | Default ConfigModule path when cwd = repo root |
| `apps/backend/.env` | Absent | Correct Nest local file when cwd = `apps/backend` |
| `packages/database/.env` | Present; points at **protected** `dcmp_full_schema_validation` as `dcmp_val_super` | **Not** Nest AppModule path; do **not** reuse for Nest runtime |
| Process env (preflight snapshot) | `DCMP_PRISMA_RUNTIME` unset; `DATABASE_URL` → non-allowlisted `dcmp_ci_placeholder` | Must not be treated as C2.2-S1 target |

### 2.5 Existing fixture / test harness patterns

| Asset | Pattern to reuse |
| --- | --- |
| `provision-c21b-org-baselines.mjs` | Option A on `dcmp_c2_rbac` only as `dcmp_val_super`; Org A/B UUIDs; baseline roles/mappings; refuses protected DBs |
| `provision-c11-fixtures.mjs` | User insert with `scrypt$salt$hash`; org+user UUIDs; never logs hashes/passwords |
| `set-prisma-runtime-env.ts` | Sets `DCMP_PRISMA_RUNTIME` + `DATABASE_URL` **before** tests; defaults to protected `dcmp_full_schema_b2` — C2.2 must override to `dcmp_c2_rbac` |
| `set-b5-env.ts` | Same preload pattern for `dcmp_b5_tenant_isolation` |

### 2.6 Schema constraints for fixtures

| Table | Constraints relevant to fixtures |
| --- | --- |
| `users` | Required: `id`, `organization_id`, `email`, `display_name`; optional `password_hash`; denormalized `roles text[]` default `'{inspector}'` (**not** authz authority); unique `(organization_id, id)`; unique active `(organization_id, lower(email))` |
| `user_roles` | `organization_id`, `user_id`, `role_id`; unique `(organization_id, user_id, role_id)`; FK to org-scoped `roles` |
| Password format | `scrypt$<saltHex>$<hashHex>` via `hashPassword()` in `password-hasher.ts` / C1.1 provisioner |

### 2.7 Pilot permission expectations (locked)

| Role | Has `customer.roles.read` |
| --- | --- |
| ORG_ADMIN | **Yes** → positive |
| EMPLOYEE | **No** → negative |
| Orgs | `c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` (A), `c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb` (B) |

---

## 3. Exact environment configuration plan

### 3.1 Recommended file

**Create local:** `apps/backend/.env` (gitignored; never commit).

| Why this file | Reason |
| --- | --- |
| Correct Nest package | Backend scripts (`npm run start`, tests) typically run with cwd `apps/backend` |
| Isolates Nest from Prisma package env | Avoids `packages/database/.env` (protected DB + elevated user) |
| Matches `.env.example` guidance | Root `.env.example` documents Prisma runtime vars for backend use |

**Also acceptable (with care):** repo-root `.env` **only if** Nest is always started with cwd = repo root **and** `nest start --env-file` / preload ensures vars exist before `AppModule` import.

**Do not:** edit `packages/database/.env` for Nest runtime; do not point Nest at protected DBs; do not use `dcmp_val_super` in Nest `DATABASE_URL`.

**Label:** LOCAL FILE CHANGE — AUTHORIZATION REQUIRED

### 3.2 Required keys (illustrative; no secrets)

```env
# apps/backend/.env  (local only; do not commit)
DCMP_PRISMA_RUNTIME=true
DATABASE_URL=postgresql://dcmp_app@127.0.0.1:55432/dcmp_c2_rbac
```

Notes:

- Trust-auth local validation often has **no password** in the URL (as observed in prior preflight). If a password is required in a given workstation setup, place it only in the local untracked `.env` — never in docs or commits.
- Do **not** print or log the full URL.

### 3.3 Ensuring the AppModule gate sees the flag

Because `DCMP_PRISMA_RUNTIME` is read at `AppModule` import time, use one of:

| Method | How | Label |
| --- | --- | --- |
| A. Nest CLI env-file | From `apps/backend`: `npx nest start --env-file .env` (loads before bootstrap) | LOCAL FILE CHANGE already done; run is READ-ONLY validation once authorized |
| B. Shell export | `$env:DCMP_PRISMA_RUNTIME='true'; $env:DATABASE_URL='postgresql://dcmp_app@127.0.0.1:55432/dcmp_c2_rbac'` then start (PowerShell) | LOCAL (session) — AUTHORIZATION REQUIRED |
| C. Test preload | Mirror `set-prisma-runtime-env.ts` but target `dcmp_c2_rbac` for C2.2 tests | IMPLEMENTATION — SEPARATE AUTHORIZATION REQUIRED (new/changed preload file) |

Recommended operational path after auth: **A + local `apps/backend/.env`**, and for automated tests a **dedicated C2.2 preload** (not the B2 default).

### 3.4 What not to change

| Prohibited | Label |
| --- | --- |
| `assertDirectDcmpAppDatabaseUrl` rules (unless separately authorized) | IMPLEMENTATION — SEPARATE AUTHORIZATION REQUIRED |
| Migration / Prisma schema / grants / RLS | IMPLEMENTATION — SEPARATE AUTHORIZATION REQUIRED |
| Committing `.env` | Forbidden |

### 3.5 Compatibility: Nest → `dcmp_c2_rbac` as `dcmp_app`

| Check | Status |
| --- | --- |
| Safety function accepts DB name | Yes |
| `dcmp_app` can connect (prior preflight) | Yes |
| FORCE RLS requires TenantTransactionService | Yes |
| Catalogue SELECT for `customer.roles.read` | Yes |
| Existing users/`user_roles` | Empty — fixture plan §4 |

---

## 4. Org A/B fixture design

**Label for all inserts below:** DATABASE WRITE — AUTHORIZATION REQUIRED  
**Identity:** Option A — `dcmp_val_super` on **`dcmp_c2_rbac` only** (same as C2.1b). Never Nest/`dcmp_app` for bootstrap inserts that must bypass FORCE RLS without tenant GUC (user insert may be possible as `dcmp_app` with GUC, but Option A matches approved C2.1b provisioning model and avoids policy surprises).

### 4.1 Stable fixture identifiers (proposed)

| Entity | UUID / value |
| --- | --- |
| Org A (existing) | `c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` |
| Org B (existing) | `c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb` |
| User A Admin | `c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001` |
| User A Employee | `c22a0002-aaaa-4aaa-8aaa-aaaaaaaa0002` |
| User B Admin | `c22b0001-bbbb-4bbb-8bbb-bbbbbbbb0001` |
| User B Employee | `c22b0002-bbbb-4bbb-8bbb-bbbbbbbb0002` |

Emails (unique per org, active):

| User | Email | display_name |
| --- | --- | --- |
| A Admin | `c22-admin-a@example.test` | `C22 Admin A` |
| A Employee | `c22-employee-a@example.test` | `C22 Employee A` |
| B Admin | `c22-admin-b@example.test` | `C22 Admin B` |
| B Employee | `c22-employee-b@example.test` | `C22 Employee B` |

### 4.2 Role assignments

| User | Role name | Expected `customer.roles.read` |
| --- | --- | --- |
| A/B Admin | `ORG_ADMIN` | **Allow** (positive) |
| A/B Employee | `EMPLOYEE` | **Deny** (negative) |

Assignment SQL shape (illustrative):

1. `INSERT INTO users (...)` with `password_hash` = `hashPassword(<lab password>)`, `roles` = denormalized placeholder array (e.g. `ARRAY['inspector']`) — **authorization must ignore this column**.
2. `INSERT INTO user_roles (organization_id, user_id, role_id) SELECT org, user, r.id FROM roles r WHERE r.organization_id = org AND r.name = 'ORG_ADMIN'|'EMPLOYEE'`.

### 4.3 Password handling

| Rule | Detail |
| --- | --- |
| Format | `scrypt$<saltHex>$<hashHex>` |
| Generator | Same algorithm as `apps/backend/src/modules/auth/crypto/password-hasher.ts` / C1.1 provisioner |
| Logging | Never log plaintext or hash |
| Storage | Lab-only password documented in test constants (not in git if policy requires) |

S1 permission-resolution tests can use TrustedTenant / test harness without HTTP login; password is for optional authn regression only.

### 4.4 Expected effective permissions (resolution target)

| Principal | Effective set includes `customer.roles.read`? | Notes |
| --- | --- | --- |
| Org A Admin | **Yes** | Union of ORG_ADMIN’s ~38 customer keys |
| Org A Employee | **No** | Employee catalogue subset without roles.read |
| Org B Admin / Employee | Same as A counterparts | Distinct role row IDs (isolation) |

Cross-tenant isolation:

- TrustedTenant Org A must not resolve Org B’s `user_roles`/roles.
- Role IDs must remain org-scoped (already true for C2.1b baselines).

### 4.5 Cleanup strategy

| Allowed | Forbidden |
| --- | --- |
| DELETE only fixture user UUIDs and their `user_roles` rows | DELETE/UPDATE baseline `roles`, `role_permissions`, `permissions`, platform mappings |
| Idempotent re-provision (`ON CONFLICT` on user id / user_roles unique) | Truncate tables; migrate; grant changes |

Tag fixtures clearly (`c22-*-@example.test`, UUID prefix `c22…`) so cleanup is precise.

### 4.6 Delivery vehicle (when authorized)

New tool modeled on C1.1 + C2.1b gates, e.g. `infrastructure/database-validation/tools/provision-c22-s1-user-fixtures.mjs`:

- Hard-lock database = `dcmp_c2_rbac`
- Refuse protected DBs
- Require `--confirm-database dcmp_c2_rbac`
- Connect as `dcmp_val_super`
- No password logging

**Label:** DATABASE WRITE — AUTHORIZATION REQUIRED (script authoring = IMPLEMENTATION — SEPARATE AUTHORIZATION REQUIRED if treated as new code under S1 prep auth)

---

## 5. Validation plan and commands

Assume cwd `apps/backend` unless noted. **Do not print secrets.** Distinguish modes clearly.

### 5.1 READ-ONLY checks (safe now / after config without writes)

**A. URL safety unit tests (existing)**

```bash
npm run test:database:unit
```

**B. Summarize intended URL without password** (Node one-liner from repo root; adjust path):

```bash
node -e "const {assertDirectDcmpAppDatabaseUrl,databaseUrlLogSummary}=require('./apps/backend/dist/database/database-url'); /* or tsx import */"
```

Prefer using the TypeScript source via existing unit tests rather than ad-hoc requires if dist is stale.

Safe summary shape: `user=dcmp_app host=127.0.0.1 port=55432 database=dcmp_c2_rbac`.

**C. Process env presence (no values for secrets)**

```powershell
# READ-ONLY
@('DCMP_PRISMA_RUNTIME') | ForEach-Object { "$_=$([Environment]::GetEnvironmentVariable($_,'Process'))" }
# For DATABASE_URL only print parsed non-secret parts via a small script using parseDatabaseUrl
```

**D. Live DB read-only probes** (as in S1 DB preflight; `dcmp_c2_rbac` only):

- Ledger S00–S18 count = 19
- `customer.roles.read` exists
- Org A/B roles = 7; RP = 161
- `dcmp_app` tx + GUC → 7 roles

**Label:** READ-ONLY

### 5.2 After LOCAL FILE CHANGE authorization

**E. Confirm Nest loads DatabaseModule**

With `apps/backend/.env` present and start via:

```bash
npx nest start --env-file .env
```

Expect log line pattern (no secrets): `Prisma runtime identity OK (current_user=dcmp_app … database=dcmp_c2_rbac)`.

If gate is false: process never loads DatabaseModule — fix preload/`--env-file` timing.

**Label:** LOCAL FILE CHANGE — AUTHORIZATION REQUIRED (to create `.env`); subsequent boot check is READ-ONLY

### 5.3 After DATABASE WRITE authorization (fixtures)

**F. Counts**

```sql
-- READ-ONLY after fixtures exist; run as dcmp_val_super on dcmp_c2_rbac
SELECT count(*) FROM users WHERE id IN (/* fixture ids */);
SELECT count(*) FROM user_roles WHERE user_id IN (/* fixture ids */);
```

**G. Permission prerequisite query (inside one transaction as `dcmp_app`)**

```sql
BEGIN;
SELECT set_config('app.current_organization_id', 'c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true);
-- expect roles.read for admin user via user_roles → roles → role_permissions → permissions
SELECT DISTINCT p.key
FROM user_roles ur
JOIN roles r ON r.organization_id = ur.organization_id AND r.id = ur.role_id
JOIN role_permissions rp ON rp.organization_id = r.organization_id AND rp.role_id = r.id
JOIN permissions p ON p.id = rp.permission_id
WHERE ur.user_id = 'c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001';
ROLLBACK;
```

**H. Cross-tenant**

Repeat with Org B GUC and Org A user id → expect **empty**.

**Label:** READ-ONLY validation; fixture insert itself is DATABASE WRITE — AUTHORIZATION REQUIRED

### 5.4 Commands that modify state (must not run until authorized)

| Action | Label |
| --- | --- |
| Create/edit `apps/backend/.env` | LOCAL FILE CHANGE — AUTHORIZATION REQUIRED |
| Run fixture provisioner inserts | DATABASE WRITE — AUTHORIZATION REQUIRED |
| New preload script / Nest code | IMPLEMENTATION — SEPARATE AUTHORIZATION REQUIRED |
| C2.2-S1 resolver/guard/routes | IMPLEMENTATION — SEPARATE AUTHORIZATION REQUIRED |

### 5.5 Explicitly out of scope / forbidden in this phase

- Start/stop PostgreSQL, Redis, Docker
- Connect Nest to protected DBs
- Use `dcmp_val_super` as Nest runtime user
- Modify migrations, ledger, RLS, grants, mappings, Prisma 63-entity schema
- AWS/KMS
- Git add/commit/push/branch
- Discard dirty `packages/database/` tree

---

## 6. Risks and rollback strategy

| Risk | Mitigation / rollback |
| --- | --- |
| ConfigModule `.env` too late for `DCMP_PRISMA_RUNTIME` gate | Use `--env-file` or shell/preload; document in runbook |
| Accidental use of `packages/database/.env` | Never copy elevated URL into Nest; refuse protected DBs |
| Process `DATABASE_URL` override to `dcmp_ci_placeholder` | Unset shell override before Nest start; process env wins |
| Fixture pollution of baselines | Deterministic UUIDs; delete only fixture rows |
| FORCE RLS false negatives in tests | Always resolve inside `TenantTransactionService` |
| Existing `set-prisma-runtime-env.ts` defaults to B2 | Do not use as-is for C2.2; override URL to `dcmp_c2_rbac` under auth |

Rollback:

- Delete `apps/backend/.env` (local only) → restores prior Nest Prisma-off behavior.
- DELETE fixture users/`user_roles` by UUID → baselines untouched.
- No migration rollback required.

---

## 7. Explicit authorization boundaries

| Activity | Authorized by this plan? |
| --- | --- |
| Planning / documentation | Yes (this file) |
| Create `apps/backend/.env` | **No** — needs LOCAL FILE CHANGE authorization |
| Provision users/`user_roles` | **No** — needs DATABASE WRITE authorization |
| C2.2-S1 permission resolution service | **No** — IMPLEMENTATION — SEPARATE AUTHORIZATION REQUIRED |
| Change catalogues/mappings/RLS/grants | **No** |
| Treat key approval as S1 auth | **No** |

Suggested authorization sequence for Product Owner:

1. Authorize **local Nest env** binding (`dcmp_c2_rbac` + `dcmp_app` + `DCMP_PRISMA_RUNTIME=true`).
2. Authorize **fixture provisioner** + execute on `dcmp_c2_rbac`.
3. Authorize **C2.2-S1 implementation** (resolver only; no guards/routes until later stages).

---

## 8. Outstanding Product Owner decisions

| Decision | Status |
| --- | --- |
| Pilot key `customer.roles.read` | **APPROVED / LOCKED** |
| Authorize Nest Prisma local env → `dcmp_c2_rbac` as `dcmp_app` | **OPEN** |
| Authorize Org A/B user + `user_roles` fixture provisioning | **OPEN** |
| Authorize C2.2-S1 implementation | **OPEN** |
| Whether C2.2 tests may add a dedicated preload (vs only shell/`--env-file`) | **OPEN** (implementation detail under S1/prep auth) |

---

## Plan verdict

### **READY FOR PREREQUISITE EXECUTION AUTHORIZATION**

Evidence:

- Technical path is clear and aligned with locked decisions and live `dcmp_c2_rbac` state.
- Nest safety checks accept `dcmp_app`@`dcmp_c2_rbac`.
- Fixture design is minimal, reversible, and reuses Option A / C1.1 patterns.
- AppModule env-timing caveat is identified and mitigated without schema changes.

Remaining work is **authorization + careful local/DB execution**, not further design blockers.

---

## Stop

Prerequisite execution plan complete. **Do not** create `.env` files, provision fixtures, start/stop services, or begin C2.2-S1 until separately authorized.
