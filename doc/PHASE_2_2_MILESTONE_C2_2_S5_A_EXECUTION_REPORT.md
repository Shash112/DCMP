# Phase 2.2 Milestone C2.2-S5-A — Platform Permission Resolution Execution Report

| Field | Value |
| --- | --- |
| Date | 2026-11-24 |
| Stage | C2.2 → S5-A — `PlatformPermissionResolutionService` |
| Target DB (integration) | `dcmp_c2_rbac` as `dcmp_app` |
| Decision record | `doc/PHASE_2_2_MILESTONE_C2_2_S5_PRODUCT_OWNER_DECISION_RECORD.md` |
| Companion preflight | `doc/PHASE_2_2_MILESTONE_C2_2_S5_PLATFORM_AUTHORIZATION_PREFLIGHT_REPORT.md` |
| **Final verdict** | **PASS WITH LIMITATIONS** |

---

## 1. Decision record and register updates

| Artifact | Action |
| --- | --- |
| `doc/PHASE_2_2_MILESTONE_C2_2_S5_PRODUCT_OWNER_DECISION_RECORD.md` | **Created** — locks D-C22-S5-01…04, S5 security locks, **S5-A-only** implementation authorization |
| `doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md` | **Updated** — appended S5 stage row + S5 product locks + stop guidance; historical S0–S4 text preserved |

### Locked choices recorded

| ID | Locked outcome |
| --- | --- |
| **D-C22-S5-01** | Option B — test-harness platform principal later; production platform authn fail-closed |
| **D-C22-S5-02** | `GET /api/v1/platform/me` authn-only (later stage); guard exercised via test-only routes later |
| **D-C22-S5-03** | `/auth/support/*` Nest platform guards deferred; SSA mandatory |
| **D-C22-S5-04** | No schema/SQL/grants/RLS/catalogue/mapping/credential/session changes |

---

## 2. Files created and modified

| File | Action |
| --- | --- |
| `apps/backend/src/modules/platform-admin/platform-permission-resolution.service.ts` | **Created** |
| `apps/backend/src/modules/platform-admin/platform-permission-resolution.errors.ts` | **Created** |
| `apps/backend/src/modules/platform-admin/platform-admin.module.ts` | **Modified** — register/export resolver when `DCMP_PRISMA_RUNTIME=true` |
| `apps/backend/src/modules/platform-admin/__tests__/platform-permission-resolution.unit.spec.ts` | **Created** |
| `apps/backend/src/modules/platform-admin/__tests__/platform-permission-resolution.postgres.integration.spec.ts` | **Created** |
| `doc/PHASE_2_2_MILESTONE_C2_2_S5_PRODUCT_OWNER_DECISION_RECORD.md` | **Created** |
| `doc/PHASE_2_2_MILESTONE_C2_2_PRODUCT_OWNER_DECISION_REGISTER.md` | **Updated** |
| `doc/PHASE_2_2_MILESTONE_C2_2_S5_A_EXECUTION_REPORT.md` | **Created** (this report) |

**Not created/modified:** guards, decorators, controllers, `GET /platform/me`, SSA/support routes, Prisma schema, SQL, grants, fixtures, `.env`, AWS/KMS, Git state.

---

## 3. Resolver behavior and tables accessed

### Contract

| Item | Implementation |
| --- | --- |
| Method | `resolveEffectivePlatformPermissions({ adminId })` |
| Return | `{ roles: string[]; permissions: string[] }` — both `localeCompare`-sorted |
| Input | Platform admin UUID only — **no** organization/tenant authorization inputs |
| Empty arrays | Only after active admin validated and assignment query succeeds with no grants |
| Cache | None — each call opens a Prisma `$transaction` |

### Platform tables only (inside one `$transaction`)

1. `platform_admins` — existence + `is_active`
2. `platform_admin_role_assignments` — assignments for `admin_id`
3. Nested `platform_roles.name`
4. Nested `platform_role_permissions` → `platform_permissions.key`

### Explicitly not queried

Customer `users`, `user_roles`, `roles`, `role_permissions`, `permissions`. No `TenantTransactionService` / tenant GUC (platform-global tables).

### Namespace filter

Permission keys retained only when `key.startsWith('platform.')`. Customer keys are dropped even if present in mocked graph data.

---

## 4. Error and fail-closed behavior

| Condition | `resolutionCode` | HTTP |
| --- | --- | --- |
| Missing admin id | `MISSING_ADMIN` | 403 |
| Invalid UUID | `INVALID_ADMIN` | 403 |
| Admin row missing | `ADMIN_NOT_FOUND` | 403 |
| Admin `is_active = false` | `ADMIN_INACTIVE` | 403 |
| DB / privilege / transaction failure | `DATABASE_FAILURE` | 503 |

Domain exceptions are not wrapped as `DATABASE_FAILURE`. DB failures are never coerced to empty `{ roles: [], permissions: [] }` success.

---

## 5. Unit test results

Command:

```text
node --import tsx --test src/modules/platform-admin/__tests__/platform-permission-resolution.unit.spec.ts
```

| Result | Count |
| --- | --- |
| Pass | **16** |
| Fail | **0** |

Covered: one role; multiple roles + permission union; no assignments → empty arrays; inactive; missing; platform-only namespace; customer keys never returned; stable ordering; DB failure → 503; no cross-request cache; org id not used for authz.

---

## 6. PostgreSQL integration results (separate)

Command:

```text
node --import ./src/modules/roles/__tests__/set-c22-rbac-env.ts --import tsx --test \
  src/modules/platform-admin/__tests__/platform-permission-resolution.postgres.integration.spec.ts
```

| Result | Count |
| --- | --- |
| Pass | **6** |
| Fail | **0** |

### What was proven live

| Case | Result |
| --- | --- |
| Runtime identity `dcmp_app` / `dcmp_c2_rbac` | Pass |
| `has_table_privilege(dcmp_app, platform_*, SELECT) = false` for all five platform RBAC tables | Pass |
| Invalid admin id → `INVALID_ADMIN` | Pass |
| Live resolve under privilege deny → `DATABASE_FAILURE` (503), not empty allow | Pass |
| `user_roles` count unchanged (read-only; no fixture mutation) | Pass |

### What was **not** claimed

- **No live allow-path proof** for an active platform admin with role assignments.
- Causes (both):
  1. **D-C22-S5-04** / C2.1a–C2.1b posture: `dcmp_app` has **no** `SELECT` on `platform_*` tables (`42501 permission denied for table platform_admins` observed).
  2. No authorized platform-admin identity/assignment fixtures; fixture creation forbidden in S5-A.

Allow-path behavior is covered by **unit tests only**.

---

## 7. Namespace separation evidence

| Evidence | Source |
| --- | --- |
| Service queries only `platform_*` models | Implementation |
| Filters to `platform.*` keys | Implementation + unit |
| Drops `customer.*` keys | Unit |
| No tenant GUC / customer membership path | Implementation + unit (`$transaction` only) |
| Customer S1 unit suite still green (smoke) | Re-run after S5-A |

---

## 8. Non-change confirmation

| Category | Changed? |
| --- | --- |
| Database contents | **No** |
| Prisma schema / generated DB package | **No** |
| SQL / migrations | **No** |
| Grants / RLS / catalogues / mappings | **No** |
| Fixtures / seeds | **No** |
| AWS / KMS | **No** |
| `.env` / permanent env | **No** |
| Git staging / commit / push / branch | **No** |
| S5-B+ (guards, principal, routes) | **Not implemented** |

---

## 9. Limitations and blockers for Product Owner

1. **Live platform resolution cannot succeed as `dcmp_app` today** — intentional privilege deny. Later stages that need production allow-path (or even harness-backed live graph reads) require a **separate PO decision** to authorize a controlled read path (e.g. `SELECT`-only grants on platform RBAC tables for `dcmp_app`, or a SECURITY DEFINER resolver). That would revise or carve out **D-C22-S5-04**.
2. **No platform-admin fixtures** — even with grants, allow-path integration would need authorized seed data (also excluded under D-C22-S5-04 / S5-A exclusions).
3. S5-A does **not** establish platform principals, guards, or `GET /platform/me` (deferred; D-C22-S5-01 Option B harness principal is for a later authorized stage).

---

## 10. Stop

**S5-A complete.** Do **not** begin S5-B without separate Product Owner authorization.
