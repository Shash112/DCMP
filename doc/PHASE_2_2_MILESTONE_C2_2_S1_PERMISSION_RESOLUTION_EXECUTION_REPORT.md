# Phase 2.2 Milestone C2.2-S1 — Permission Resolution Execution Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Stage | C2.2 → S1 — Customer Permission Resolution Service |
| Target DB (integration) | `dcmp_c2_rbac` as `dcmp_app` |
| Reference preflight | `doc/PHASE_2_2_MILESTONE_C2_2_S1_PERMISSION_RESOLUTION_IMPLEMENTATION_PREFLIGHT.md` |
| **Final verdict** | **PASS WITH LIMITATIONS** |

---

## 1. Authorization scope

Product Owner authorized:

1. Customer permission resolution service + controlled errors
2. `RolesModule` registration/export
3. Focused unit tests
4. Fixture-backed PostgreSQL integration tests on `dcmp_c2_rbac` / `dcmp_app`

**Not authorized / not performed:** guards, decorators, `GET /roles`, `/auth/me`, authz-deny audit, platform authz, global `APP_GUARD`, role APIs, schema/migrations/grants/RLS/catalogue/mapping changes, fixture mutate/cleanup, `.env` changes, AWS/KMS, Git operations, S2+.

---

## 2. Files created and modified

| File | Action |
| --- | --- |
| `apps/backend/src/modules/roles/customer-permission-resolution.service.ts` | **Created** |
| `apps/backend/src/modules/roles/customer-permission-resolution.errors.ts` | **Created** |
| `apps/backend/src/modules/roles/roles.module.ts` | **Modified** — register/export service when `DCMP_PRISMA_RUNTIME=true` |
| `apps/backend/src/modules/roles/__tests__/customer-permission-resolution.unit.spec.ts` | **Created** |
| `apps/backend/src/modules/roles/__tests__/customer-permission-resolution.postgres.integration.spec.ts` | **Created** |
| `apps/backend/src/modules/roles/__tests__/set-c22-rbac-env.ts` | **Created** — forces approved `dcmp_c2_rbac` / `dcmp_app` / `NODE_ENV=test` |
| `doc/PHASE_2_2_MILESTONE_C2_2_S1_PERMISSION_RESOLUTION_EXECUTION_REPORT.md` | **Created** (this report) |

No controllers, guards, Prisma/SQL, fixtures, or `apps/backend/.env` changes.

---

## 3. Service contract implemented

| Item | Implementation |
| --- | --- |
| Method | `resolveEffectivePermissionKeys(input): Promise<string[]>` |
| Input | `{ tenant: TrustedTenantContext; userId: string }` |
| Tenant checks | Missing / untrusted source / invalid org UUID → fail closed |
| User checks | Missing / invalid UUID → fail closed; `tenant.userId` mismatch → fail closed |
| Return | Unique, `localeCompare`-sorted keys with prefix `customer.` |
| Forbidden sources | `users.roles`, JWT snapshots, client org/permission claims |

---

## 4. Prisma query strategy

Inside `TenantTransactionService.run(tenant, async (tx) => …)` on the **same** transaction client:

1. Membership: `tx.users.findFirst({ id, organization_id, deleted_at: null })` — missing → `USER_NOT_IN_TENANT`
2. Graph: `tx.user_roles.findMany` → nested `roles.role_permissions.permissions.key`
3. Post-process: `Set` + `customer.` filter + sort

Never queries `platform_permissions` / platform RBAC tables. Never uses root `PrismaService` for permission reads.

---

## 5. Tenant transaction and GUC evidence

- Service depends only on `TenantTransactionService`.
- Unit test asserts `tenants.run` is invoked and membership + assignment queries share one `tx` object.
- Integration tests use `trustedTenantFromTestHarness` + live `TenantTransactionService`, which sets `app.current_organization_id` via `set_config(..., true)` before callbacks (existing B4/B5 proven path).
- Runtime identity on integration: `current_user=dcmp_app`, `session_user=dcmp_app`, database=`dcmp_c2_rbac`.

---

## 6. Membership validation

| Check | Behavior |
| --- | --- |
| User id + org id match | Required |
| `deleted_at IS NULL` | Required |
| Absent / soft-deleted | `CustomerPermissionResolutionException` (`USER_NOT_IN_TENANT`) — **not** `[]` |
| Present with no `user_roles` | `[]` |

---

## 7. Failure behavior

| Condition | Result |
| --- | --- |
| Context / identity validation failures | Controlled `403` exceptions with `resolutionCode` |
| User not in tenant | Controlled `403` `USER_NOT_IN_TENANT` |
| Empty grants | `[]` |
| Prisma / connectivity failures | Controlled `503` `DATABASE_FAILURE` — never coerced to `[]` |
| Authz-deny audit category | **Not added** (out of S1 scope) |

---

## 8. Unit test results

```text
node --import tsx --test src/modules/roles/__tests__/customer-permission-resolution.unit.spec.ts
→ 21/21 PASS
```

Coverage includes context validation, membership, permission resolution (dedupe/sort/platform filter/`users.roles` non-authority), same-tx usage, DB failure propagation, no cross-request cache.

---

## 9. PostgreSQL integration test results

Effective env (via `set-c22-rbac-env.ts`, not ambient-name trust alone):

| Variable | Effective value |
| --- | --- |
| `NODE_ENV` | `test` |
| `DCMP_PRISMA_RUNTIME` | `true` |
| `DATABASE_URL` | `postgresql://dcmp_app@127.0.0.1:55432/dcmp_c2_rbac` |

```text
node --import ./src/modules/roles/__tests__/set-c22-rbac-env.ts --import tsx --test \
  src/modules/roles/__tests__/customer-permission-resolution.postgres.integration.spec.ts
→ 10/10 PASS
```

No fixture writes/cleanup. Isolation proven as `dcmp_app` only (not `dcmp_val_super`).

---

## 10. Org A/B permission matrix

| Fixture | `customer.roles.read` | Observed key count (informative) |
| --- | --- | --- |
| Org A Admin | **Present** | 38 customer keys |
| Org A Employee | **Absent** | 13 customer keys |
| Org B Admin | **Present** | 38 customer keys |
| Org B Employee | **Absent** | 13 customer keys |

Employee still receives other baseline `customer.*` keys per C2.1b mappings; pilot key absence is the S1 assertion.

---

## 11. Tenant-isolation evidence

| Probe | Result |
| --- | --- |
| Org A tenant + Org B Admin userId | `USER_NOT_IN_TENANT` |
| Org B tenant + Org A Admin userId | `USER_NOT_IN_TENANT` |
| `users.roles=['inspector']` on Employee | Does **not** grant `customer.roles.read` |
| Platform keys in result | **None** |
| Fixture counts after resolves | Unchanged (2 users / 2 assignments per org) |

---

## 12. Typecheck, lint, build, and regression

| Command | Outcome |
| --- | --- |
| `npm run typecheck` | **PASS** |
| `npm run lint` | **PASS** |
| `npm run build` | **PASS** |
| `npm run test:database:unit` | **18/18 PASS** |
| S1 unit tests | **21/21 PASS** |
| S1 postgres integration | **10/10 PASS** |
| `npm run test:auth:memory` | **12/12 PASS** |

### Tests not run

| Suite | Reason |
| --- | --- |
| `test:database:b5` | Targets `dcmp_b5_tenant_isolation` (unrelated DB) |
| `test:database:integration` | Targets `dcmp_full_schema_b2` |
| Auth postgres / KMS / Redis suites | Other DBs or AWS/KMS |
| Roles controller tests | No roles controllers exist |

No existing roles-related application tests existed beyond the empty module.

---

## 13. Limitations and unresolved policy questions

1. **Organization status / suspension:** S1 does **not** additionally assert `organizations.status` / `organizations.deleted_at`. Relies on verified auth, user membership (`deleted_at IS NULL`), and RLS. Unresolved PO policy from preflight remains documented — not invented.
2. **Service registration gate:** Provider exports only when `DCMP_PRISMA_RUNTIME=true` so Nest can resolve `TenantTransactionService` (matches `AppModule` DatabaseModule gate).
3. **Fixtures are not login-ready** (`password_hash` NULL) — integration uses `trustedTenantFromTestHarness` only.
4. No request-scoped Nest interceptor cache introduced; callers may still memoize a returned array locally in later stages.

---

## 14. Confirmations

| Confirmation | Status |
| --- | --- |
| No schema / Prisma / SQL / migration / grant / RLS changes | **Confirmed** |
| No catalogue or mapping changes | **Confirmed** |
| No fixture provision / cleanup | **Confirmed** |
| No `PermissionsGuard`, `@RequirePermissions`, `GET /roles`, `/auth/me` | **Confirmed** |
| No authz-deny audit category | **Confirmed** |
| No platform authz / global APP_GUARD / role APIs | **Confirmed** |
| No `.env` / AWS/KMS / Git operations | **Confirmed** |
| No S2 started | **Confirmed** |

---

## Final verdict

### **PASS WITH LIMITATIONS**

S1 service, wiring, unit tests, and `dcmp_c2_rbac` integration tests all succeed. The only intentional product limitation is the deferred organization-status policy; it did not make the service unsafe under existing auth + membership + RLS controls.

---

## Stop

S1 complete. Do **not** proceed to S2 without separate Product Owner authorization.
