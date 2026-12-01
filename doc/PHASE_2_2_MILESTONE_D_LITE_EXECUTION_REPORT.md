# Phase 2.2 — Milestone D-lite Execution Report (MP-P2-08)

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Requirement | Master Plan §7.3 / **MP-P2-08** |
| Mode | Implementation (PO-authorized, narrowly scoped) |
| Companion preflight | `doc/PHASE_2_2_MILESTONE_D_LITE_PREFLIGHT_REPORT.md` |
| **Final verdict** | **PASS** |

---

## 1. Product Owner authorization and exact scope

Authorized:

1. Disposable login-ready test identities for Org A and Org B (admins + employees).
2. UUID-aligned identity bridging between `dcmp_validation` and `dcmp_c2_rbac`.
3. Dedicated dual-connection Nest HTTP test environment.
4. Real authenticated HTTP tenant-isolation tests via existing `GET /api/v1/roles`.
5. Execution reporting and evidence.

Locked decisions preserved:

| Decision | Applied |
| --- | --- |
| Resource | Existing `GET /api/v1/roles` |
| Auth persistence | `dcmp_validation` |
| Prisma application DB | `dcmp_c2_rbac` as `dcmp_app` |
| Login / DPoP / PermissionsGuard / S1 / trusted tenant / TenantTransactionService / RLS | Production path only |
| No platform RBAC grants / no S5-D | Confirmed |
| No new resource module / no generic framework | Confirmed |
| No `overrideGuard` / mocked verified principals | Confirmed in D-lite suite |

---

## 2. Database and fixture preflight findings

Independent read-only probes (`dcmp_val_super` @ `127.0.0.1:55432`):

### `dcmp_c2_rbac` (app / RBAC)

| Item | Result |
| --- | --- |
| Organizations | `c21baaaa-…aaaa` (C21B_ORG_A), `c21bbbbb-…bbbb` (C21B_ORG_B) |
| Fixture users | 4 present (`c22-*-@example.test`) |
| `password_hash` | **NULL** on all four (by S1 design) |
| `user_roles` | Admin→`ORG_ADMIN`, Employee→`EMPLOYEE` per org |
| Roles per org | **7** each (disjoint UUID sets) |

### `dcmp_validation` (auth store) — before bridge

| Item | Result |
| --- | --- |
| C2 organizations | **Absent** |
| C2 fixture users | **Absent** |
| Existing auth-suite orgs | `aaaaaaaa-…` / `bbbbbbbb-…` (left untouched) |

### AuthStore / hashing

| Item | Finding |
| --- | --- |
| Login fields | `email`, `password_hash` (`scrypt$salt$hash`), `organization_id`, active (`deleted_at` null) |
| Hash implementation | `apps/backend/src/modules/auth/crypto/password-hasher.ts` (scrypt, 16-byte salt, 32-byte hash) |
| Session path | `PostgresAuthStore` + `ValidationPgPool` → `dcmp_validation` |

**Bridge strategy selected:** additive upsert of matching org/user UUIDs **only on `dcmp_validation`**, with login-ready hashes. **No** mutation of `user_roles`, grants, RLS, schema, or `dcmp_c2_rbac` membership graph. App DB `password_hash` remains NULL (login uses auth store).

---

## 3. Org A/B UUID alignment evidence

| Fixture | User UUID | Organization UUID | Email | Role |
| --- | --- | --- | --- | --- |
| Org A Admin | `c22a0001-aaaa-4aaa-8aaa-aaaaaaaa0001` | `c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` | `c22-admin-a@example.test` | ORG_ADMIN |
| Org A Employee | `c22a0002-aaaa-4aaa-8aaa-aaaaaaaa0002` | `c21baaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` | `c22-employee-a@example.test` | EMPLOYEE |
| Org B Admin | `c22b0001-bbbb-4bbb-8bbb-bbbbbbbb0001` | `c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb` | `c22-admin-b@example.test` | ORG_ADMIN |
| Org B Employee | `c22b0002-bbbb-4bbb-8bbb-bbbbbbbb0002` | `c21bbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb` | `c22-employee-b@example.test` | EMPLOYEE |

Post-provision verify:

```text
app fixtures intact on dcmp_c2_rbac (4 users, user_roles preserved)
UUID parity OK across dcmp_validation and dcmp_c2_rbac
mode=verify result=PASS
```

---

## 4. Provisioning changes (exact test identities only)

| File | Purpose |
| --- | --- |
| `infrastructure/database-validation/tools/provision-d-lite-login-bridge.mjs` | Idempotent bridge provision/verify |
| `infrastructure/database-validation/tools/__tests__/provision-d-lite-login-bridge.unit.test.mjs` | Pure gate/hash unit tests (10/10) |

Commands:

```text
# Requires disposable password in env only (never committed/logged)
set DCMP_D_LITE_FIXTURE_PASSWORD=<disposable>=12+ chars

node infrastructure/database-validation/tools/provision-d-lite-login-bridge.mjs \
  --mode provision \
  --auth-database dcmp_validation --confirm-auth-database dcmp_validation \
  --app-database dcmp_c2_rbac --confirm-app-database dcmp_c2_rbac

node … --mode verify …   # same flags
```

| Database | Change |
| --- | --- |
| `dcmp_validation` | Upserted orgs `C22_DL_ORG_A` / `C22_DL_ORG_B` + four users with scrypt password hashes |
| `dcmp_c2_rbac` | **No row mutations** (read-only verify of S1 fixtures) |

Plaintext passwords are **not** stored in source, reports, or logs (redaction + env-only).

---

## 5. Dual-connection environment (secrets redacted)

| File | Purpose |
| --- | --- |
| `apps/backend/src/modules/roles/__tests__/set-d-lite-http-env.ts` | Dual-env preload |

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `test` |
| `AUTH_STORE_DRIVER` | `postgres` |
| `DCMP_VALIDATION_PGDATABASE` | `dcmp_validation` |
| `DCMP_VALIDATION_PGUSER` | `dcmp_val_super` (default) |
| `DCMP_PRISMA_RUNTIME` | **`true`** |
| `DATABASE_URL` | `postgresql://dcmp_app@127.0.0.1:55432/dcmp_c2_rbac` |
| Fail-closed | Refuses wrong auth DB, Prisma→validation, protected DBs, non-`dcmp_app` |

**Not modified:** `set-postgres-env.ts` still forces `DCMP_PRISMA_RUNTIME=false` for auth regressions.

---

## 6. Actual HTTP authentication-to-database path exercised

```text
POST /api/v1/auth/login  (real AuthController/AuthService + DPoP mint)
  → PostgresAuthStore.findUserForLogin on dcmp_validation
  → scrypt password verify
  → DPoP-bound access token + session

GET /api/v1/roles
  → DpopBoundAuthGuard (production) → verifiedAuth
  → PermissionsGuard (production) → trustedTenantFromVerifiedAuth
  → CustomerPermissionResolutionService (S1) via TenantTransactionService
  → RolesService.listRolesForTenant → Prisma as dcmp_app @ dcmp_c2_rbac
  → set_config('app.current_organization_id', …, true) + RLS
```

**No** `overrideGuard`, mocked `verifiedAuth`, mocked resolvers, or B5-as-substitute.

---

## 7. Complete test matrix — actual results

Suite: `apps/backend/src/modules/roles/__tests__/mp-p2-08-roles.http.integration.spec.ts`  
Command: `npm run test:d-lite:http` (with `DCMP_D_LITE_FIXTURE_PASSWORD` set)  
**Result: 11/11 PASS**

| ID | Scenario | Expected | Actual |
| --- | --- | --- | --- |
| T1 | Org A admin login + GET /roles | 200; only Org A role UUIDs (7) | **PASS** |
| T2 | Org B admin login + GET /roles | 200; only Org B role UUIDs (7) | **PASS** |
| T3 | Compare A/B role ID sets | No overlap | **PASS** |
| T5a | Org A + `X-Organization-Id: Org B` | Never Org B roles (403) | **PASS** (403) |
| T5b | Org B + `X-Organization-Id: Org A` | Never Org A roles (403) | **PASS** (403) |
| T6 | Missing authorization | 401 | **PASS** |
| T7a | Invalid access token | 401 | **PASS** |
| T7b | Invalid DPoP (wrong key) | 401 | **PASS** |
| T8 | Org A employee (no `customer.roles.read`) | 403 | **PASS** |
| T11 | Prisma `$transaction` fault injection | 503; never empty 200 | **PASS** |
| Doc | No `GET /roles/:roleId` in D-lite | Documented | **PASS** |

**Explicitly not covered:** single-resource detail-route ID manipulation (`GET /roles/:roleId` was not created). Nested parent-child N/A for roles collection.

---

## 8. Regression commands and outcomes

| Suite | Command | Result |
| --- | --- | --- |
| Bridge unit | `node --test …/provision-d-lite-login-bridge.unit.test.mjs` | **10/10 PASS** |
| Bridge verify | provisioner `--mode verify` | **PASS** |
| D-lite HTTP | `npm run test:d-lite:http` | **11/11 PASS** |
| S1–S4 units | part of `npm run test:c22:s1-s4` | **61/61 PASS** |
| S1–S4 postgres | part of `npm run test:c22:s1-s4` | **32/32 PASS** |
| S5 units + Nest HTTP | part of `npm run test:c22:s5` | **74/74 PASS** |
| S5-A postgres | part of `npm run test:c22:s5` | **6/6 PASS** (platform deny posture intact) |
| AuthStore postgres | `npm run test:auth:postgres` | **14/14 PASS** |
| Access-token security | `npm run test:auth:access` | **16/16 PASS** |
| B5 tenant isolation | `npm run test:database:b5` | **15/15 PASS** |
| Typecheck | `npm run typecheck` | **PASS** |
| Lint | `npm run lint` | **PASS** |
| Build | `npm run build` | **PASS** |

Suites **not** re-executed in this milestone (not claimed): live KMS, Redis SSA, C1.1 password-recovery postgres, memory auth-gateway (unless covered above).

---

## 9. Database and privilege safeguards verified

| Safeguard | Status |
| --- | --- |
| No drop/truncate/reset/recreate DB | Held |
| No `docker compose down -v` | Held |
| No schema / migration / Prisma model / grant / RLS changes | Held |
| No `dcmp_app` SELECT on platform RBAC tables (S5-A still fails closed) | Held |
| Auth regression env still `DCMP_PRISMA_RUNTIME=false` | Held |
| Dual-env refuses wrong/protected DBs | Held |
| Unrelated `packages/database/` dirty/untracked preserved | Held (no Git ops) |

---

## 10. Limitations, skipped tests, residual risks

| Item | Note |
| --- | --- |
| Collection-only proof | No `GET /roles/:roleId` ID-manipulation HTTP coverage |
| Dual-DB architecture | Auth sessions on `dcmp_validation`; RBAC on `dcmp_c2_rbac` — UUID bridge required |
| T11 fault injection | Prisma `$disconnect()` auto-reconnects; suite injects `$transaction` failure on live client (auth/DPoP/guards remain real) |
| Disposable passwords | Operator must supply `DCMP_D_LITE_FIXTURE_PASSWORD`; not durable product secrets |
| Platform authentication | Still fail-closed; S5-D not started |
| Phase 2 full closure | D-lite satisfies MP-P2-08 HTTP A/B evidence; broader Phase 2 exit remains a separate PO review |

---

## 11. Explicit confirmation — operations not performed

| Operation | Status |
| --- | --- |
| Production / AWS / KMS | **Not performed** |
| Platform grants / S5-D / production platform auth | **Not performed** |
| Git add / commit / push / reset / clean / stash | **Not performed** |
| `.env` file modifications | **Not performed** |
| Schema / migrations / Prisma generated clients | **Not modified** |
| Service start/stop/reconfigure outside Nest test listen | **Not performed** |

---

## Files created / modified

| Path | Nature |
| --- | --- |
| `infrastructure/database-validation/tools/provision-d-lite-login-bridge.mjs` | **New** |
| `infrastructure/database-validation/tools/__tests__/provision-d-lite-login-bridge.unit.test.mjs` | **New** |
| `apps/backend/src/modules/roles/__tests__/set-d-lite-http-env.ts` | **New** |
| `apps/backend/src/modules/roles/__tests__/mp-p2-08-roles.http.integration.spec.ts` | **New** |
| `apps/backend/package.json` | Scripts: `test:d-lite:http`, `test:c22:s1-s4`, `test:c22:s5` |
| `doc/PHASE_2_2_MILESTONE_D_LITE_EXECUTION_REPORT.md` | **This report** |
| `dcmp_validation` rows | Additive bridge orgs/users only |

No production application route/controller/service behavior changes were required (`GET /roles` reused).

---

## Completion

**D-lite successful:** Org A and Org B performed real authenticated HTTP requests; the API returned only each tenant’s own role UUIDs; spoofing and authentication-negative tests passed.

**Stop.** Do not proceed to Phase 2 closure or Phase 3 without a separate Product Owner review.
